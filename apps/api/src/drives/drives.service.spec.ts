import { describe, expect, it, vi } from 'vitest';
import { DriveRequestStatus, DriveStatus } from '@placecampus/shared-types';
import { DrivesService } from './drives.service.js';

function setup(requestStatus: string) {
  const requestId = '507f1f77bcf86cd799439011';
  const drive = {
    _id: '507f1f77bcf86cd799439012', driveRequestId: requestId,
    status: DriveStatus.DRAFT, companyName: 'Company', roleTitle: 'Engineer', description: 'Build products',
    save: vi.fn(async function (this: any) { return this; }),
  };
  const driveModel = { findById: vi.fn(() => ({ exec: vi.fn().mockResolvedValue(drive) })) };
  const requestModel = { findById: vi.fn(() => ({ select: vi.fn(() => ({ lean: vi.fn(() => ({ exec: vi.fn().mockResolvedValue({ status: requestStatus, placementDriveId: drive._id }) })) })) })) };
  const emitter = { emit: vi.fn() };
  return { service: new DrivesService(driveModel as any, requestModel as any, emitter as any), drive, emitter };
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
});
