import * as dotenv from 'dotenv';
import { resolve } from 'node:path';
import mongoose from 'mongoose';

dotenv.config({ path: resolve(process.cwd(), '.env') });
dotenv.config({ path: resolve(process.cwd(), '../../.env') });

const DATASET = 'recruiter-portal-demo-v1';
const officerEmail = 'ananya.mehta@demo.placecampus.local';
const DAY = 86_400_000;
const opportunities = [
  {
    companyName: 'Bluejay Robotics', companyIndustry: 'Robotics & Automation', location: 'Pune', workMode: 'HYBRID',
    roleTitle: 'Robotics Software Engineer', package: '₹10–14 LPA', vacancies: 8,
    description: 'Join a robotics team building automation tools for logistics and manufacturing. Work with engineers across software, sensing, and product design on real customer workflows.',
  },
  {
    companyName: 'Evermint Financial', companyIndustry: 'Financial Technology', location: 'Mumbai', workMode: 'ONSITE',
    roleTitle: 'Graduate Technology Analyst', package: '₹8–11 LPA', vacancies: 12,
    description: 'Help build secure digital banking and payment products. The graduate program includes mentoring, product rotations, and practical software delivery experience.',
  },
  {
    companyName: 'Kairova Cloud', companyIndustry: 'Cloud Infrastructure', location: 'Remote', workMode: 'REMOTE',
    roleTitle: 'Cloud Support Engineer', package: '₹7–10 LPA', vacancies: 10,
    description: 'Support customers running services on a modern cloud platform. Learn incident response, Linux operations, deployment workflows, and customer-focused troubleshooting.',
  },
  {
    companyName: 'PixelForge Studio', companyIndustry: 'Digital Products', location: 'Bengaluru', workMode: 'HYBRID',
    roleTitle: 'Frontend Developer', package: '₹9–13 LPA', vacancies: 6,
    description: 'Build accessible, responsive web experiences for digital products. Work with designers and engineers on features from early prototypes through production release.',
  },
];

async function run() {
  if (process.env.DEMO_MODE !== 'true' || process.env.NODE_ENV === 'production' || !process.env.MONGODB_URI) {
    throw new Error('Refusing to write demo drives: enable DEMO_MODE in a non-production environment.');
  }
  const database = decodeURIComponent(new URL(process.env.MONGODB_URI).pathname.replace(/^\//, '').split('/')[0] || '');
  if (!/demo/i.test(database)) throw new Error('Refusing to write demo drives outside an isolated demo database.');

  await mongoose.connect(process.env.MONGODB_URI);
  const db = mongoose.connection.db;
  const officer = await db.collection('users').findOne({ email: officerEmail, demoDatasetId: DATASET }, { projection: { _id: 1 } });
  const existingDemoDrive = await db.collection('placementdrives').findOne({ companyName: 'Northstar Digital Labs', demoDatasetId: DATASET }, { projection: { createdBy: 1 } });
  const createdBy = officer?._id ?? existingDemoDrive?.createdBy;
  if (!createdBy) throw new Error('A placement officer or demo drive must exist before adding demo drives.');

  const now = Date.now();
  const start = new Date(now - DAY).toISOString();
  const driveDate = new Date(now + 55 * DAY).toISOString();
  const operations = opportunities.map((opportunity, index) => {
    const initials = opportunity.companyName.split(' ').map((part) => part[0]).join('').slice(0, 2);
    return {
      updateOne: {
        filter: { companyName: opportunity.companyName, demoDatasetId: DATASET },
        update: {
          $set: {
            ...opportunity,
            companyDescription: `${opportunity.companyName} is a fictional employer included for demonstration purposes.`,
            companyLogo: `https://placehold.co/96x96/fff0e8/e9570c?text=${initials}`,
            employmentType: 'Full-time',
            applicationStart: start,
            applicationDeadline: new Date(now + (40 + index) * DAY).toISOString(),
            driveDate,
            status: 'PUBLISHED',
            demoLifecycleStatus: 'ACTIVE',
            requirements: { skills: [] },
            createdBy,
            publishedBy: createdBy,
            publishedAt: new Date(now),
            isDemoData: true,
            demoDatasetId: DATASET,
            updatedAt: new Date(now),
          },
          $setOnInsert: { createdAt: new Date(now) },
        },
        upsert: true,
      },
    };
  });
  const result = await db.collection('placementdrives').bulkWrite(operations, { ordered: true });
  console.log(`Published ${result.upsertedCount} new drives and refreshed ${result.modifiedCount} existing demo drives.`);
}

run()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : 'Could not seed demo placement drives.');
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });
