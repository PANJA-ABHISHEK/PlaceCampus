import * as dotenv from 'dotenv';
import { resolve } from 'node:path';
import { MongoClient } from 'mongodb';

dotenv.config({ path: resolve(process.cwd(), '.env') });
dotenv.config({ path: resolve(process.cwd(), '../../.env') });

const DATASET = 'recruiter-portal-demo-v1';

async function run() {
  if (process.env.DEMO_MODE !== 'true' || process.env.NODE_ENV === 'production' || !process.env.MONGODB_URI) {
    throw new Error('Refusing to write demo academics: enable DEMO_MODE in a non-production environment.');
  }
  const databaseName = decodeURIComponent(new URL(process.env.MONGODB_URI).pathname.replace(/^\//, '').split('/')[0] || '');
  if (!/demo/i.test(databaseName)) throw new Error('Refusing to write demo academics outside an isolated demo database.');

  const client = new MongoClient(process.env.MONGODB_URI);
  await client.connect();
  try {
    const profiles = client.db().collection('student_profiles');
    const rows = await profiles.find({ demoDatasetId: DATASET }).sort({ registrationNumber: 1 }).toArray();
    if (!rows.length) throw new Error('No recruiter portal demo student profiles were found.');

    const now = Date.now();
    for (const [index, profile] of rows.entries()) {
      const cgpa = Number.isFinite(profile.cgpa) ? profile.cgpa : 7.5;
      const semesterCount = Number.isInteger(profile.currentSemester)
        ? profile.currentSemester
        : profile.graduationYear === 2026 ? 8 : profile.graduationYear === 2027 ? 7 : 5;
      const semesterResults = Array.from({ length: semesterCount }, (_, semesterIndex) => {
        const semester = semesterIndex + 1;
        const variation = (((index * 5 + semester * 3) % 9) - 4) / 10;
        return {
          semester,
          sgpa: Number(Math.max(5.5, Math.min(9.9, cgpa + variation)).toFixed(2)),
          cgpa: semester === semesterCount
            ? cgpa
            : Number(Math.max(5.5, Math.min(9.9, cgpa + variation / 2)).toFixed(2)),
          activeBacklogs: 0,
          historicalBacklogs: index % 9 === 0 ? 1 : 0,
        };
      });
      const academicRecords = {
        tenthPercentage: Number((68 + ((index * 791) % 2800) / 100).toFixed(2)),
        twelfthPercentage: Number((63 + ((index * 1117) % 3300) / 100).toFixed(2)),
        aggregatePercentage: Number(Math.min(97, Math.max(60, cgpa * 9.5)).toFixed(2)),
        semesterResults,
        historicalBacklogs: index % 9 === 0 ? 1 : 0,
        source: 'UNIVERSITY_CSV',
        sourceLabel: 'Fictional demo academic dataset',
        lastSyncedAt: new Date(now - (index % 20) * 86_400_000),
        status: 'IMPORTED',
        mismatchWarnings: [],
      };
      await profiles.updateOne(
        { _id: profile._id, demoDatasetId: DATASET },
        { $set: { academicRecords, backlogs: Number.isFinite(profile.backlogs) ? profile.backlogs : 0, updatedAt: new Date(now) } },
      );
    }

    const populated = await profiles.countDocuments({
      demoDatasetId: DATASET,
      'academicRecords.tenthPercentage': { $exists: true },
      'academicRecords.twelfthPercentage': { $exists: true },
      'academicRecords.semesterResults.0': { $exists: true },
    });
    console.log(`Populated academic demo values for ${populated} of ${rows.length} fictional student profiles.`);
  } finally {
    await client.close();
  }
}

run().catch((error) => {
  console.error(error instanceof Error ? error.message : 'Could not seed demo academic records.');
  process.exitCode = 1;
});
