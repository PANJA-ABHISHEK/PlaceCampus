import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { randomUUID } from 'crypto';
import { Model, Types } from 'mongoose';
import { DriveRequestStatus, DriveStatus, NotificationType, UserRole } from '@placecampus/shared-types';
import { AuditService } from '../audit/audit.service.js';
import { DrivesService } from '../drives/drives.service.js';
import { PlacementDrive, PlacementDriveDocument } from '../drives/schemas/placement-drive.schema.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { StorageService } from '../storage/storage.service.js';
import { User, UserDocument } from '../users/schemas/user.schema.js';
import { CreateDriveRequestDto } from './dto/drive-request.dto.js';
import { DriveRequest, DriveRequestDocument } from './schemas/drive-request.schema.js';

@Injectable()
export class DriveRequestsService {
  constructor(
    @InjectModel(DriveRequest.name) private readonly requestModel: Model<DriveRequestDocument>,
    @InjectModel(User.name) private readonly userModel: Model<UserDocument>,
    @InjectModel(PlacementDrive.name) private readonly driveModel: Model<PlacementDriveDocument>,
    private readonly drives: DrivesService,
    private readonly notifications: NotificationsService,
    private readonly audit: AuditService,
    private readonly storage: StorageService,
  ) {}

  async create(dto: CreateDriveRequestDto, recruiterId: string) {
    if (dto.minimumPackage != null && dto.maximumPackage != null && dto.minimumPackage > dto.maximumPackage) {
      throw new BadRequestException('Minimum package cannot exceed maximum package');
    }
    this.validateDates(dto);
    const recruiter = await this.userModel.findById(recruiterId).select('fullName email companyName').lean().exec();
    if (!recruiter) throw new ForbiddenException('Recruiter account was not found');
    const doc = await this.requestModel.create({
      ...dto,
      companyName: dto.companyName.trim(),
      contactEmail: dto.contactEmail.trim().toLowerCase(),
      requiredSkills: this.cleanList(dto.requiredSkills),
      eligibleDepartments: this.cleanList(dto.eligibleDepartments),
      selectionRounds: this.cleanList(dto.selectionRounds),
      status: DriveRequestStatus.PENDING_REVIEW,
      requestCode: `DR-${new Date().getFullYear()}-${randomUUID().slice(0, 8).toUpperCase()}`,
      recruiterId,
      messages: [],
      internalComments: [],
      documents: [],
    });
    const reviewers = await this.userModel.find({ isActive: true, $or: [
      { role: { $in: [UserRole.PLACEMENT_HEAD, UserRole.ADMIN] } },
      { roles: { $in: [UserRole.PLACEMENT_HEAD, UserRole.ADMIN] } },
    ] }).distinct('_id').exec();
    await this.notifications.createForRecipients(reviewers.map(String), {
      type: NotificationType.DRIVE_REQUEST_SUBMITTED,
      title: 'Drive request needs review',
      message: `${dto.companyName} submitted ${dto.jobTitle} for review.`,
      actionUrl: `/placement-head/requests/${doc.id}`,
      entityType: 'drive_request',
      entityId: String(doc._id),
      idempotencyKeyPrefix: `drive-request-submitted:${doc.id}`,
    });
    await this.audit.logAction({ actorId: recruiterId, actorRole: UserRole.RECRUITER, action: 'DRIVE_REQUEST_SUBMITTED', resourceType: 'DriveRequest', resourceId: String(doc._id) });
    return this.toPublic(doc.toObject(), true);
  }

  async listForRecruiter(recruiterId: string) {
    const rows = await this.requestModel.find({ recruiterId }).sort({ createdAt: -1 }).lean().exec();
    return rows.map((row) => this.toPublic(row, true));
  }

  async listForHead(status?: DriveRequestStatus) {
    const filter = status ? { status } : {};
    const rows = await this.requestModel.find(filter).sort({ createdAt: -1 }).populate('recruiterId', 'fullName email companyName').lean().exec();
    return rows.map((row: any) => this.toPublic(row, false));
  }

  async getForRecruiter(id: string, recruiterId: string) {
    const row = await this.find(id);
    if (String(row.recruiterId) !== recruiterId) throw new ForbiddenException('You can only view your own drive requests');
    return this.toPublic(row, true);
  }

  async getForHead(id: string) {
    return this.toPublic(await this.find(id), false);
  }

  async uploadDocument(id: string, recruiterId: string, file: any) {
    const request = await this.find(id);
    if (String(request.recruiterId) !== recruiterId) throw new ForbiddenException('You can only upload files to your own drive request');
    if (request.status !== DriveRequestStatus.PENDING_REVIEW && request.status !== DriveRequestStatus.UNDER_CLARIFICATION) {
      throw new BadRequestException('Documents can only be added while the request is under review');
    }
    if (!file) throw new BadRequestException('A document file is required');
    const saved = await this.storage.saveFile(`drive-requests/${recruiterId}/${id}`, file);
    request.documents.push({ ...saved, key: saved.key, url: `/api/v1/recruiter/drive-requests/${id}/documents/${saved.id}`, uploadedAt: new Date() } as any);
    await request.save();
    await this.audit.logAction({ actorId: recruiterId, actorRole: UserRole.RECRUITER, action: 'DRIVE_REQUEST_DOCUMENT_UPLOADED', resourceType: 'DriveRequest', resourceId: id, metadata: { documentId: saved.id, mimeType: saved.mimeType, size: saved.size } });
    return this.toPublic(request.toObject(), true);
  }

  async downloadDocument(id: string, fileId: string, actorId: string, isHead: boolean) {
    const request = await this.find(id);
    if (!isHead && String(request.recruiterId) !== actorId) throw new ForbiddenException('You cannot access this request document');
    const file = request.documents.find((item) => item.id === fileId);
    if (!file) throw new NotFoundException('Drive request document not found');
    return { file, buffer: await this.storage.getFileBuffer(file.key) };
  }

  async requestClarification(id: string, actorId: string, message: string) {
    const request = await this.find(id);
    if (request.status !== DriveRequestStatus.PENDING_REVIEW && request.status !== DriveRequestStatus.UNDER_CLARIFICATION) throw new BadRequestException('Clarification cannot be requested in the current status');
    request.status = DriveRequestStatus.UNDER_CLARIFICATION;
    request.reviewReason = message.trim();
    request.messages.push({ messageId: randomUUID(), authorId: actorId, authorRole: UserRole.PLACEMENT_HEAD, message: message.trim(), createdAt: new Date() } as any);
    await request.save();
    await this.notify(request.recruiterId, NotificationType.DRIVE_REQUEST_UPDATED, 'Clarification requested', `Please respond to the clarification for ${request.requestCode}.`, `/recruiter/drive-requests/${request.id}`, request.id, `clarification:${request.id}:${request.messages.length}`);
    await this.audit.logAction({ actorId, actorRole: UserRole.PLACEMENT_HEAD, action: 'DRIVE_REQUEST_CLARIFICATION_REQUESTED', resourceType: 'DriveRequest', resourceId: id, reason: message.trim() });
    return this.toPublic(request.toObject(), false);
  }

  async replyToClarification(id: string, recruiterId: string, message: string) {
    const request = await this.find(id);
    if (String(request.recruiterId) !== recruiterId) throw new ForbiddenException('You can only respond to your own drive request');
    if (request.status !== DriveRequestStatus.UNDER_CLARIFICATION) throw new BadRequestException('This request is not waiting for clarification');
    request.messages.push({ messageId: randomUUID(), authorId: recruiterId, authorRole: UserRole.RECRUITER, message: message.trim(), createdAt: new Date() } as any);
    request.status = DriveRequestStatus.PENDING_REVIEW;
    request.reviewReason = undefined;
    await request.save();
    const reviewers = await this.userModel.find({ isActive: true, $or: [ { role: { $in: [UserRole.PLACEMENT_HEAD, UserRole.ADMIN] } }, { roles: { $in: [UserRole.PLACEMENT_HEAD, UserRole.ADMIN] } } ] }).distinct('_id').exec();
    await this.notifications.createForRecipients(reviewers.map(String), {
      type: NotificationType.DRIVE_REQUEST_UPDATED,
      title: 'Recruiter responded to clarification',
      message: `${request.companyName} responded to ${request.requestCode}.`,
      actionUrl: `/placement-head/requests/${request.id}`,
      entityType: 'drive_request', entityId: String(request._id), idempotencyKeyPrefix: `drive-request-reply:${request.id}:${request.messages.length}`,
    });
    await this.audit.logAction({ actorId: recruiterId, actorRole: UserRole.RECRUITER, action: 'DRIVE_REQUEST_CLARIFICATION_REPLIED', resourceType: 'DriveRequest', resourceId: id });
    return this.toPublic(request.toObject(), true);
  }

  async addInternalComment(id: string, actorId: string, comment: string) {
    const request = await this.find(id);
    if (request.status === DriveRequestStatus.APPROVED || request.status === DriveRequestStatus.REJECTED) throw new BadRequestException('Review comments are closed for this request');
    request.internalComments.push({ authorId: actorId, comment: comment.trim(), createdAt: new Date() } as any);
    await request.save();
    await this.audit.logAction({ actorId, actorRole: UserRole.PLACEMENT_HEAD, action: 'DRIVE_REQUEST_INTERNAL_COMMENT_ADDED', resourceType: 'DriveRequest', resourceId: id, metadata: { comment: comment.trim() } });
    return this.toPublic(request.toObject(), false);
  }

  async reject(id: string, actorId: string, reason: string) {
    const request = await this.find(id);
    if (request.status !== DriveRequestStatus.PENDING_REVIEW && request.status !== DriveRequestStatus.UNDER_CLARIFICATION) throw new BadRequestException('Only requests under review can be rejected');
    request.status = DriveRequestStatus.REJECTED;
    request.reviewReason = reason.trim();
    await request.save();
    await this.notify(request.recruiterId, NotificationType.DRIVE_REQUEST_UPDATED, 'Drive request rejected', `The request ${request.requestCode} was rejected: ${reason.trim()}`, `/recruiter/drive-requests/${request.id}`, request.id, `rejected:${request.id}`);
    await this.audit.logAction({ actorId, actorRole: UserRole.PLACEMENT_HEAD, action: 'DRIVE_REQUEST_REJECTED', resourceType: 'DriveRequest', resourceId: id, reason: reason.trim() });
    return this.toPublic(request.toObject(), false);
  }

  async approve(id: string, actorId: string) {
    const request = await this.find(id);
    if (String(request.recruiterId) === actorId) throw new ForbiddenException('A recruiter cannot approve their own request');
    if (request.status !== DriveRequestStatus.PENDING_REVIEW) throw new BadRequestException('Only requests pending review can be approved');
    if (request.placementDriveId) throw new BadRequestException('This request already has a placement drive');
    const drive = await this.drives.create({
      companyName: request.companyName,
      roleTitle: request.jobTitle,
      description: request.jobDescription,
      location: request.jobLocation || request.companyLocation,
      workMode: request.workMode,
      package: request.package || request.stipend || (request.minimumPackage != null ? `${request.minimumPackage} - ${request.maximumPackage ?? request.minimumPackage} LPA` : undefined),
      vacancies: request.vacancies,
      minimumPackage: request.minimumPackage,
      maximumPackage: request.maximumPackage,
      stipend: request.stipend,
      employmentType: request.jobType,
      requiredQualifications: request.requiredQualifications,
      experienceRequirements: request.experienceRequirements,
      applicationStart: request.applicationOpening,
      applicationDeadline: request.applicationDeadline,
      driveDate: request.driveDate,
      prePlacementTalkDate: request.prePlacementTalkDate,
      resultDate: request.resultDate,
      selectionRounds: request.selectionRounds,
      assessmentType: request.assessmentType,
      interviewMode: request.interviewMode,
      requirements: {
        minimumCGPA: request.minimumCGPA,
        minimumPercentage: request.minimumPercentage,
        maximumBacklogs: request.maximumBacklogs,
        graduationYear: request.graduationYear,
        allowedDepartments: request.eligibleDepartments,
        skills: request.requiredSkills.map((name, index) => ({ skillId: `request-skill-${index}`, skillName: name, minimumLevel: 1, isOptional: false })),
      },
    } as any, actorId);
    request.status = DriveRequestStatus.APPROVED;
    request.placementDriveId = String(drive._id);
    await request.save();
    await this.driveModel.updateOne({ _id: drive._id }, { $set: { driveRequestId: String(request._id), companyIndustry: request.industry, companyDescription: request.companyProfile } }).exec();
    await this.notify(request.recruiterId, NotificationType.DRIVE_REQUEST_UPDATED, 'Drive request approved', `The request ${request.requestCode} was approved. The drive is ready for institutional scheduling.`, `/recruiter/drive-requests/${request.id}`, request.id, `approved:${request.id}`);
    await this.audit.logAction({ actorId, actorRole: UserRole.PLACEMENT_HEAD, action: 'DRIVE_REQUEST_APPROVED', resourceType: 'DriveRequest', resourceId: id, driveId: String(drive._id) });
    return { request: this.toPublic(request.toObject(), false), drive: await this.drives.findOne(String(drive._id)) };
  }

  private async notify(recipientId: string, type: NotificationType, title: string, message: string, actionUrl: string, requestId: string, idempotencyKey: string) {
    await this.notifications.createFromEvent({ recipientId: String(recipientId), type, title, message, actionUrl, entityType: 'drive_request', entityId: requestId, idempotencyKey });
  }

  private async find(id: string): Promise<DriveRequestDocument> {
    if (!Types.ObjectId.isValid(id)) throw new NotFoundException('Drive request not found');
    const row = await this.requestModel.findById(id).exec();
    if (!row) throw new NotFoundException('Drive request not found');
    return row;
  }

  private cleanList(values?: string[]) { return [...new Set((values || []).map((value) => value.trim()).filter(Boolean))]; }

  private validateDates(dto: CreateDriveRequestDto) {
    const entries = [dto.applicationOpening, dto.applicationDeadline, dto.prePlacementTalkDate, dto.driveDate, dto.resultDate].filter(Boolean);
    if (entries.some((date) => Number.isNaN(Date.parse(date!)))) throw new BadRequestException('Dates must be valid date values');
    if (dto.applicationOpening && dto.applicationDeadline && Date.parse(dto.applicationOpening) > Date.parse(dto.applicationDeadline)) throw new BadRequestException('Application opening must be before the deadline');
  }

  private toPublic(row: any, recruiterView: boolean) {
    const source = typeof row?.toObject === 'function' ? row.toObject() : row;
    const recruiter = source.recruiterId && typeof source.recruiterId === 'object' ? source.recruiterId : null;
    const data = { ...source, id: String(source._id), recruiterId: String(recruiter?._id ?? source.recruiterId), recruiterName: recruiter?.fullName, recruiterEmail: recruiter?.email,
      documents: (source.documents || []).map(({ key: _key, ...file }: any) => file),
      messages: (source.messages || []).map((message: any) => ({ ...message, id: String(message.messageId || message._id || randomUUID()), authorId: String(message.authorId) })),
      internalComments: recruiterView ? undefined : (source.internalComments || []).map((comment: any) => ({ ...comment, authorId: String(comment.authorId) })),
      placementDriveId: source.placementDriveId ? String(source.placementDriveId) : undefined,
    };
    delete data._id;
    delete data.__v;
    if (recruiterView) { delete data.recruiterName; delete data.recruiterEmail; delete data.internalComments; }
    return data;
  }
}
