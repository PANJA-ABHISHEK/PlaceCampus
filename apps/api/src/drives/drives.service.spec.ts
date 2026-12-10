import { describe, expect, it, vi } from 'vitest';
import { DriveRequestStatus, DriveStatus } from '@placecampus/shared-types';
import { DrivesService } from './drives.service.js';

function setup(requestStatus: string) {
  const requestId = '507f1f77bcf86cd799439011';
  const drive = {
    _id: '507f1f77bcf86cd799439012', driveRequestId: requestId,
    id: '507f1f77bcf86cd799439012', companyId: '507f1f77bcf86cd799439013',
    status: DriveStatus.DRAFT, companyName: 'Company', roleTitle: 'Engineer', description: 'Build products',
    location: 'Pune', package: '8 LPA', applicationDeadline: new Date(Date.now() + 7 * 86400000).toISOString(), selectionRounds: ['Interview'], requirements: { minimumCGPA: 6 },
    save: vi.fn(async function (this: any) { return this; }),
  };
  const driveModel = {
    findById: vi.fn(() => ({ exec: vi.fn().mockResolvedValue(drive) })),
    updateOne: vi.fn(() => ({ exec: vi.fn().mockResolvedValue({ modifiedCount: 1 }) })),
    findOneAndUpdate: vi.fn((_filter, update) => ({ exec: vi.fn().mockImplementation(async () => { Object.assign(drive, update.$set); return drive; }) })),
  };
  const requestModel = { findById: vi.fn(() => ({ select: vi.fn(() => ({ lean: vi.fn(() => ({ exec: vi.fn().mockResolvedValue({ status: requestStatus, placementDriveId: drive._id, approvedAt: new Date(), approvedBy: 'head-1', documents: [] }) })) })) })) };
  const companyModel = {
    findById: vi.fn(() => ({ select: vi.fn(() => ({ lean: vi.fn(() => ({ exec: vi.fn().mockResolvedValue({ status: 'ACTIVE' }) })) })) })),
    findOne: vi.fn(() => ({ select: vi.fn(() => ({ lean: vi.fn(() => ({ exec: vi.fn().mockResolvedValue({ _id: drive.companyId }) })) })) })),
  };
  const emitter = { emit: vi.fn() };
  return { service: new DrivesService(driveModel as any, requestModel as any, emitter as any, undefined, undefined, undefined, companyModel as any), drive, driveModel, companyModel, emitter };
}

describe('DrivesService recruiter request publication gate', () => {
  it('blocks publication unless the source request is approved and linked', async () => {
    const { service, drive } = setup(DriveRequestStatus.PENDING_REVIEW);
    await expect(service.publish(String(drive._id))).rejects.toMatchObject({ status: 403 });
    expect(drive.save).not.toHaveBeenCalled();
  });

  it('publishes a drive linked to an approved request and emits the existing student event', async () => {
    const { service, drive, emitter } = setup(DriveRequestStatus.APPROVED);
    const published = await service.publish(String(drive._id));
    expect(published.status).toBe(DriveStatus.PUBLISHED);
    expect(emitter.emit).toHaveBeenCalledWith('drive.published', { drive: published });
  });

  it('schedules an approved drive for future publication', async () => {
    const { service, drive, driveModel } = setup(DriveRequestStatus.APPROVED);
    const result = await service.schedule(String(drive._id), new Date(Date.now() + 3600000), 'officer-1');
    expect(result.status).toBe(DriveStatus.SCHEDULED);
    expect(driveModel.findOneAndUpdate).toHaveBeenCalledWith(expect.objectContaining({ status: DriveStatus.DRAFT }), expect.objectContaining({ $set: expect.objectContaining({ status: DriveStatus.SCHEDULED }) }), expect.any(Object));
  });

  it('rejects publication when mandatory criteria are incomplete', async () => {
    const { service, drive } = setup(DriveRequestStatus.APPROVED);
    drive.applicationDeadline = new Date(Date.now() - 86400000).toISOString();
    await expect(service.publish(String(drive._id))).rejects.toMatchObject({ status: 400 });
  });

  it('does not publish a drive for an inactive company', async () => {
    const { service, drive, companyModel, driveModel } = setup(DriveRequestStatus.APPROVED);
    companyModel.findById.mockImplementation(() => ({ select: vi.fn(() => ({ lean: vi.fn(() => ({ exec: vi.fn().mockResolvedValue({ status: 'INACTIVE' }) })) })) }));
    await expect(service.publish(String(drive._id))).rejects.toMatchObject({ status: 400 });
    expect(driveModel.findOneAndUpdate).not.toHaveBeenCalled();
  });

  it('prevents a duplicate publish transition', async () => {
    const { service, drive, driveModel } = setup(DriveRequestStatus.APPROVED);
    driveModel.findOneAndUpdate.mockImplementationOnce(() => ({ exec: vi.fn().mockResolvedValue(null) }));
    await expect(service.publish(String(drive._id))).rejects.toMatchObject({ status: 400 });
  });
});
