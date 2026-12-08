import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApplicationStatus } from '@placecampus/shared-types';
import { BadRequestException, ConflictException } from '@nestjs/common';
import { PlacementInterviewsService } from './interviews.service.js';

const future = () => new Date(Date.now() + 60 * 60_000).toISOString();
const chain = (value: any) => ({ select: vi.fn().mockReturnThis(), lean: vi.fn().mockReturnThis(), exec: vi.fn().mockResolvedValue(value) });

describe('PlacementInterviewsService scheduling', () => {
  let service: PlacementInterviewsService;
  let application: any;
  let interviewModel: any;
  let drives: any;

  beforeEach(() => {
    application = { _id: 'application-1', driveId: 'drive-1', studentId: 'student-1', status: ApplicationStatus.SHORTLISTED, save: vi.fn().mockResolvedValue(undefined) };
    const interview = { _id: 'interview-1', driveId: 'drive-1', applicationId: 'application-1', studentId: 'student-1', startsAt: new Date(future()), status: 'SCHEDULED', toObject: () => ({ ...interview }) };
    interviewModel = { findOne: vi.fn(() => ({ lean: vi.fn().mockReturnThis(), exec: vi.fn().mockResolvedValue(null) })), find: vi.fn(() => chain([])), create: vi.fn().mockResolvedValue(interview) };
    drives = { findOneForPlacementOfficer: vi.fn().mockResolvedValue({ companyName: 'Northstar', roleTitle: 'Engineer' }) };
    const userModel = { findById: vi.fn(() => ({ select: vi.fn().mockReturnThis(), lean: vi.fn().mockReturnThis(), exec: vi.fn().mockResolvedValue({ fullName: 'Student', email: 'student@example.com' }) })) };
    service = new PlacementInterviewsService(
      interviewModel as any,
      { findById: vi.fn(() => ({ exec: vi.fn().mockResolvedValue(application) })) } as any,
      {} as any,
      userModel as any,
      {} as any,
      drives,
      { sendInterviewUpdate: vi.fn() } as any,
      { createFromEvent: vi.fn().mockResolvedValue({}) } as any,
      { logAction: vi.fn().mockResolvedValue(undefined) } as any,
    );
  });

  it('schedules only a shortlisted applicant against an approved drive and updates the application state', async () => {
    await service.schedule({ applicationId: 'application-1', startsAt: future(), durationMinutes: 60, round: 'Technical Interview', mode: 'ONLINE', meetingUrl: 'https://meet.example.com/room' } as any, 'officer-1');

    expect(drives.findOneForPlacementOfficer).toHaveBeenCalledWith('drive-1');
    expect(interviewModel.create).toHaveBeenCalledWith(expect.objectContaining({ driveId: 'drive-1', studentId: 'student-1', status: 'SCHEDULED', createdBy: 'officer-1' }));
    expect(application.status).toBe(ApplicationStatus.INTERVIEW_SCHEDULED);
    expect(application.save).toHaveBeenCalledOnce();
  });

  it('rejects applicants who are not shortlisted before creating an interview', async () => {
    application.status = ApplicationStatus.APPLIED;
    await expect(service.schedule({ applicationId: 'application-1', startsAt: future(), durationMinutes: 60, round: 'HR Interview', mode: 'ONLINE', meetingUrl: 'https://meet.example.com' } as any, 'officer-1')).rejects.toBeInstanceOf(BadRequestException);
    expect(interviewModel.create).not.toHaveBeenCalled();
    expect(drives.findOneForPlacementOfficer).not.toHaveBeenCalled();
  });

  it('rejects past schedules and missing online meeting links', async () => {
    const base = { applicationId: 'application-1', durationMinutes: 60, round: 'Technical Interview', mode: 'ONLINE' };
    await expect(service.schedule({ ...base, startsAt: new Date(Date.now() - 60_000).toISOString(), meetingUrl: 'https://meet.example.com' } as any, 'officer-1')).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.schedule({ ...base, startsAt: future() } as any, 'officer-1')).rejects.toBeInstanceOf(BadRequestException);
    expect(interviewModel.create).not.toHaveBeenCalled();
  });

  it('rejects a second interview that overlaps an existing appointment', async () => {
    interviewModel.find.mockReturnValue(chain([{ startsAt: new Date(Date.now() + 70 * 60_000), durationMinutes: 60 }]));
    await expect(service.schedule({ applicationId: 'application-1', startsAt: future(), durationMinutes: 60, round: 'Technical Interview', mode: 'ONLINE', meetingUrl: 'https://meet.example.com' } as any, 'officer-1')).rejects.toBeInstanceOf(ConflictException);
    expect(interviewModel.create).not.toHaveBeenCalled();
  });
});
