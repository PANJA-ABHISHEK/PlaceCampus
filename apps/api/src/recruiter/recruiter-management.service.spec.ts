import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RecruiterManagementService } from './recruiter-management.service.js';

describe('RecruiterManagementService', () => {
  let service: RecruiterManagementService;
  let profile: any;
  let user: any;
  let profiles: any;
  let users: any;
  let sessions: any;
  let companies: any;
  let notifications: any;
  let audit: any;

  beforeEach(() => {
    profile = { _id: 'recruiter-1', recruiterId: 'recruiter-1', companyId: 'company-1', status: 'PENDING_APPROVAL', approvalHistory: [], save: vi.fn().mockResolvedValue(undefined) };
    user = { _id: 'recruiter-1', passwordHash: 'existing-hash', isActive: false, save: vi.fn().mockResolvedValue(undefined) };
    const chain = (value: any) => ({ populate: vi.fn().mockReturnThis(), lean: vi.fn().mockReturnThis(), exec: vi.fn().mockResolvedValue(value) });
    profiles = { findOne: vi.fn(() => chain(profile)) };
    users = { findById: vi.fn(() => ({ exec: vi.fn().mockResolvedValue(user) })) };
    sessions = { updateMany: vi.fn(() => ({ exec: vi.fn().mockResolvedValue({ modifiedCount: 1 }) })) };
    notifications = { createFromEvent: vi.fn().mockResolvedValue({}), disconnectUser: vi.fn() };
    audit = { logAction: vi.fn().mockResolvedValue(undefined) };
    companies = { updateOne: vi.fn(() => ({ exec: vi.fn() })) };
    service = new RecruiterManagementService(profiles as any, users as any, companies as any, sessions as any, notifications, audit);
    vi.spyOn(service, 'get').mockResolvedValue({ id: 'recruiter-1' } as any);
  });

  it('approves the existing account and retains its original password hash', async () => {
    await service.approve('507f1f77bcf86cd799439011', 'head-1');
    expect(profile.status).toBe('APPROVED');
    expect(user.isActive).toBe(true);
    expect(user.accountStatus).toBe('APPROVED');
    expect(user.passwordHash).toBe('existing-hash');
    expect(companies.updateOne).not.toHaveBeenCalled();
    expect(profile.approvalHistory[0].actorId).toBe('head-1');
    expect(notifications.createFromEvent).toHaveBeenCalledOnce();
    expect(audit.logAction).toHaveBeenCalledWith(expect.objectContaining({ action: 'RECRUITER_APPROVED' }));
  });

  it('requires a rejection reason and revokes access sessions on rejection', async () => {
    await expect(service.reject('507f1f77bcf86cd799439011', 'head-1', ' ')).rejects.toMatchObject({ status: 400 });
    await service.reject('507f1f77bcf86cd799439011', 'head-1', 'Company verification failed');
    expect(profile.rejectionReason).toBe('Company verification failed');
    expect(user.isActive).toBe(false);
    expect(sessions.updateMany).toHaveBeenCalledOnce();
  });
});
