import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ApplicationStatus, NotificationType, UserRole } from '@placecampus/shared-types';
import { Model } from 'mongoose';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { AuditService } from '../audit/audit.service.js';
import { PlacementApplication } from '../applications/schemas/application.schema.js';
import { PlacementDrive } from '../drives/schemas/placement-drive.schema.js';
import { User } from '../users/schemas/user.schema.js';
import { CreatePlacementOfferDto, UpdatePlacementOfferDto } from './dto/offer.dto.js';
import { PlacementOffer, PlacementOfferDocument } from './schemas/placement-offer.schema.js';
import { NotificationsService } from '../notifications/notifications.service.js';

@Injectable()
export class PlacementOffersService {
  constructor(
    @InjectModel(PlacementOffer.name) private readonly offerModel: Model<PlacementOfferDocument>,
    @InjectModel(PlacementApplication.name) private readonly applicationModel: Model<any>,
    @InjectModel(PlacementDrive.name) private readonly driveModel: Model<any>,
    @InjectModel(User.name) private readonly userModel: Model<any>,
    private readonly audit: AuditService,
    private readonly events: EventEmitter2,
    private readonly notifications: NotificationsService,
  ) {}

  async list(query: { status?: string; driveId?: string; department?: string; search?: string; page?: string; limit?: string }) {
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(query.limit) || 50));
    const filter: Record<string, any> = {};
    if (query.status) filter.status = query.status;
    if (query.driveId) filter.driveId = query.driveId;
    const [rows, total] = await Promise.all([
      this.offerModel.find(filter).sort({ releasedAt: -1 }).skip((page - 1) * limit).limit(limit).lean().exec(),
      this.offerModel.countDocuments(filter).exec(),
    ]);
    const [applications, drives, users, profiles] = await Promise.all([
      this.applicationModel.find({ _id: { $in: rows.map((item: any) => item.applicationId) } }).select('status appliedAt').lean().exec(),
      this.driveModel.find({ _id: { $in: rows.map((item: any) => item.driveId) } }).select('companyName roleTitle').lean().exec(),
      this.userModel.find({ _id: { $in: rows.map((item: any) => item.studentId) } }).select('fullName email').lean().exec(),
      this.offerModel.db.collection('student_profiles').find({ userId: { $in: rows.map((item: any) => item.studentId) } }, { projection: { userId: 1, department: 1, registrationNumber: 1 } }).toArray(),
    ]);
    const appMap = new Map<string, any>(applications.map((item: any) => [String(item._id), item] as [string, any]));
    const driveMap = new Map<string, any>(drives.map((item: any) => [String(item._id), item] as [string, any]));
    const userMap = new Map<string, any>(users.map((item: any) => [String(item._id), item] as [string, any]));
    const profileMap = new Map(profiles.map((item: any) => [String(item.userId), item]));
    const items = rows.map((row: any) => {
      const student = userMap.get(String(row.studentId));
      const profile = profileMap.get(String(row.studentId));
      const drive = driveMap.get(String(row.driveId));
      return { ...this.serialize(row), student: student ? { id: String(row.studentId), fullName: student.fullName, email: student.email, department: profile?.department, registrationNumber: profile?.registrationNumber } : null, drive: drive ? { id: String(row.driveId), ...drive } : null, applicationStatus: appMap.get(String(row.applicationId))?.status };
    }).filter((row: any) => (!query.search || `${row.student?.fullName ?? ''} ${row.companyName} ${row.position} ${row.student?.registrationNumber ?? ''}`.toLocaleLowerCase().includes(query.search.trim().toLocaleLowerCase())) && (!query.department || row.student?.department === query.department));
    return { items, total: query.search || query.department ? items.length : total, page, limit, totalPages: Math.max(1, Math.ceil((query.search || query.department ? items.length : total) / limit)) };
  }

  async create(dto: CreatePlacementOfferDto, actorId: string) {
    const application = await this.applicationModel.findById(dto.applicationId).exec();
    if (!application) throw new NotFoundException('Application not found');
    if (![ApplicationStatus.INTERVIEW_SCHEDULED, ApplicationStatus.OFFER_RELEASED, ApplicationStatus.SELECTED].includes(application.status)) throw new BadRequestException('Only interviewed applicants can receive an offer');
    if (await this.offerModel.exists({ applicationId: dto.applicationId })) throw new ConflictException('An offer already exists for this application');
    const drive: any = await this.driveModel.findById(application.driveId).select('companyName roleTitle').lean().exec();
    if (!drive) throw new NotFoundException('Placement drive not found');
    let offer: any;
    try {
      offer = await this.offerModel.create({ ...dto, driveId: application.driveId, studentId: application.studentId, companyName: drive.companyName, position: dto.position.trim(), currency: dto.currency || 'INR', releasedAt: new Date(dto.releasedAt), joiningDate: dto.joiningDate ? new Date(dto.joiningDate) : undefined, status: 'RELEASED', createdBy: actorId });
    } catch (error: any) {
      if (error?.code === 11000) throw new ConflictException('An offer already exists for this application');
      throw error;
    }
    if (application.status !== ApplicationStatus.OFFER_RELEASED && application.status !== ApplicationStatus.SELECTED) {
      const previousStatus = application.status;
      application.status = ApplicationStatus.OFFER_RELEASED;
      application.reviewedBy = actorId;
      application.reviewedAt = new Date();
      await application.save();
      this.events.emit('application.status-changed', { application, previousStatus });
    }
    await this.audit.logAction({ actorId, actorRole: UserRole.PLACEMENT_OFFICER, action: 'OFFER_RELEASED', resourceType: 'PlacementOffer', resourceId: String(offer._id), driveId: String(application.driveId), applicationId: String(application._id), studentId: String(application.studentId), metadata: { ctc: offer.ctc, currency: offer.currency } });
    await this.notifications.createFromEvent({ recipientId: String(application.studentId), type: NotificationType.APPLICATION_STATUS_CHANGED, title: 'Placement offer released', message: `A ${offer.position} offer from ${drive.companyName} is available. Review your application for next steps.`, actionUrl: `/student/applications/${application._id}`, entityType: 'placement-offer', entityId: String(offer._id), idempotencyKey: `placement-offer:${offer._id}:released` });
    return this.serialize(offer.toObject());
  }

  async update(id: string, dto: UpdatePlacementOfferDto, actorId: string) {
    const offer = await this.offerModel.findById(id).exec();
    if (!offer) throw new NotFoundException('Offer not found');
    const previousOfferStatus = offer.status;
    if (dto.status && dto.status !== offer.status) {
      const allowed: Record<string, string[]> = { RELEASED: ['ACCEPTED', 'REJECTED'], ACCEPTED: ['JOINED', 'REJECTED'] };
      if (!allowed[offer.status]?.includes(dto.status)) throw new BadRequestException(`Cannot transition offer from ${offer.status} to ${dto.status}`);
      offer.status = dto.status;
    }
    if (dto.joiningDate) offer.joiningDate = new Date(dto.joiningDate);
    if (dto.notes !== undefined) offer.notes = dto.notes;
    await offer.save();
    const applicationForNotice: any = await this.applicationModel.findById(offer.applicationId).select('studentId').lean().exec();
    if (['ACCEPTED', 'JOINED'].includes(offer.status)) {
      const application = await this.applicationModel.findById(offer.applicationId).exec();
      if (application && application.status === ApplicationStatus.OFFER_RELEASED) {
        const previousStatus = application.status;
        application.status = ApplicationStatus.SELECTED;
        application.reviewedBy = actorId;
        application.reviewedAt = new Date();
        await application.save();
        this.events.emit('application.status-changed', { application, previousStatus });
      }
    }
    await this.audit.logAction({ actorId, actorRole: UserRole.PLACEMENT_OFFICER, action: offer.status === 'JOINED' ? 'STUDENT_JOINED' : 'OFFER_STATUS_CHANGED', resourceType: 'PlacementOffer', resourceId: String(offer._id), driveId: String(offer.driveId), applicationId: String(offer.applicationId), studentId: String(offer.studentId), metadata: { previousOfferStatus, status: offer.status } });
    if (dto.status && dto.status !== previousOfferStatus) await this.notifications.createFromEvent({ recipientId: String(applicationForNotice?.studentId ?? offer.studentId), type: NotificationType.APPLICATION_STATUS_CHANGED, title: 'Placement offer updated', message: `Your offer status is now ${offer.status.toLocaleLowerCase()}.`, actionUrl: `/student/applications/${offer.applicationId}`, entityType: 'placement-offer', entityId: String(offer._id), idempotencyKey: `placement-offer:${offer._id}:status:${offer.status}` });
    return this.serialize(offer.toObject());
  }

  private serialize(row: any) { const { _id, __v, ...rest } = row; return { ...rest, id: String(_id), applicationId: String(row.applicationId), driveId: String(row.driveId), studentId: String(row.studentId) }; }
}
