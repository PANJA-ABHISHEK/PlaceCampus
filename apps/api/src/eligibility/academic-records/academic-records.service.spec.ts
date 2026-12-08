import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AcademicRecordsService } from './academic-records.service.js';

function queryResult(value: unknown) {
  const query: any = {
    select: () => query,
    sort: () => query,
    lean: () => query,
    exec: async () => value,
  };
  return query;
}

describe('AcademicRecordsService official CSV import', () => {
  let updates: any[];
  let runs: any[];
  let service: AcademicRecordsService;

  beforeEach(() => {
    updates = [];
    runs = [];
    const user = { _id: 'student-1', fullName: 'Student One', email: 's@example.edu', isDemoData: false };
    const profile = { userId: 'student-1', registrationNumber: 'REG-1', department: 'CSE', program: 'BTech', isDemoData: false };
    const userModel: any = { find: vi.fn(() => queryResult([user])) };
    const profileModel: any = {
      find: vi.fn(() => queryResult([profile])),
      updateOne: vi.fn((_filter, update) => { updates.push(update); return { exec: async () => ({ acknowledged: true }) }; }),
    };
    const syncModel: any = { create: vi.fn(async (run) => { runs.push(run); return run; }) };
    const correctionModel: any = {};
    service = new AcademicRecordsService(userModel, profileModel, syncModel, correctionModel, {} as any);
  });

  it('rejects every duplicate registration number in a file without updating either row', async () => {
    const file = { originalname: 'official.csv', size: 100, buffer: Buffer.from('Registration Number,CGPA\nREG-1,8.2\nREG-1,9.1') };
    const run: any = await service.importOfficialCsv(file, 'head-1', 'placement_head');
    expect(updates).toHaveLength(0);
    expect(run.status).toBe('FAILED');
    expect(run.summary).toMatchObject({ processed: 2, synced: 0, failed: 2, missing: 1 });
    expect(run.issues.every((issue: any) => issue.code === 'DUPLICATE_IN_FILE')).toBe(true);
  });

  it('updates only non-empty academic values and leaves legacy aggregate values untouched', async () => {
    const file = { originalname: 'official.csv', size: 100, buffer: Buffer.from('Registration Number,10th Percentage,12th Percentage,CGPA,Active Backlogs,Aggregate Percentage\nREG-1,89.2,91.4,8.75,0,') };
    const run: any = await service.importOfficialCsv(file, 'head-1', 'placement_head');
    expect(run.status).toBe('COMPLETED');
    expect(run.summary).toMatchObject({ processed: 1, synced: 1, failed: 0, missing: 0 });
    expect(updates[0].$set).toMatchObject({
      'academicRecords.tenthPercentage': 89.2,
      'academicRecords.twelfthPercentage': 91.4,
      'academicRecords.source': 'UNIVERSITY_CSV',
      cgpa: 8.75,
      backlogs: 0,
    });
    expect(updates[0].$set).not.toHaveProperty('academicRecords.aggregatePercentage');
    expect(updates[0].$set).not.toHaveProperty('academicPercentage');
  });

  it('records unmatched registration numbers as failures and does not create duplicate student profiles', async () => {
    const file = { originalname: 'official.csv', size: 100, buffer: Buffer.from('Registration Number,CGPA\nUNKNOWN-2,8.2') };
    const run: any = await service.importOfficialCsv(file, 'head-1', 'placement_head');
    expect(run.summary).toMatchObject({ failed: 1, synced: 0, missing: 1 });
    expect(run.issues[0].code).toBe('NO_MATCHING_STUDENT');
    expect(updates).toHaveLength(0);
  });
});
