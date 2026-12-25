import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException, Optional } from '@nestjs/common';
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
import { RecruiterProfile, RecruiterProfileDocument } from '../recruiter/schemas/recruiter-profile.schema.js';
import { PlacementCompany, PlacementCompanyDocument } from '../placement-operations/schemas/company.schema.js';
import { Skill, SkillDocument } from '../skills/schemas/skill.schema.js';
import { normalizeSkillKey } from '../skills/skill-normalization.js';

@Injectable()
export class DriveRequestsService {
  constructor(
    @InjectModel(DriveRequest.name) private readonly requestModel: Model<DriveRequestDocument>,
    @InjectModel(User.name) private readonly userModel: Model<UserDocument>,
    @InjectModel(PlacementDrive.name) private readonly driveModel: Model<PlacementDriveDocument>,
    @InjectModel(RecruiterProfile.name) private readonly recruiterProfileModel: Model<RecruiterProfileDocument>,
    private readonly drives: DrivesService,
    private readonly notifications: NotificationsService,
    private readonly audit: AuditService,
    private readonly storage: StorageService,
    @Optional() @InjectModel(PlacementCompany.name) private readonly companyModel?: Model<PlacementCompanyDocument>,
    @Optional() @InjectModel(Skill.name) private readonly skillModel?: Model<SkillDocument>,
  ) {}

  /** Maps taxonomy skill names and synonyms to the canonical skill, so approved drives carry real skill ids that matching can compare. */
  private async skillLookup(): Promise<Map<string, { id: string; name: string }>> {
    const lookup = new Map<string, { id: string; name: string }>();
    if (!this.skillModel) return lookup;
    const skills = (await this.skillModel.find({ active: true }).select('_id name synonyms').lean().exec()) as any[];
    for (const skill of skills) {
      const entry = { id: String(skill._id), name: skill.name };
      for (const alias of skill.synonyms ?? []) { const key = normalizeSkillKey(alias); if (key && !lookup.has(key)) lookup.set(key, entry); }
    }
    for (const skill of skills) { const key = normalizeSkillKey(skill.name); if (key) lookup.set(key, { id: String(skill._id), name: skill.name }); }
    return lookup;
  }

  async create(dto: CreateDriveRequestDto, recruiterId: string) {
    if (dto.minimumPackage != null && dto.maximumPackage != null && dto.minimumPackage > dto.maximumPackage) {
      throw new BadRequestException('Minimum package cannot exceed maximum package');
    }
    this.validateDates(dto);
    const profile = await this.recruiterProfileModel.findOne({ recruiterId, status: 'APPROVED' }).lean().exec();
    if (!profile) throw new ForbiddenException('An approved recruiter profile is required to submit a drive request');
    const roles = dto.roles?.map((role) => ({ ...role, requiredSkills: this.cleanList(role.requiredSkills), eligibleDepartments: this.cleanList(role.eligibleDepartments), eligiblePrograms: this.cleanList(role.eligiblePrograms), selectionRounds: this.cleanList(role.selectionRounds) }));
    const primaryRole = roles?.[0];
    const doc = await this.requestModel.create({
      ...dto,
      companyId: profile.companyId,
      companyName: profile.companyName,
      companyLocation: profile.companyAddress,
      website: profile.companyWebsite,
      contactName: profile.fullName,
      contactEmail: profile.workEmail,
      contactPhone: profile.contactPhone,
      roles: roles ?? [],
      jobTitle: primaryRole?.jobTitle ?? dto.jobTitle,
      jobDescription: primaryRole?.jobDescription ?? dto.jobDescription,
      vacancies: primaryRole?.vacancies ?? dto.vacancies,
      requiredSkills: primaryRole?.requiredSkills ?? this.cleanList(dto.requiredSkills),
      eligibleDepartments: primaryRole?.eligibleDepartments ?? this.cleanList(dto.eligibleDepartments),
      eligiblePrograms: primaryRole?.eligiblePrograms ?? this.cleanList(dto.eligiblePrograms),
      minimumCGPA: primaryRole?.minimumCGPA ?? dto.minimumCGPA,
      maximumBacklogs: primaryRole?.maximumBacklogs ?? dto.maximumBacklogs,
      graduationYear: primaryRole?.graduationYear ?? dto.graduationYear,
      experienceRequirements: primaryRole?.experienceRequirements ?? dto.experienceRequirements,
      package: primaryRole?.package ?? dto.package,
      stipend: primaryRole?.stipend ?? dto.stipend,
      selectionRounds: primaryRole?.selectionRounds ?? this.cleanList(dto.selectionRounds),
      status: DriveRequestStatus.PENDING_REVIEW,
      requestCode: `DR-${new Date().getFullYear()}-${randomUUID().slice(0, 8).toUpperCase()}`,
      recruiterId,
      messages: [],
      internalComments: [],
      documents: [],
    });
    const reviewers = await this.userModel.find({ isActive: true, $or: [
      { role: UserRole.PLACEMENT_HEAD },
      { roles: UserRole.PLACEMENT_HEAD },
    ] }).distinct('_id').exec();
    await this.notifications.createForRecipients(reviewers.map(String), {
      type: NotificationType.DRIVE_REQUEST_SUBMITTED,
      title: 'Drive request needs review',
      message: `${profile.companyName} submitted ${roles?.length ?? 1} job role${(roles?.length ?? 1) === 1 ? '' : 's'} for review.`,
      actionUrl: `/placement-head/requests/${doc.id}`,
      entityType: 'drive_request',
      entityId: String(doc._id),
      idempotencyKeyPrefix: `drive-request-submitted:${doc.id}`,
    });
    await this.audit.logAction({ actorId: recruiterId, actorRole: UserRole.RECRUITER, action: 'DRIVE_REQUEST_SUBMITTED', resourceType: 'DriveRequest', resourceId: String(doc._id) });
    return this.toPublic(doc.toObject(), true);
  }

  async listForRecruiter(recruiterId: string) {
    const profile = await this.recruiterProfileModel.findOne({ recruiterId }).select('companyId').lean().exec();
    if (!profile) throw new ForbiddenException('Recruiter company profile not found');
    const rows = await this.requestModel.find({ companyId: profile.companyId }).sort({ createdAt: -1 }).lean().exec();
    return rows.map((row) => this.toPublic(row, true));
  }

  async listForHead(status?: DriveRequestStatus) {
    const filter = status ? { status } : {};
    const rows = await this.requestModel.find(filter).sort({ createdAt: -1 }).populate('recruiterId', 'fullName email companyName').lean().exec();
    return rows.map((row: any) => this.toPublic(row, false));
  }

  async listForPlacementOfficer() {
    const rows = await this.requestModel.find({ status: { $in: [DriveRequestStatus.REJECTED, DriveRequestStatus.UNDER_CLARIFICATION] } }).sort({ reviewedAt: -1, updatedAt: -1 }).populate('recruiterId', 'fullName email companyName').lean().exec();
    return rows.map((row: any) => this.toPublic(row, false));
  }

  async getForRecruiter(id: string, recruiterId: string) {
    const row = await this.find(id);
    await this.assertCompanyOwnership(row.companyId, recruiterId);
    return this.toPublic(row, true);
  }

  async getForHead(id: string) {
    return this.toPublic(await this.find(id), false);
  }

  async uploadDocument(id: string, recruiterId: string, file: any) {
    const request = await this.find(id);
    await this.assertCompanyOwnership(request.companyId, recruiterId);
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
    if (!isHead) await this.assertCompanyOwnership(request.companyId, actorId);
    const file = request.documents.find((item) => item.id === fileId);
    if (!file) throw new NotFoundException('Drive request document not found');
    return { file, buffer: await this.storage.getFileBuffer(file.key) };
  }

  async requestClarification(id: string, actorId: string, message: string) {
    const request = await this.find(id);
    if (request.status !== DriveRequestStatus.PENDING_REVIEW && request.status !== DriveRequestStatus.UNDER_CLARIFICATION) throw new BadRequestException('Clarification cannot be requested in the current status');
    request.status = DriveRequestStatus.UNDER_CLARIFICATION;
    request.reviewReason = message.trim();
    request.reviewedBy = actorId;
    request.reviewedAt = new Date();
    request.messages.push({ messageId: randomUUID(), authorId: actorId, authorRole: UserRole.PLACEMENT_HEAD, message: message.trim(), createdAt: new Date() } as any);
    await request.save();
    await this.notify(request.recruiterId, NotificationType.DRIVE_REQUEST_UPDATED, 'Clarification requested', `Please respond to the clarification for ${request.requestCode}.`, `/recruiter/drive-requests/${request.id}`, request.id, `clarification:${request.id}:${request.messages.length}`);
    await this.audit.logAction({ actorId, actorRole: UserRole.PLACEMENT_HEAD, action: 'DRIVE_REQUEST_CLARIFICATION_REQUESTED', resourceType: 'DriveRequest', resourceId: id, reason: message.trim() });
    return this.toPublic(request.toObject(), false);
  }

  async replyToClarification(id: string, recruiterId: string, message: string) {
    const request = await this.find(id);
    await this.assertCompanyOwnership(request.companyId, recruiterId);
    if (request.status !== DriveRequestStatus.UNDER_CLARIFICATION) throw new BadRequestException('This request is not waiting for clarification');
    request.messages.push({ messageId: randomUUID(), authorId: recruiterId, authorRole: UserRole.RECRUITER, message: message.trim(), createdAt: new Date() } as any);
    request.status = DriveRequestStatus.PENDING_REVIEW;
    request.reviewReason = undefined;
    await request.save();
    const reviewers = await this.userModel.find({ isActive: true, $or: [ { role: UserRole.PLACEMENT_HEAD }, { roles: UserRole.PLACEMENT_HEAD } ] }).distinct('_id').exec();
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

  async resubmit(id: string, recruiterId: string, dto: CreateDriveRequestDto) {
    const request = await this.find(id);
    await this.assertCompanyOwnership(request.companyId, recruiterId);
    if (request.status !== DriveRequestStatus.UNDER_CLARIFICATION) throw new BadRequestException('Only a request awaiting changes can be edited and resubmitted');
    if (dto.minimumPackage != null && dto.maximumPackage != null && dto.minimumPackage > dto.maximumPackage) throw new BadRequestException('Minimum package cannot exceed maximum package');
    this.validateDates(dto);
    const priorRevision = {
      revision: (request.revisionHistory?.length ?? 0) + 1,
      submittedAt: new Date(), submittedBy: recruiterId,
      data: {
        jobTitle: request.jobTitle, jobDescription: request.jobDescription, jobType: request.jobType,
        jobLocation: request.jobLocation, workMode: request.workMode, vacancies: request.vacancies,
        package: request.package, stipend: request.stipend, requiredSkills: request.requiredSkills,
        requiredQualifications: request.requiredQualifications, minimumCGPA: request.minimumCGPA,
        minimumPercentage: request.minimumPercentage, minimumTenthPercentage: request.minimumTenthPercentage, minimumTwelfthPercentage: request.minimumTwelfthPercentage, eligibleDepartments: request.eligibleDepartments,
        eligiblePrograms: request.eligiblePrograms, graduationYear: request.graduationYear,
        maximumBacklogs: request.maximumBacklogs, roles: request.roles,
      },
    };
    const roles = dto.roles?.map((role) => ({ ...role, requiredSkills: this.cleanList(role.requiredSkills), eligibleDepartments: this.cleanList(role.eligibleDepartments), eligiblePrograms: this.cleanList(role.eligiblePrograms), selectionRounds: this.cleanList(role.selectionRounds) }));
    const primary = roles?.[0];
    request.revisionHistory.push(priorRevision);
    request.roles = roles ?? [];
    request.jobTitle = primary?.jobTitle ?? dto.jobTitle;
    request.jobDescription = primary?.jobDescription ?? dto.jobDescription;
    request.jobType = dto.jobType;
    request.jobLocation = dto.jobLocation;
    request.workMode = dto.workMode;
    request.vacancies = primary?.vacancies ?? dto.vacancies;
    request.package = primary?.package ?? dto.package;
    request.minimumPackage = dto.minimumPackage;
    request.maximumPackage = dto.maximumPackage;
    request.stipend = primary?.stipend ?? dto.stipend;
    request.requiredSkills = primary?.requiredSkills ?? this.cleanList(dto.requiredSkills);
    request.requiredQualifications = dto.requiredQualifications;
    request.minimumCGPA = primary?.minimumCGPA ?? dto.minimumCGPA;
    request.minimumPercentage = dto.minimumPercentage;
    request.minimumTenthPercentage = dto.minimumTenthPercentage;
    request.minimumTwelfthPercentage = dto.minimumTwelfthPercentage;
    request.eligibleDepartments = primary?.eligibleDepartments ?? this.cleanList(dto.eligibleDepartments);
    request.eligiblePrograms = primary?.eligiblePrograms ?? this.cleanList(dto.eligiblePrograms);
    request.graduationYear = primary?.graduationYear ?? dto.graduationYear;
    request.maximumBacklogs = primary?.maximumBacklogs ?? dto.maximumBacklogs;
    request.experienceRequirements = primary?.experienceRequirements ?? dto.experienceRequirements;
    request.applicationOpening = dto.applicationOpening;
    request.applicationDeadline = dto.applicationDeadline;
    request.driveDate = dto.driveDate;
    request.prePlacementTalkDate = dto.prePlacementTalkDate;
    request.resultDate = dto.resultDate;
    request.selectionRounds = primary?.selectionRounds ?? this.cleanList(dto.selectionRounds);
    request.assessmentType = dto.assessmentType;
    request.interviewMode = dto.interviewMode;
    request.status = DriveRequestStatus.PENDING_REVIEW;
    request.reviewReason = undefined;
    request.reviewedBy = undefined;
    request.reviewedAt = undefined;
    request.approvedBy = undefined;
    request.approvedAt = undefined;
    await request.save();
    const reviewers = await this.userModel.find({ isActive: true, $or: [{ role: UserRole.PLACEMENT_HEAD }, { roles: UserRole.PLACEMENT_HEAD }] }).distinct('_id').exec();
    await this.notifications.createForRecipients(reviewers.map(String), {
      type: NotificationType.DRIVE_REQUEST_UPDATED, title: 'Revised drive request needs review',
      message: `${request.companyName} resubmitted ${request.requestCode} for review.`, actionUrl: `/placement-head/requests/${request.id}`,
      entityType: 'drive_request', entityId: String(request._id), idempotencyKeyPrefix: `drive-request-revision:${request.id}:${request.revisionHistory.length}`,
    });
    await this.audit.logAction({ actorId: recruiterId, actorRole: UserRole.RECRUITER, action: 'DRIVE_REQUEST_RESUBMITTED', resourceType: 'DriveRequest', resourceId: id, metadata: { revision: request.revisionHistory.length } });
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

  async requestCorrectionFromOfficer(id: string, actorId: string, message: string) {
    const request = await this.find(id);
    if (request.status !== DriveRequestStatus.APPROVED) throw new BadRequestException('Only an approved drive can be returned for correction.');
    const text = message.trim();
    if (!text) throw new BadRequestException('A correction request message is required.');
    request.status = DriveRequestStatus.UNDER_CLARIFICATION;
    request.reviewReason = text;
    request.reviewedBy = actorId;
    request.reviewedAt = new Date();
    request.messages.push({ messageId: randomUUID(), authorId: actorId, authorRole: UserRole.PLACEMENT_OFFICER, message: text, createdAt: new Date() } as any);
    await request.save();
    const driveIds = [...(request.placementDriveIds ?? []), ...(request.placementDriveId ? [request.placementDriveId] : [])];
    if (driveIds.length) await this.driveModel.updateMany({ _id: { $in: driveIds } }, { $set: { status: DriveStatus.DRAFT }, $unset: { publishedAt: 1, publishedBy: 1, scheduledPublishAt: 1 } }).exec();
    await this.notify(request.recruiterId, NotificationType.DRIVE_REQUEST_UPDATED, 'Drive correction requested', `Please update ${request.requestCode}: ${text}`, `/recruiter/drive-requests/${request.id}`, request.id, `officer-correction:${request.id}:${request.reviewedAt.getTime()}`);
    await this.audit.logAction({ actorId, actorRole: UserRole.PLACEMENT_OFFICER, action: 'DRIVE_CORRECTION_REQUESTED', resourceType: 'DriveRequest', resourceId: id, reason: text, metadata: { driveIds: driveIds.map(String) } });
    return this.toPublic(request.toObject(), false);
  }

  async reject(id: string, actorId: string, reason: string) {
    const request = await this.find(id);
    if (request.status !== DriveRequestStatus.PENDING_REVIEW && request.status !== DriveRequestStatus.UNDER_CLARIFICATION) throw new BadRequestException('Only requests under review can be rejected');
    request.status = DriveRequestStatus.REJECTED;
    request.reviewReason = reason.trim();
    request.reviewedBy = actorId;
    request.reviewedAt = new Date();
    await request.save();
    await this.notify(request.recruiterId, NotificationType.DRIVE_REQUEST_UPDATED, 'Drive request rejected', `The request ${request.requestCode} was rejected: ${reason.trim()}`, `/recruiter/drive-requests/${request.id}`, request.id, `rejected:${request.id}`);
    await this.audit.logAction({ actorId, actorRole: UserRole.PLACEMENT_HEAD, action: 'DRIVE_REQUEST_REJECTED', resourceType: 'DriveRequest', resourceId: id, reason: reason.trim() });
    return this.toPublic(request.toObject(), false);
  }

  async approve(id: string, actorId: string) {
    const request = await this.find(id);
    if (String(request.recruiterId) === actorId) throw new ForbiddenException('A recruiter cannot approve their own request');
    if (request.status !== DriveRequestStatus.PENDING_REVIEW) throw new BadRequestException('Only requests pending review can be approved');
    const claimId = randomUUID();
    const claimed = await this.requestModel.findOneAndUpdate(
      { _id: request._id, status: DriveRequestStatus.PENDING_REVIEW, $or: [{ approvalClaimExpiresAt: { $exists: false } }, { approvalClaimExpiresAt: { $lt: new Date() } }] },
      { $set: { approvalClaimId: claimId, approvalClaimExpiresAt: new Date(Date.now() + 5 * 60_000) } },
      { new: true },
    ).exec();
    if (!claimed) throw new ConflictException('Another reviewer is currently processing this request. Refresh and try again.');
    const existingDriveIds = [...(request.placementDriveIds ?? []), ...(request.placementDriveId ? [request.placementDriveId] : [])].map(String);
    const roles = request.roles?.length ? request.roles : [{
      jobTitle: request.jobTitle, jobDescription: request.jobDescription, vacancies: request.vacancies,
      requiredSkills: request.requiredSkills, minimumCGPA: request.minimumCGPA, maximumBacklogs: request.maximumBacklogs,
      eligibleDepartments: request.eligibleDepartments, graduationYear: request.graduationYear,
      eligiblePrograms: request.eligiblePrograms,
      experienceRequirements: request.experienceRequirements, package: request.package, stipend: request.stipend,
      selectionRounds: request.selectionRounds,
    }];
    const company = this.companyModel ? await this.companyModel.findById(request.companyId).select('logoUrl status').lean().exec() : null;
    const skillLookup = await this.skillLookup();
    const drives = [];
    for (const [index, role] of roles.entries()) {
      const payload: any = {
        companyId: String(request.companyId), companyName: request.companyName, companyLogo: (company as any)?.logoUrl, roleTitle: role.jobTitle, description: role.jobDescription,
        location: request.jobLocation || request.companyLocation, workMode: request.workMode,
        package: role.package || role.stipend || request.package || request.stipend || (request.minimumPackage != null ? `${request.minimumPackage} - ${request.maximumPackage ?? request.minimumPackage} LPA` : undefined),
        vacancies: role.vacancies, minimumPackage: request.minimumPackage, maximumPackage: request.maximumPackage, stipend: role.stipend || request.stipend,
        employmentType: request.jobType, requiredQualifications: request.requiredQualifications,
        experienceRequirements: role.experienceRequirements, applicationStart: request.applicationOpening,
        applicationDeadline: request.applicationDeadline, driveDate: request.driveDate, prePlacementTalkDate: request.prePlacementTalkDate,
        resultDate: request.resultDate, selectionRounds: role.selectionRounds?.length ? role.selectionRounds : request.selectionRounds,
        assessmentType: request.assessmentType, interviewMode: request.interviewMode,
        requirements: {
          minimumCGPA: role.minimumCGPA ?? request.minimumCGPA, minimumPercentage: request.minimumPercentage,
          minimumTenthPercentage: request.minimumTenthPercentage, minimumTwelfthPercentage: request.minimumTwelfthPercentage,
          maximumBacklogs: role.maximumBacklogs ?? request.maximumBacklogs, graduationYear: role.graduationYear ?? request.graduationYear,
          allowedDepartments: role.eligibleDepartments?.length ? role.eligibleDepartments : request.eligibleDepartments,
          allowedPrograms: role.eligiblePrograms?.length ? role.eligiblePrograms : request.eligiblePrograms,
          skills: (role.requiredSkills?.length ? role.requiredSkills : request.requiredSkills).map((name, index) => {
            const known = skillLookup.get(normalizeSkillKey(name));
            return { skillId: known?.id ?? `request-skill-${index}`, skillName: known?.name ?? name, minimumLevel: 1, isOptional: false };
          }),
        },
      };
      const existingId = existingDriveIds[index];
      let drive: any;
      if (existingId) {
        const existing = await this.driveModel.findById(existingId).exec();
        if (!existing) throw new BadRequestException('A previously approved drive record is missing.');
        Object.assign(existing, payload, { status: DriveStatus.DRAFT, publishedBy: undefined, publishedAt: undefined, scheduledPublishAt: undefined });
        drive = await existing.save();
      } else {
        drive = await this.drives.create(payload, actorId);
      }
      drives.push(drive);
    }
    request.status = DriveRequestStatus.APPROVED;
    request.reviewedBy = actorId;
    request.reviewedAt = new Date();
    request.approvedBy = actorId;
    request.approvedAt = new Date();
    const retainedDriveIds = drives.map((drive: any) => String(drive._id));
    const removedDriveIds = existingDriveIds.filter((driveId) => !retainedDriveIds.includes(driveId));
    if (removedDriveIds.length) await this.driveModel.updateMany({ _id: { $in: removedDriveIds } }, { $set: { status: DriveStatus.CANCELLED } }).exec();
    request.placementDriveId = String(drives[0]._id);
    request.placementDriveIds = drives.map((drive) => String(drive._id)) as any;
    await request.save();
    await this.requestModel.updateOne({ _id: request._id, approvalClaimId: claimId }, { $unset: { approvalClaimId: 1, approvalClaimExpiresAt: 1 } }).exec();
    await this.driveModel.updateMany({ _id: { $in: drives.map((drive) => drive._id) } }, { $set: { driveRequestId: String(request._id), companyId: request.companyId, companyIndustry: request.industry, companyDescription: request.companyProfile, approvedBy: actorId, approvedAt: request.approvedAt } }).exec();
    await this.notify(request.recruiterId, NotificationType.DRIVE_REQUEST_UPDATED, 'Drive request approved', `The request ${request.requestCode} was approved. The drive is ready for institutional scheduling.`, `/recruiter/drive-requests/${request.id}`, request.id, `approved:${request.id}`);
    const placementOfficers = await this.userModel.find({ isActive: true, $or: [
      { role: UserRole.PLACEMENT_OFFICER },
      { roles: UserRole.PLACEMENT_OFFICER },
    ] }).distinct('_id').exec();
    await this.notifications.createForRecipients(placementOfficers.map(String), {
      type: NotificationType.DRIVE_REQUEST_UPDATED,
      title: 'Approved placement drive ready to publish',
      message: `${request.companyName} — ${request.jobTitle}${roles.length > 1 ? ` and ${roles.length - 1} more role${roles.length > 2 ? 's' : ''}` : ''} was approved by the Placement Head. Configure and publish the drive when ready.`,
      actionUrl: '/placement/drives', entityType: 'drive_request', entityId: String(request._id),
      idempotencyKeyPrefix: `drive-approved-for-placement:${request.id}`,
    });
    await this.audit.logAction({ actorId, actorRole: UserRole.PLACEMENT_HEAD, action: 'DRIVE_REQUEST_APPROVED', resourceType: 'DriveRequest', resourceId: id, metadata: { driveIds: drives.map((drive) => String(drive._id)) } });
    return { request: this.toPublic(request.toObject(), false), drives: await Promise.all(drives.map((drive) => this.drives.findOne(String(drive._id)))) };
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

  private async assertCompanyOwnership(companyId: any, recruiterId: string) {
    const profile = await this.recruiterProfileModel.findOne({ recruiterId, status: 'APPROVED' }).select('companyId').lean().exec();
    if (!profile || String(profile.companyId) !== String(companyId)) throw new ForbiddenException('This resource does not belong to your company');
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
      placementDriveIds: (source.placementDriveIds || []).map((driveId: any) => String(driveId)),
    };
    delete data._id;
    delete data.__v;
    if (recruiterView) { delete data.recruiterName; delete data.recruiterEmail; delete data.internalComments; }
    return data;
  }
}
