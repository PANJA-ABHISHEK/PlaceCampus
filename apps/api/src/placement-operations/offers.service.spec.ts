import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { PlacementOffersService } from './offers.service.js';

describe('PlacementOffersService student responses', () => {
  let service: PlacementOffersService;
  let offer: any;
  let audit: any;
  let notifications: any;
  let userModel: any;
  let applicationModel: any;

  beforeEach(() => {
    offer = {
      _id: '507f1f77bcf86cd799439011', applicationId: '507f1f77bcf86cd799439012', driveId: '507f1f77bcf86cd799439013',
      studentId: 'student-1', companyName: 'Northstar', position: 'Engineer', ctc: 8, currency: 'INR',
      releasedAt: new Date('2026-01-01'), acceptanceDeadline: new Date('2099-01-01'), status: 'RELEASED',
      save: vi.fn().mockResolvedValue(undefined), toObject: () => ({ ...offer }),
    };
    const offerModel = { findOne: vi.fn(() => ({ exec: vi.fn().mockResolvedValue(offer) })) };
    applicationModel = { findById: vi.fn() };
    const driveModel = {};
    userModel = { find: vi.fn(() => ({ distinct: vi.fn(() => ({ exec: vi.fn().mockResolvedValue(['officer-1']) })) })) };
    audit = { logAction: vi.fn().mockResolvedValue(undefined) };
    notifications = { createForRecipients: vi.fn().mockResolvedValue(1) };
    service = new PlacementOffersService(offerModel as any, applicationModel as any, driveModel as any, userModel as any, audit, { emit: vi.fn() } as any, notifications);
  });

  it('lets the offer owner accept without marking the application as joined or selected', async () => {
    await service.respond('507f1f77bcf86cd799439011', 'student-1', { status: 'ACCEPTED' });

    expect(offer.status).toBe('ACCEPTED');
    expect(offer.respondedAt).toBeInstanceOf(Date);
    expect(applicationModel.findById).not.toHaveBeenCalled();
    expect(audit.logAction).toHaveBeenCalledWith(expect.objectContaining({ action: 'OFFER_ACCEPTED_BY_STUDENT', studentId: 'student-1' }));
    expect(notifications.createForRecipients).toHaveBeenCalledOnce();
  });

  it('requires a reason when a student declines', async () => {
    await expect(service.respond('507f1f77bcf86cd799439011', 'student-1', { status: 'REJECTED' } as any)).rejects.toBeInstanceOf(BadRequestException);
    expect(offer.save).not.toHaveBeenCalled();
  });

  it('does not reveal an offer belonging to another student', async () => {
    const privateService = new PlacementOffersService({ findOne: vi.fn(() => ({ exec: vi.fn().mockResolvedValue(null) })) } as any, applicationModel as any, {} as any, userModel as any, audit, {} as any, notifications);
    await expect(privateService.respond('507f1f77bcf86cd799439011', 'other-student', { status: 'ACCEPTED' })).rejects.toBeInstanceOf(NotFoundException);
  });
});
