import { describe, expect, it, vi } from 'vitest';
import { Types } from 'mongoose';
import { ApplicationStatus } from '@placecampus/shared-types';
import { SelectionSubmissionsService } from './selection-submissions.service.js';

describe('SelectionSubmissionsService.release', () => {
  it('releases head-approved decisions whose application ids are stored as ObjectIds', async () => {
    const advancedId = new Types.ObjectId();
    const rejectedId = new Types.ObjectId();
    const driveId = new Types.ObjectId();
    const companyId = new Types.ObjectId();
    const submissionId = new Types.ObjectId();

    const submission: any = {
      _id: submissionId,
      status: 'APPROVED_BY_HEAD',
      driveId,
      companyId,
      roundName: 'Technical interview',
      decisions: [
        { applicationId: advancedId, decision: 'ADVANCE' as any },
        { applicationId: rejectedId, decision: 'NOT_SELECTED' as any },
      ],
      save: vi.fn(),
      toObject() { return { ...this }; },
    };
    const makeApplication = (id: Types.ObjectId) => ({ _id: id, studentId: new Types.ObjectId(), status: ApplicationStatus.APPROVED_BY_HEAD, statusHistory: [] as any[], save: vi.fn() });
    const applications = [makeApplication(advancedId), makeApplication(rejectedId)];

    const submissions = { findById: vi.fn().mockReturnValue({ exec: vi.fn().mockResolvedValue(submission) }) };
    const applicationModel = { find: vi.fn().mockReturnValue({ exec: vi.fn().mockResolvedValue(applications) }) };
    const notifications = { createFromEvent: vi.fn() };
    const audit = { logAction: vi.fn() };
    const service = new SelectionSubmissionsService(submissions as any, applicationModel as any, {} as any, {} as any, {} as any, {} as any, notifications as any, audit as any);

    const result = await service.release(String(submissionId), 'officer-1');

    expect(applications[0].status).toBe(ApplicationStatus.SELECTED_FOR_NEXT_ROUND);
    expect(applications[1].status).toBe(ApplicationStatus.NOT_SELECTED);
    expect(submission.status).toBe('RELEASED');
    expect(notifications.createFromEvent).toHaveBeenCalledTimes(2);
    expect(result.decisions.map((item: any) => item.applicationId)).toEqual([String(advancedId), String(rejectedId)]);
  });
});
