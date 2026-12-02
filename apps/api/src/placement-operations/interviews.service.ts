import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ApplicationStatus, NotificationType, UserRole } from '@placecampus/shared-types';
import { Model } from 'mongoose';
import { NotificationsService } from '../notifications/notifications.service.js';
import { AuditService } from '../audit/audit.service.js';
import { PlacementApplication } from '../applications/schemas/application.schema.js';
import { PlacementDrive } from '../drives/schemas/placement-drive.schema.js';
import { User } from '../users/schemas/user.schema.js';
import { CompletePlacementInterviewDto, ReschedulePlacementInterviewDto, SchedulePlacementInterviewDto } from './dto/interview.dto.js';
import { PlacementInterview, PlacementInterviewDocument } from './schemas/placement-interview.schema.js';

@Injectable()
export class PlacementInterviewsService {
  constructor(
    @InjectModel(PlacementInterview.name) private readonly interviewModel: Model<PlacementInterviewDocument>,
    @InjectModel(PlacementApplication.name) private readonly applicationModel: Model<any>,
    @InjectModel(PlacementDrive.name) private readonly driveModel: Model<any>,
    @InjectModel(User.name) private readonly userModel: Model<any>,
    private readonly notifications: NotificationsService,
    private readonly audit: AuditService,
  ) {}

  async list(query: { status?: string; driveId?: string; from?: string; to?: string; page?: string; limit?: string }) {
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(query.limit) || 50));
    const filter: Record<string, any> = {};
    if (query.status) filter.status = query.status;
    if (query.driveId) filter.driveId = query.driveId;
    if (query.from || query.to) filter.startsAt = { ...(query.from ? { $gte: new Date(query.from) } : {}), ...(query.to ? { $lte: new Date(query.to) } : {}) };
    const [items, total] = await Promise.all([
      this.interviewModel.find(filter).sort({ startsAt: -1 }).skip((page - 1) * limit).limit(limit).lean().exec(),
      this.interviewModel.countDocuments(filter).exec(),
    ]);
    const [applications, drives, users] = await Promise.all([
      this.applicationModel.find({ _id: { $in: items.map((item: any) => item.applicationId) } }).select('studentId driveId status').lean().exec(),
      this.driveModel.find({ _id: { $in: items.map((item: any) => item.driveId) } }).select('companyName roleTitle').lean().exec(),
      this.userModel.find({ _id: { $in: items.map((item: any) => item.studentId) } }).select('fullName email').lean().exec(),
    ]);
    const appMap = new Map<string, any>(applications.map((item: any) => [String(item._id), item] as [string, any]));
    const driveMap = new Map<string, any>(drives.map((item: any) => [String(item._id), item] as [string, any]));
    const userMap = new Map<string, any>(users.map((item: any) => [String(item._id), item] as [string, any]));
    return { items: items.map((item: any) => ({ ...this.serialize(item), applicationStatus: appMap.get(String(item.applicationId))?.status, student: userMap.get(String(item.studentId)) ? { id: String(item.studentId), ...userMap.get(String(item.studentId)) } : null, drive: driveMap.get(String(item.driveId)) ? { id: String(item.driveId), ...driveMap.get(String(item.driveId)) } : null })), total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) };
  }

  async schedule(dto: SchedulePlacementInterviewDto, actorId: string) {
    const application = await this.applicationModel.findById(dto.applicationId).exec();
    if (!application) throw new NotFoundException('Application not found');
    if (![ApplicationStatus.SHORTLISTED, ApplicationStatus.INTERVIEW_SCHEDULED].includes(application.status)) throw new BadRequestException('Only shortlisted applicants can be scheduled for interview');
    if (new Date(dto.startsAt).getTime() <= Date.now()) throw new BadRequestException('Interview time must be in the future');
    if (dto.mode === 'ONLINE' && !dto.meetingUrl?.trim()) throw new BadRequestException('A meeting link is required for online interviews');
    if (dto.mode === 'OFFLINE' && !dto.venue?.trim()) throw new BadRequestException('A venue is required for offline interviews');
    const interview = await this.interviewModel.create({ ...dto, driveId: application.driveId, studentId: application.studentId, startsAt: new Date(dto.startsAt), status: 'SCHEDULED', createdBy: actorId });
    const previousStatus = application.status;
    if (application.status === ApplicationStatus.SHORTLISTED) {
      application.status = ApplicationStatus.INTERVIEW_SCHEDULED;
      application.reviewedBy = actorId;
      application.reviewedAt = new Date();
      await application.save();
    }
    const drive: any = await this.driveModel.findById(application.driveId).select('companyName roleTitle').lean().exec();
    await this.notifications.createFromEvent({ recipientId: String(application.studentId), type: NotificationType.INTERVIEW_SCHEDULED, title: 'Placement interview scheduled', message: `Your ${dto.round} interview for ${drive?.companyName ?? 'a placement drive'} is scheduled. Open Applications to view the details.`, actionUrl: `/student/applications/${application._id}`, entityType: 'placement-interview', entityId: String(interview._id), idempotencyKey: `placement-interview:${interview._id}:scheduled` });
    await this.audit.logAction({ actorId, actorRole: UserRole.PLACEMENT_OFFICER, action: 'INTERVIEW_SCHEDULED', resourceType: 'PlacementInterview', resourceId: String(interview._id), driveId: String(application.driveId), applicationId: String(application._id), studentId: String(application.studentId), metadata: { previousApplicationStatus: previousStatus, round: dto.round } });
    return this.serialize(interview.toObject());
  }

  async reschedule(id: string, dto: ReschedulePlacementInterviewDto, actorId: string) {
    const interview = await this.get(id);
    if (interview.status !== 'SCHEDULED') throw new BadRequestException('Only scheduled interviews can be rescheduled');
    if (new Date(dto.startsAt).getTime() <= Date.now()) throw new BadRequestException('Interview time must be in the future');
    interview.startsAt = new Date(dto.startsAt);
    await interview.save();
    await this.notifications.createFromEvent({ recipientId: String(interview.studentId), type: NotificationType.INTERVIEW_SCHEDULED, title: 'Placement interview rescheduled', message: `Your ${interview.round} interview has a new time. Open Applications to view the details.`, actionUrl: `/student/applications/${interview.applicationId}`, entityType: 'placement-interview', entityId: String(interview._id), idempotencyKey: `placement-interview:${interview._id}:rescheduled:${interview.startsAt.toISOString()}` });
    await this.audit.logAction({ actorId, actorRole: UserRole.PLACEMENT_OFFICER, action: 'INTERVIEW_RESCHEDULED', resourceType: 'PlacementInterview', resourceId: String(interview._id), driveId: String(interview.driveId), applicationId: String(interview.applicationId), studentId: String(interview.studentId), metadata: { reason: dto.reason } });
    return this.serialize(interview.toObject());
  }

  async cancel(id: string, reason: string | undefined, actorId: string) {
    const interview = await this.get(id);
    if (interview.status !== 'SCHEDULED') throw new BadRequestException('Only scheduled interviews can be cancelled');
    interview.status = 'CANCELLED';
    interview.cancellationReason = reason?.trim();
    await interview.save();
    await this.notifications.createFromEvent({ recipientId: String(interview.studentId), type: NotificationType.INTERVIEW_CANCELLED, title: 'Placement interview cancelled', message: `Your ${interview.round} interview was cancelled${reason?.trim() ? `: ${reason.trim()}` : '.'}`, actionUrl: `/student/applications/${interview.applicationId}`, entityType: 'placement-interview', entityId: String(interview._id), idempotencyKey: `placement-interview:${interview._id}:cancelled` });
    await this.audit.logAction({ actorId, actorRole: UserRole.PLACEMENT_OFFICER, action: 'INTERVIEW_CANCELLED', resourceType: 'PlacementInterview', resourceId: String(interview._id), driveId: String(interview.driveId), applicationId: String(interview.applicationId), studentId: String(interview.studentId), reason });
    return this.serialize(interview.toObject());
  }

  async complete(id: string, dto: CompletePlacementInterviewDto, actorId: string) {
    const interview = await this.get(id);
    if (interview.status !== 'SCHEDULED') throw new BadRequestException('Only scheduled interviews can be completed');
    interview.status = 'COMPLETED';
    interview.feedback = dto.feedback.trim();
    interview.recommendation = dto.recommendation;
    await interview.save();
    await this.audit.logAction({ actorId, actorRole: UserRole.PLACEMENT_OFFICER, action: 'INTERVIEW_COMPLETED', resourceType: 'PlacementInterview', resourceId: String(interview._id), driveId: String(interview.driveId), applicationId: String(interview.applicationId), studentId: String(interview.studentId), metadata: { recommendation: dto.recommendation } });
    return this.serialize(interview.toObject());
  }

  private get(id: string) { return this.interviewModel.findById(id).exec().then((row) => { if (!row) throw new NotFoundException('Interview not found'); return row; }); }
  private serialize(item: any) { const { _id, __v, ...rest } = item; return { ...rest, id: String(_id), driveId: String(item.driveId), applicationId: String(item.applicationId), studentId: String(item.studentId) }; }
}
