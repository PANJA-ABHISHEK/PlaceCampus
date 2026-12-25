import * as dotenv from 'dotenv';
import { resolve } from 'node:path';
import { MongoClient } from 'mongodb';

dotenv.config({ path: resolve(process.cwd(), '.env') });
dotenv.config({ path: resolve(process.cwd(), '../../.env') });

const DATASET = 'recruiter-portal-demo-v1';
const OFFICER_EMAIL = 'ananya.mehta@demo.placecampus.local';
const HEAD_EMAIL = 'priya.iyer@demo.placecampus.local';
const RECRUITER_EMAIL = 'neha.kapoor@demo.placecampus.local';
const DAY = 86_400_000;
const departments = [
  'Computer Science Engineering',
  'Information Technology',
  'Electronics and Communication',
  'Electrical Engineering',
  'Mechanical Engineering',
  'Civil Engineering',
];

const opportunities = [
  {
    companyName: 'Bluejay Robotics', industry: 'Robotics & Automation', location: 'Pune', workMode: 'HYBRID',
    roleTitle: 'Robotics Software Engineer', package: '₹10–14 LPA', vacancies: 8,
    skills: ['Python', 'C++', 'Linux'],
    description: 'Join a robotics team building automation tools for logistics and manufacturing. Work with software, sensing, and product teams on practical customer workflows.',
  },
  {
    companyName: 'Evermint Financial', industry: 'Financial Technology', location: 'Mumbai', workMode: 'ONSITE',
    roleTitle: 'Graduate Technology Analyst', package: '₹8–11 LPA', vacancies: 12,
    skills: ['Java', 'SQL', 'Data Structures'],
    description: 'Help build secure digital banking and payment products. The graduate program includes mentoring, product rotations, and hands-on software delivery.',
  },
  {
    companyName: 'Kairova Cloud', industry: 'Cloud Infrastructure', location: 'Remote', workMode: 'REMOTE',
    roleTitle: 'Cloud Support Engineer', package: '₹7–10 LPA', vacancies: 10,
    skills: ['Linux', 'AWS', 'Docker'],
    description: 'Support customers running services on a modern cloud platform. Learn incident response, Linux operations, deployment workflows, and troubleshooting.',
  },
  {
    companyName: 'PixelForge Studio', industry: 'Digital Products', location: 'Bengaluru', workMode: 'HYBRID',
    roleTitle: 'Frontend Developer', package: '₹9–13 LPA', vacancies: 6,
    skills: ['JavaScript', 'React', 'HTML/CSS'],
    description: 'Build accessible, responsive web experiences. Work with designers and engineers on features from early prototypes through production release.',
  },
];

async function run() {
  if (process.env.DEMO_MODE !== 'true' || process.env.NODE_ENV === 'production' || !process.env.MONGODB_URI) {
    throw new Error('Refusing to write demo drives: enable DEMO_MODE in a non-production environment.');
  }
  const databaseName = decodeURIComponent(new URL(process.env.MONGODB_URI).pathname.replace(/^\//, '').split('/')[0] || '');
  if (!/demo/i.test(databaseName)) throw new Error('Refusing to write demo drives outside an isolated demo database.');

  const client = new MongoClient(process.env.MONGODB_URI);
  await client.connect();
  try {
    const db = client.db();
    const [officer, head, recruiter] = await Promise.all([
      db.collection('users').findOne({ email: OFFICER_EMAIL, demoDatasetId: DATASET }, { projection: { _id: 1 } }),
      db.collection('users').findOne({ email: HEAD_EMAIL, demoDatasetId: DATASET }, { projection: { _id: 1 } }),
      db.collection('users').findOne({ email: RECRUITER_EMAIL, demoDatasetId: DATASET }, { projection: { _id: 1 } }),
    ]);
    if (!officer || !head || !recruiter) throw new Error('Seed the recruiter portal demo accounts before adding Placement Officer demo drives.');

    const now = Date.now();
    for (const [index, opportunity] of opportunities.entries()) {
      const initials = opportunity.companyName.split(' ').map((part) => part[0]).join('').slice(0, 2);
      const companyResult = await db.collection('placement_companies').findOneAndUpdate(
        { name: opportunity.companyName, demoDatasetId: DATASET },
        { $set: {
          name: opportunity.companyName,
          industry: opportunity.industry,
          location: opportunity.location,
          logoUrl: `https://placehold.co/96x96/fff0e8/e9570c?text=${initials}`,
          description: `${opportunity.companyName} is a fictional employer included for demonstration purposes.`,
          status: 'ACTIVE', isDemoData: true, demoDatasetId: DATASET, updatedAt: new Date(now),
        }, $setOnInsert: { createdAt: new Date(now) } },
        { upsert: true, returnDocument: 'after' },
      );
      const company = companyResult;
      if (!company) throw new Error(`Could not create demo company ${opportunity.companyName}.`);

      const requestCode = `DR-DEMO-${String(index + 5).padStart(3, '0')}`;
      const requestId = (await db.collection('drive_requests').findOneAndUpdate(
        { demoDatasetId: DATASET, requestCode },
        { $set: {
          requestCode, recruiterId: recruiter._id, companyId: company._id, status: 'APPROVED',
          companyName: opportunity.companyName,
          companyProfile: `${opportunity.companyName} is a fictional employer profile for the PlaceCampus demonstration dataset.`,
          industry: opportunity.industry, website: `https://www.${opportunity.companyName.toLowerCase().replace(/[^a-z0-9]+/g, '')}.example`,
          contactName: 'Neha Kapoor', contactEmail: RECRUITER_EMAIL, contactPhone: '+91 80000 00001', companyLocation: opportunity.location,
          jobTitle: opportunity.roleTitle, jobDescription: `${opportunity.description} Fictional demonstration opportunity.`,
          jobType: 'FULL_TIME', jobLocation: opportunity.location, workMode: opportunity.workMode, vacancies: opportunity.vacancies,
          package: opportunity.package, requiredSkills: opportunity.skills, eligibleDepartments: departments,
          selectionRounds: ['Online assessment', 'Technical interview', 'HR discussion'],
          roles: [], documents: [], messages: [], internalComments: [],
          approvedBy: head._id, reviewedBy: head._id, approvedAt: new Date(now - (4 - index) * DAY), reviewedAt: new Date(now - (4 - index) * DAY),
          placementDriveId: null, placementDriveIds: [],
          isDemoData: true, demoDatasetId: DATASET, updatedAt: new Date(now),
        }, $setOnInsert: { createdAt: new Date(now - (8 - index) * DAY) } },
        { upsert: true, returnDocument: 'after' },
      ));
      if (!requestId) throw new Error(`Could not create approved request for ${opportunity.companyName}.`);

      const driveResult = await db.collection('placementdrives').findOneAndUpdate(
        { demoDatasetId: DATASET, companyName: opportunity.companyName },
        { $set: {
          isDemoData: true, demoDatasetId: DATASET, driveRequestId: requestId._id, companyId: company._id,
          approvedBy: head._id, approvedAt: requestId.approvedAt,
          companyName: opportunity.companyName, companyIndustry: opportunity.industry,
          companyDescription: `${opportunity.companyName} is a fictional employer included for demonstration purposes.`,
          companyLogo: `https://placehold.co/96x96/fff0e8/e9570c?text=${initials}`,
          roleTitle: opportunity.roleTitle, description: `${opportunity.description} Fictional demonstration opportunity.`,
          location: opportunity.location, workMode: opportunity.workMode, package: opportunity.package,
          vacancies: opportunity.vacancies, employmentType: 'Full-time',
          applicationStart: new Date(now - DAY).toISOString(),
          applicationDeadline: new Date(now + (40 + index) * DAY).toISOString(),
          driveDate: new Date(now + (55 + index * 3) * DAY).toISOString(),
          status: 'PUBLISHED', demoLifecycleStatus: 'ACTIVE',
          requirements: { skills: [], allowedDepartments: departments },
          createdBy: officer._id, publishedBy: officer._id, publishedAt: new Date(now), updatedAt: new Date(now),
        }, $setOnInsert: { createdAt: new Date(now - (7 - index) * DAY) } },
        { upsert: true, returnDocument: 'after' },
      );
      const drive = driveResult;
      if (!drive) throw new Error(`Could not create placement drive for ${opportunity.companyName}.`);
      await db.collection('drive_requests').updateOne(
        { _id: requestId._id },
        { $set: { placementDriveId: drive._id, placementDriveIds: [drive._id], updatedAt: new Date(now) } },
      );
    }
    await db.collection('drive_requests').deleteMany({
      demoDatasetId: DATASET,
      requestCode: { $in: opportunities.map((_, index) => `DR-DEMO-PO-${String(index + 1).padStart(3, '0')}`) },
    });
    const linkedRequestCount = await db.collection('drive_requests').countDocuments({
      demoDatasetId: DATASET,
      requestCode: { $in: opportunities.map((_, index) => `DR-DEMO-${String(index + 5).padStart(3, '0')}`) },
      status: 'APPROVED',
      placementDriveId: { $ne: null },
    });
    console.log(`Upserted ${opportunities.length} fictional placement drives; ${linkedRequestCount} have approved request links.`);
  } finally {
    await client.close();
  }
}

run().catch((error) => {
  console.error(error instanceof Error ? error.message : 'Could not seed Placement Officer demo drives.');
  process.exitCode = 1;
});
