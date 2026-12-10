import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ApplicationStatus, NotificationType, UserRole } from '@placecampus/shared-types';
import { Model } from 'mongoose';
import { NotificationsService } from '../notifications/notifications.service.js';
import { AuditService } from '../audit/audit.service.js';
import { PlacementApplication } from '../applications/schemas/application.schema.js';
import { PlacementDrive } from '../drives/schemas/placement-drive.schema.js';
import { DrivesService } from '../drives/drives.service.js';
import { User } from '../users/schemas/user.schema.js';
import { StudentProfile } from '../students/schemas/student-profile.schema.js';
import { AuthEmailService } from '../auth/email.service.js';
import { CancelPlacementInterviewDto, ReschedulePlacementInterviewDto, SchedulePlacementInterviewDto } from './dto/interview.dto.js';
import { PlacementInterview, PlacementInterviewDocument } from './schemas/placement-interview.schema.js';

const ACTIVE_STATUSES = ['SCHEDULED', 'RESCHEDULED'];
const idOf = (value: any) => String(value?._id ?? value);

@Injectable()
export class PlacementInterviewsService {
  constructor(
    @InjectModel(PlacementInterview.name) private readonly interviewModel: Model<PlacementInterviewDocument>,
    @InjectModel(PlacementApplication.name) private readonly applicationModel: Model<any>,
    @InjectModel(PlacementDrive.name) private readonly driveModel: Model<any>,
    @InjectModel(User.name) private readonly userModel: Model<any>,
    @InjectModel(StudentProfile.name) private readonly profileModel: Model<any>,
    private readonly drives: DrivesService,
    private readonly email: AuthEmailService,
    private readonly notifications: NotificationsService,
    private readonly audit: AuditService,
  ) {}

  async list(query: { status?: string; driveId?: string; round?: string; search?: string; date?: string; from?: string; to?: string; page?: string; limit?: string }) {
    const approvedDriveIds = (await this.drives.findAllForPlacementOfficer()).map((drive: any) => String(drive._id ?? drive.id));
    if (!approvedDriveIds.length) return { items: [], total: 0, page: Math.max(1, Number(query.page) || 1), limit: Math.min(100, Math.max(1, Number(query.limit) || 20)), totalPages: 1 };
    const filter: Record<string, any> = { driveId: { $in: approvedDriveIds } };
    if (query.driveId) filter.driveId = query.driveId;
    if (query.status === 'UPCOMING') { filter.status = { $in: ACTIVE_STATUSES }; filter.startsAt = { $gt: new Date() }; }
    else if (query.status === 'TODAY') {
      const start = new Date(); start.setHours(0, 0, 0, 0);
      const end = new Date(start); end.setDate(end.getDate() + 1);
      filter.status = { $in: ACTIVE_STATUSES }; filter.startsAt = { $gte: start, $lt: end };
    } else if (query.status) filter.status = query.status;
    if (query.round) filter.round = query.round;
    if (query.from || query.to) filter.startsAt = { ...(query.from ? { $gte: new Date(query.from) } : {}), ...(query.to ? { $lte: new Date(query.to) } : {}) };
    if (query.date) {
      const start = new Date(`${query.date}T00:00:00`);
      const end = new Date(start.getTime() + 24 * 60 * 60 * 1000);
      filter.startsAt = { $gte: start, $lt: end };
    }
    const records: any[] = await this.interviewModel.find(filter).sort({ startsAt: -1 }).lean().exec();
    return this.enrichAndPage(records, query);
  }

  async summary() {
    const driveIds = (await this.drives.findAllForPlacementOfficer()).map((drive: any) => String(drive._id ?? drive.id));
    if (!driveIds.length) return { upcoming: 0, today: 0, rescheduled: 0, cancelled: 0 };
    const items: any[] = await this.interviewModel.find({ driveId: { $in: driveIds } }).select('startsAt status').lean().exec();
    const now = new Date();
    const todayStart = new Date(now); todayStart.setHours(0, 0, 0, 0);
    const tomorrow = new Date(todayStart); tomorrow.setDate(tomorrow.getDate() + 1);
    return {
      upcoming: items.filter((item) => ACTIVE_STATUSES.includes(item.status) && new Date(item.startsAt) > now).length,
      today: items.filter((item) => ACTIVE_STATUSES.includes(item.status) && new Date(item.startsAt) >= todayStart && new Date(item.startsAt) < tomorrow).length,
      rescheduled: items.filter((item) => item.status === 'RESCHEDULED').length,
      cancelled: items.filter((item) => item.status === 'CANCELLED').length,
    };
  }

  async forStudent(studentId: string) {
    const driveIds = (await this.drives.findAllForPlacementOfficer()).map((drive: any) => String(drive._id ?? drive.id));
    if (!driveIds.length) return [];
    const items: any[] = await this.interviewModel.find({ studentId, driveId: { $in: driveIds } }).sort({ startsAt: 1 }).lean().exec();
    const driveMap = await this.driveMap(items);
    return items.map((item) => ({ ...this.serialize(item), drive: driveMap.get(idOf(item.driveId)) ?? null }));
  }

  async schedule(dto: SchedulePlacementInterviewDto, actorId: string) {
    const application = await this.applicationModel.findById(dto.applicationId).exec();
    if (!application) throw new NotFoundException('Application not found');
    if (![ApplicationStatus.SHORTLISTED, ApplicationStatus.INTERVIEW_SCHEDULED].includes(application.status)) throw new BadRequestException('Only shortlisted applicants can be scheduled for interview');
    const drive = await this.drives.findOneForPlacementOfficer(idOf(application.driveId));
    this.validateSchedule(dto.startsAt, dto.durationMinutes);
    this.validateMode(dto.mode, dto.meetingUrl, dto.venue, dto.building, dto.roomNumber);
    await this.assertNoOverlap(idOf(application.studentId), new Date(dto.startsAt), dto.durationMinutes);
    const round = dto.round.trim();
    const duplicate = await this.interviewModel.findOne({ applicationId: application._id, round, status: { $in: ACTIVE_STATUSES } }).lean().exec();
    if (duplicate) throw new ConflictException('An active interview is already scheduled for this candidate and round');
    const interview = await this.interviewModel.create({ ...dto, round, driveId: application.driveId, studentId: application.studentId, startsAt: new Date(dto.startsAt), status: 'SCHEDULED', createdBy: actorId, updatedBy: actorId, rescheduleHistory: [] });
    if (application.status === ApplicationStatus.SHORTLISTED) {
      application.status = ApplicationStatus.INTERVIEW_SCHEDULED;
      application.reviewedBy = actorId;
      application.reviewedAt = new Date();
      await application.save();
    }
    const location = dto.mode === 'ONLINE' ? `Online. Meeting link: ${dto.meetingUrl}` : `Offline at ${dto.venue}, ${dto.building}, room ${dto.roomNumber}`;
    const message = `Your ${round} interview for ${drive.companyName} — ${drive.roleTitle} is scheduled for ${new Date(dto.startsAt).toLocaleString()} (${dto.durationMinutes} minutes). ${location}`;
    await this.notify(interview, 'New Interview Scheduled', message);
    await this.emailStudent(interview, 'New Interview Scheduled', message);
    await this.audit.logAction({ actorId, actorRole: UserRole.PLACEMENT_OFFICER, action: 'INTERVIEW_SCHEDULED', resourceType: 'PlacementInterview', resourceId: String(interview._id), driveId: idOf(application.driveId), applicationId: String(application._id), studentId: idOf(application.studentId), metadata: { round, mode: dto.mode, startsAt: interview.startsAt } });
    return this.serialize(interview.toObject());
  }

  async reschedule(id: string, dto: ReschedulePlacementInterviewDto, actorId: string) {
    const interview = await this.getApproved(id);
    if (!ACTIVE_STATUSES.includes(interview.status)) throw new BadRequestException('Only active interviews can be rescheduled');
    const nextStartsAt = new Date(dto.startsAt);
    const nextDuration = dto.durationMinutes ?? interview.durationMinutes ?? 60;
    const nextMode = dto.mode ?? interview.mode;
    const nextDetails = { meetingUrl: dto.meetingUrl ?? interview.meetingUrl, venue: dto.venue ?? interview.venue, building: dto.building ?? interview.building, roomNumber: dto.roomNumber ?? interview.roomNumber };
    this.validateSchedule(dto.startsAt, nextDuration);
    this.validateMode(nextMode, nextDetails.meetingUrl, nextDetails.venue, nextDetails.building, nextDetails.roomNumber);
    await this.assertNoOverlap(idOf(interview.studentId), nextStartsAt, nextDuration, id);
    const previousStartsAt = interview.startsAt;
    interview.rescheduleHistory.push({
      startsAt: previousStartsAt,
      durationMinutes: interview.durationMinutes,
      mode: interview.mode,
      meetingUrl: interview.meetingUrl,
      venue: interview.venue,
      building: interview.building,
      roomNumber: interview.roomNumber,
      reason: dto.reason.trim(),
      updatedBy: actorId,
      updatedAt: new Date(),
    } as any);
    interview.startsAt = nextStartsAt;
    interview.durationMinutes = nextDuration;
    interview.mode = nextMode;
    Object.assign(interview, nextDetails);
    interview.status = 'RESCHEDULED';
    interview.updatedBy = actorId;
    await interview.save();
    const drive = await this.drives.findOneForPlacementOfficer(idOf(interview.driveId));
    const location = nextMode === 'ONLINE' ? `Online. Meeting link: ${nextDetails.meetingUrl}` : `Offline at ${nextDetails.venue}, ${nextDetails.building}, room ${nextDetails.roomNumber}`;
    const message = `Your ${interview.round} interview for ${drive.companyName} — ${drive.roleTitle} has been rescheduled to ${nextStartsAt.toLocaleString()} (${nextDuration} minutes). ${location} Reason: ${dto.reason.trim()}`;
    await this.notify(interview, 'Interview Rescheduled', message);
    await this.emailStudent(interview, 'Interview Rescheduled', message);
    await this.audit.logAction({ actorId, actorRole: UserRole.PLACEMENT_OFFICER, action: 'INTERVIEW_RESCHEDULED', resourceType: 'PlacementInterview', resourceId: id, driveId: idOf(interview.driveId), applicationId: idOf(interview.applicationId), studentId: idOf(interview.studentId), reason: dto.reason.trim(), metadata: { previousStartsAt, startsAt: interview.startsAt } });
    return this.serialize(interview.toObject());
  }

  async cancel(id: string, dto: CancelPlacementInterviewDto, actorId: string) {
    const interview = await this.getApproved(id);
    if (!ACTIVE_STATUSES.includes(interview.status)) throw new BadRequestException('Only active interviews can be cancelled');
    interview.status = 'CANCELLED';
    interview.cancellationReason = dto.reason.trim();
    interview.updatedBy = actorId;
    await interview.save();
    const drive = await this.drives.findOneForPlacementOfficer(idOf(interview.driveId));
    await this.notifications.createFromEvent({ recipientId: idOf(interview.studentId), type: NotificationType.INTERVIEW_CANCELLED, title: 'Interview Cancelled', message: `Your ${interview.round} interview for ${drive.companyName} — ${drive.roleTitle} was cancelled. Reason: ${dto.reason.trim()}`, actionUrl: '/student/interviews', entityType: 'placement-interview', entityId: String(interview._id), idempotencyKey: `placement-interview:${interview._id}:cancelled` });
    await this.emailStudent(interview, 'Interview Cancelled', `Your ${interview.round} interview for ${drive.companyName} — ${drive.roleTitle} was cancelled. Reason: ${dto.reason.trim()}`);
    await this.audit.logAction({ actorId, actorRole: UserRole.PLACEMENT_OFFICER, action: 'INTERVIEW_CANCELLED', resourceType: 'PlacementInterview', resourceId: id, driveId: idOf(interview.driveId), applicationId: idOf(interview.applicationId), studentId: idOf(interview.studentId), reason: dto.reason.trim() });
    return this.serialize(interview.toObject());
  }

  private async enrichAndPage(records: any[], query: { search?: string; page?: string; limit?: string }) {
    const [applications, drives, users, profiles] = await Promise.all([
      this.applicationModel.find({ _id: { $in: records.map((item) => item.applicationId) } }).select('studentId driveId status').lean().exec(),
      this.driveModel.find({ _id: { $in: records.map((item) => item.driveId) } }).select('companyName roleTitle package companyLogo').lean().exec(),
      this.userModel.find({ _id: { $in: records.map((item) => item.studentId) } }).select('fullName email').lean().exec(),
      this.profileModel.find({ userId: { $in: records.map((item) => item.studentId) } }).select('userId registrationNumber').lean().exec(),
    ]);
    const appMap = new Map(applications.map((item: any) => [idOf(item._id), item]));
    const driveMap = new Map(drives.map((item: any) => [idOf(item._id), item]));
    const userMap = new Map(users.map((item: any) => [idOf(item._id), item]));
    const profileMap = new Map(profiles.map((item: any) => [idOf(item.userId), item]));
    const needle = query.search?.trim().toLocaleLowerCase();
    const joined = records.map((item) => {
      const student = userMap.get(idOf(item.studentId));
      const drive = driveMap.get(idOf(item.driveId));
      return { ...this.serialize(item), applicationStatus: appMap.get(idOf(item.applicationId))?.status, student: student ? { id: idOf(item.studentId), ...student, registrationNumber: profileMap.get(idOf(item.studentId))?.registrationNumber ?? null } : null, drive: drive ? { id: idOf(item.driveId), ...drive } : null };
    }).filter((item) => !needle || [item.student?.fullName, item.student?.email, item.student?.registrationNumber, item.drive?.companyName, item.drive?.roleTitle].some((value) => String(value ?? '').toLocaleLowerCase().includes(needle)));
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(query.limit) || 20));
    const total = joined.length;
    return { items: joined.slice((page - 1) * limit, page * limit), total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) };
  }

  private async driveMap(items: any[]) {
    const drives: any[] = await this.driveModel.find({ _id: { $in: items.map((item) => item.driveId) } }).select('companyName roleTitle package companyLogo').lean().exec();
    return new Map(drives.map((drive) => [idOf(drive._id), { id: idOf(drive._id), companyName: drive.companyName, roleTitle: drive.roleTitle, package: drive.package, companyLogo: drive.companyLogo }]));
  }

  private async getApproved(id: string) {
    const interview = await this.interviewModel.findById(id).exec();
    if (!interview) throw new NotFoundException('Interview not found');
    await this.drives.findOneForPlacementOfficer(idOf(interview.driveId));
    return interview;
  }

  private validateSchedule(startsAt: string, duration: number) {
    if (!Number.isFinite(new Date(startsAt).getTime()) || new Date(startsAt).getTime() <= Date.now()) throw new BadRequestException('Interview time must be in the future');
    if (!Number.isInteger(duration) || duration < 15 || duration > 480) throw new BadRequestException('Interview duration must be between 15 and 480 minutes');
  }

  private validateMode(mode: string, meetingUrl?: string, venue?: string, building?: string, roomNumber?: string) {
    if (mode === 'ONLINE') {
      if (!meetingUrl) throw new BadRequestException('A meeting link is required for online interviews');
      try { const url = new URL(meetingUrl); if (!['http:', 'https:'].includes(url.protocol)) throw new Error(); }
      catch { throw new BadRequestException('Meeting link must be a valid HTTP or HTTPS URL'); }
    } else if (!venue?.trim() || !building?.trim() || !roomNumber?.trim()) {
      throw new BadRequestException('Venue, building, and room number are required for offline interviews');
    }
  }

  private async assertNoOverlap(studentId: string, startsAt: Date, durationMinutes: number, excludeId?: string) {
    const filter: Record<string, any> = { studentId, status: { $in: ACTIVE_STATUSES } };
    if (excludeId) filter._id = { $ne: excludeId };
    const existing: any[] = await this.interviewModel.find(filter).select('startsAt durationMinutes').lean().exec();
    const start = startsAt.getTime();
    const end = start + durationMinutes * 60_000;
    const overlap = existing.some((item) => {
      const otherStart = new Date(item.startsAt).getTime();
      const otherEnd = otherStart + Number(item.durationMinutes ?? 60) * 60_000;
      return start < otherEnd && otherStart < end;
    });
    if (overlap) throw new ConflictException('This student already has an overlapping scheduled interview');
  }

  private async notify(interview: any, title: string, message: string) {
    await this.notifications.createFromEvent({ recipientId: idOf(interview.studentId), type: NotificationType.INTERVIEW_SCHEDULED, title, message, actionUrl: '/student/interviews', entityType: 'placement-interview', entityId: String(interview._id), idempotencyKey: `placement-interview:${interview._id}:${interview.status}:${new Date(interview.startsAt).toISOString()}` });
  }

  private async emailStudent(interview: any, subject: string, message: string) {
    const student: any = await this.userModel.findById(idOf(interview.studentId)).select('fullName email').lean().exec();
    if (student?.email) await this.email.sendInterviewUpdate(student.email, student.fullName || 'Student', subject, message);
  }

  private serialize(item: any) {
    const { _id, __v, ...rest } = item;
    return { ...rest, id: idOf(_id), driveId: idOf(item.driveId), applicationId: idOf(item.applicationId), studentId: idOf(item.studentId) };
  }
}
