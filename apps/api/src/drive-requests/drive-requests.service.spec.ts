import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DriveRequestStatus, UserRole } from '@placecampus/shared-types';
import { DriveRequestsService } from './drive-requests.service.js';

describe('DriveRequestsService approval workflow', () => {
  let service: DriveRequestsService;
  let request: any;
  let drives: any;
  let driveModel: any;
  let requestModel: any;
  let userModel: any;
  let notifications: any;
  let audit: any;

  beforeEach(() => {
    request = {
      _id: '507f1f77bcf86cd799439011', id: '507f1f77bcf86cd799439011', recruiterId: 'recruiter-1', status: DriveRequestStatus.PENDING_REVIEW,
      companyName: 'Northstar Labs', jobTitle: 'Software Engineer', jobDescription: 'Build services for customers.',
      jobLocation: 'Pune', companyLocation: 'Pune', package: '8 LPA', minimumCGPA: 7.5,
      minimumPercentage: 70, maximumBacklogs: 0, graduationYear: 2027,
      eligibleDepartments: ['CSE'], requiredSkills: ['TypeScript'], selectionRounds: [],
      messages: [], internalComments: [], documents: [], save: vi.fn().mockResolvedValue(undefined),
      toObject: () => ({ ...request, _id: '507f1f77bcf86cd799439011', __v: 0 }),
    };
    requestModel = {
      findById: vi.fn(() => ({ exec: vi.fn().mockResolvedValue(request) })),
      findOneAndUpdate: vi.fn(() => ({ exec: vi.fn().mockResolvedValue(request) })),
      updateOne: vi.fn(() => ({ exec: vi.fn().mockResolvedValue({ modifiedCount: 1 }) })),
    };
    userModel = { find: vi.fn(() => ({ distinct: vi.fn().mockReturnValue({ exec: vi.fn().mockResolvedValue(['officer-1']) }) })) };
    drives = { create: vi.fn().mockResolvedValue({ _id: 'drive-1' }), findOne: vi.fn().mockResolvedValue({ id: 'drive-1', status: 'DRAFT' }) };
    driveModel = { updateMany: vi.fn(() => ({ exec: vi.fn().mockResolvedValue({ modifiedCount: 1 }) })) };
    notifications = { createFromEvent: vi.fn().mockResolvedValue({}), createForRecipients: vi.fn().mockResolvedValue(0) };
    audit = { logAction: vi.fn().mockResolvedValue(undefined) };
    service = new DriveRequestsService(requestModel as any, userModel as any, driveModel as any, {} as any, drives, notifications, audit, {} as any);
  });

  it('turns a pending request into an approved request linked to a draft drive', async () => {
    const requestId = '507f1f77bcf86cd799439011';
    const result = await service.approve(requestId, 'head-1');

    expect(drives.create).toHaveBeenCalledWith(expect.objectContaining({
      companyName: 'Northstar Labs', roleTitle: 'Software Engineer',
      requirements: expect.objectContaining({ minimumCGPA: 7.5, minimumPercentage: 70, allowedDepartments: ['CSE'] }),
    }), 'head-1');
    expect(request.status).toBe(DriveRequestStatus.APPROVED);
    expect(request.placementDriveId).toBe('drive-1');
    expect(driveModel.updateMany).toHaveBeenCalledWith({ _id: { $in: ['drive-1'] } }, { $set: expect.objectContaining({ driveRequestId: requestId }) });
    expect(result.request.placementDriveId).toBe('drive-1');
    expect(notifications.createFromEvent).toHaveBeenCalledOnce();
    expect(userModel.find).toHaveBeenCalledWith({ isActive: true, $or: [
      { role: UserRole.PLACEMENT_OFFICER },
      { roles: UserRole.PLACEMENT_OFFICER },
    ] });
    expect(notifications.createForRecipients).toHaveBeenCalledWith(['officer-1'], expect.objectContaining({
      title: 'Approved placement drive ready to publish',
      actionUrl: '/placement/drives',
    }));
    expect(audit.logAction).toHaveBeenCalledWith(expect.objectContaining({ action: 'DRIVE_REQUEST_APPROVED', metadata: { driveIds: ['drive-1'] } }));
  });

  it('links required skills to taxonomy ids by name or synonym and keeps unknown skills as placeholders', async () => {
    request.requiredSkills = ['typescript', 'ReactJS', 'Quantum Basket Weaving'];
    const skillModel = {
      find: vi.fn(() => ({ select: () => ({ lean: () => ({ exec: vi.fn().mockResolvedValue([
        { _id: 'skill-ts', name: 'TypeScript', synonyms: ['TS'] },
        { _id: 'skill-react', name: 'React', synonyms: ['ReactJS', 'React.js'] },
      ]) }) }) })),
    };
    service = new DriveRequestsService(requestModel as any, userModel as any, driveModel as any, {} as any, drives, notifications, audit, {} as any, undefined, skillModel as any);

    await service.approve('507f1f77bcf86cd799439011', 'head-1');

    expect(drives.create.mock.calls[0][0].requirements.skills).toEqual([
      { skillId: 'skill-ts', skillName: 'TypeScript', minimumLevel: 1, isOptional: false },
      { skillId: 'skill-react', skillName: 'React', minimumLevel: 1, isOptional: false },
      { skillId: 'request-skill-2', skillName: 'Quantum Basket Weaving', minimumLevel: 1, isOptional: false },
    ]);
  });

  it('prevents a recruiter from approving their own request', async () => {
    await expect(service.approve('507f1f77bcf86cd799439011', 'recruiter-1')).rejects.toMatchObject({ status: 403 });
    expect(drives.create).not.toHaveBeenCalled();
  });

  it('creates a separate linked placement drive for every role in one request', async () => {
    request.roles = [
      { jobTitle: 'Backend Engineer', jobDescription: 'Build reliable backend services.', vacancies: 3, requiredSkills: ['Node.js'], eligibleDepartments: ['CSE'], selectionRounds: [] },
      { jobTitle: 'Data Analyst', jobDescription: 'Analyze product and customer data.', vacancies: 2, requiredSkills: ['SQL'], eligibleDepartments: ['CSE', 'IT'], selectionRounds: [] },
    ];
    request.companyId = 'company-1';
    drives.create.mockReset().mockResolvedValueOnce({ _id: 'drive-1' }).mockResolvedValueOnce({ _id: 'drive-2' });
    await service.approve('507f1f77bcf86cd799439011', 'head-1');
    expect(drives.create).toHaveBeenCalledTimes(2);
    expect(drives.create.mock.calls.map(([input]: any[]) => input.roleTitle)).toEqual(['Backend Engineer', 'Data Analyst']);
    expect(request.placementDriveIds).toEqual(['drive-1', 'drive-2']);
    expect(driveModel.updateMany).toHaveBeenCalledWith({ _id: { $in: ['drive-1', 'drive-2'] } }, { $set: expect.objectContaining({ companyId: 'company-1' }) });
  });

  it('does not approve a request while it is waiting for clarification', async () => {
    request.status = DriveRequestStatus.UNDER_CLARIFICATION;
    await expect(service.approve('507f1f77bcf86cd799439011', 'head-1')).rejects.toMatchObject({ status: 400 });
    expect(drives.create).not.toHaveBeenCalled();
  });

  it('uses a single atomic approval claim so two reviewers cannot create duplicate drives', async () => {
    requestModel.findOneAndUpdate.mockReturnValueOnce({ exec: vi.fn().mockResolvedValue(null) });
    await expect(service.approve('507f1f77bcf86cd799439011', 'head-1')).rejects.toMatchObject({ status: 409 });
    expect(drives.create).not.toHaveBeenCalled();
  });
});
