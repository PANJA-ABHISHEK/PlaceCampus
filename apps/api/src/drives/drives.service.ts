import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
  Optional,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import {
  PlacementDrive,
  PlacementDriveDocument,
} from './schemas/placement-drive.schema.js';
import {
  CreatePlacementDriveDto,
  UpdatePlacementDriveDto,
} from './dto/placement-drive.dto.js';
import { DriveStatus, DriveRequestStatus, UserRole } from '@placecampus/shared-types';
import { DriveRequest, DriveRequestDocument } from '../drive-requests/schemas/drive-request.schema.js';
import { StudentProfile, StudentProfileDocument } from '../students/schemas/student-profile.schema.js';
import { StudentSkillProfile, StudentSkillProfileDocument } from '../skills/schemas/student-skill-profile.schema.js';
import { AuditService } from '../audit/audit.service.js';
import { normalizeSkillKey } from '../skills/skill-normalization.js';
import { PlacementCompany, PlacementCompanyDocument } from '../placement-operations/schemas/company.schema.js';

const DAY_MS = 24 * 60 * 60 * 1000;

@Injectable()
export class DrivesService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(DrivesService.name);
  private lifecycleTimer?: ReturnType<typeof setInterval>;
  constructor(
    @InjectModel(PlacementDrive.name)
    private readonly placementDriveModel: Model<PlacementDriveDocument>,
    @InjectModel(DriveRequest.name)
    private readonly driveRequestModel: Model<DriveRequestDocument>,
    @Optional() private readonly eventEmitter?: EventEmitter2,
    @Optional() @InjectModel(StudentProfile.name)
    private readonly studentProfileModel?: Model<StudentProfileDocument>,
    @Optional() @InjectModel(StudentSkillProfile.name)
    private readonly studentSkillsModel?: Model<StudentSkillProfileDocument>,
    @Optional() private readonly audit?: AuditService,
    @Optional() @InjectModel(PlacementCompany.name) private readonly companyModel?: Model<PlacementCompanyDocument>,
  ) {}

  onModuleInit() {
    void this.processDriveLifecycle();
    this.lifecycleTimer = setInterval(() => void this.processDriveLifecycle(), 30_000);
    this.lifecycleTimer.unref?.();
  }

  onModuleDestroy() {
    if (this.lifecycleTimer) clearInterval(this.lifecycleTimer);
  }

  async processDriveLifecycle(now = new Date()) {
    try {
      const due = await this.placementDriveModel.find({ status: DriveStatus.SCHEDULED, scheduledPublishAt: { $lte: now } }).select('_id').lean().exec();
      for (const row of due as any[]) {
        try { await this.publish(String(row._id), 'system'); }
        catch (error) {
          await this.placementDriveModel.updateOne({ _id: row._id, status: DriveStatus.SCHEDULED }, { $set: { status: DriveStatus.DRAFT }, $unset: { scheduledPublishAt: 1 } }).exec();
          this.logger.error(`Scheduled drive ${String(row._id)} was returned to awaiting publication: ${error instanceof Error ? error.message : String(error)}`);
        }
      }
      const published = await this.placementDriveModel.find({ status: DriveStatus.PUBLISHED, applicationDeadline: { $exists: true, $ne: '' } }).select('_id applicationDeadline').lean().exec();
      for (const row of published as any[]) {
        const deadline = new Date(row.applicationDeadline).getTime();
        const closesAt = Number.isNaN(deadline) ? null : deadline % DAY_MS === 0 ? deadline + DAY_MS - 1 : deadline;
        if (closesAt !== null && closesAt < now.getTime()) {
          await this.placementDriveModel.updateOne({ _id: row._id, status: DriveStatus.PUBLISHED }, { $set: { status: DriveStatus.CLOSED } }).exec();
        }
      }
    } catch (error) {
      this.logger.error(`Drive lifecycle processing failed: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  async create(
    createDto: CreatePlacementDriveDto,
    userId: string,
  ): Promise<PlacementDriveDocument> {
    const drive = new this.placementDriveModel({
      ...createDto,
      createdBy: userId,
      status: DriveStatus.DRAFT,
      requirements: createDto.requirements || { skills: [] },
    });
    return drive.save();
  }

  /** Every published, Placement Head approved drive of an active company, before any per-student eligibility filter. */
  async findPublishedApproved(): Promise<PlacementDriveDocument[]> {
    const approvedDriveIds = await this.findApprovedDriveIds();
    if (!approvedDriveIds.length) return [];
    const drives = await this.placementDriveModel
      .find({ _id: { $in: approvedDriveIds }, status: DriveStatus.PUBLISHED })
      .sort({ createdAt: -1 })
      .exec();
    const activeCompanyIds = this.companyModel
      ? new Set((await this.companyModel.find({ _id: { $in: drives.map((drive) => drive.companyId).filter(Boolean) }, status: 'ACTIVE' }).select('_id').lean().exec()).map((row: any) => String(row._id)))
      : null;
    return drives.filter((drive) => !activeCompanyIds || activeCompanyIds.has(String(drive.companyId)));
  }

  async findAllForStudent(userId?: string): Promise<PlacementDriveDocument[]> {
    if (!userId || !this.studentProfileModel) return [];
    const profile = await this.studentProfileModel.findOne({ userId }).lean().exec();
    if (!profile) return [];
    const skillProfile = this.studentSkillsModel ? await this.studentSkillsModel.findOne({ studentId: { $in: [userId, String(profile._id)] } }).lean().exec() : null;
    const drives = await this.findPublishedApproved();
    return drives.filter((drive) => this.meetsAcademicCriteria(profile as any, drive.requirements as any, skillProfile as any));
  }

  async findAllForPlacementOfficer(): Promise<PlacementDriveDocument[]> {
    const approvedRequests = await this.findApprovedRequests();
    if (!approvedRequests.length) return [];
    const requestIds = approvedRequests.map((request) => String(request._id));
    const linkedDriveIds = approvedRequests.flatMap((request) => [
      ...(request.placementDriveIds ?? []),
      ...(request.placementDriveId ? [request.placementDriveId] : []),
    ]).map((id) => String(id));
    const approvedDriveFilter: any[] = [{ driveRequestId: { $in: requestIds } }];
    if (linkedDriveIds.length) approvedDriveFilter.push({ _id: { $in: linkedDriveIds } });
    return this.placementDriveModel.find({ $or: approvedDriveFilter }).populate('approvedBy', 'fullName').sort({ createdAt: -1 }).exec();
  }

  private async findApprovedRequests(): Promise<any[]> {
    return this.driveRequestModel.find({ status: DriveRequestStatus.APPROVED })
      .select('_id placementDriveId placementDriveIds').lean().exec();
  }

  private async findApprovedDriveIds(): Promise<string[]> {
    const requests = await this.findApprovedRequests();
    if (!requests.length) return [];
    const requestIds = requests.map((request) => String(request._id));
    const explicitDriveIds = requests.flatMap((request) => [
      ...(request.placementDriveIds ?? []),
      ...(request.placementDriveId ? [request.placementDriveId] : []),
    ]).map((id) => String(id));
    const forwardLinkedDrives = await this.placementDriveModel.find({ driveRequestId: { $in: requestIds } }).select('_id').lean().exec();
    return [...new Set([...explicitDriveIds, ...forwardLinkedDrives.map((drive: any) => String(drive._id))])];
  }

  async findAllForPlacement(): Promise<PlacementDriveDocument[]> {
    return this.placementDriveModel.find().sort({ createdAt: -1 }).exec();
  }

  async findOneForPlacementOfficer(id: string): Promise<PlacementDriveDocument> {
    const drive = await this.findOne(id);
    await this.assertPlacementHeadApproved(drive);
    return drive;
  }

  private async assertPlacementHeadApproved(drive: PlacementDriveDocument) {
    if (!drive.driveRequestId) {
      throw new ForbiddenException('This drive is not linked to a Placement Head approved recruiter request.');
    }
    const request: any = await this.driveRequestModel.findById(drive.driveRequestId).select('status placementDriveId placementDriveIds approvedAt approvedBy documents requiredDocuments').lean().exec();
    const linkedIds = (request?.placementDriveIds ?? []).map((linkedId: any) => String(linkedId));
    const linkedFromDrive = String(drive.driveRequestId) === String(request?._id);
    if (!request || request.status !== DriveRequestStatus.APPROVED || (!linkedFromDrive && !linkedIds.includes(String(drive._id)) && String(request.placementDriveId) !== String(drive._id))) {
      throw new ForbiddenException('This drive is not linked to a Placement Head approved recruiter request.');
    }
    return request;
  }

  async findOne(id: string): Promise<PlacementDriveDocument> {
    const drive = await this.placementDriveModel.findById(id).exec();
    if (!drive) {
      throw new NotFoundException('Placement drive not found');
    }
    return drive;
  }

  async findOnePublished(id: string, userId?: string): Promise<PlacementDriveDocument> {
    const drive = await this.findOne(id);
    await this.assertPlacementHeadApproved(drive);
    if (drive.status !== DriveStatus.PUBLISHED) {
      throw new ForbiddenException('This drive is not currently published');
    }
    await this.assertCompanyActive(drive);
    if (userId) {
      const profile = this.studentProfileModel ? await this.studentProfileModel.findOne({ userId }).lean().exec() : null;
      const skillProfile = profile && this.studentSkillsModel ? await this.studentSkillsModel.findOne({ studentId: { $in: [userId, String(profile._id)] } }).lean().exec() : null;
      if (!profile || !this.meetsAcademicCriteria(profile as any, drive.requirements as any, skillProfile as any)) {
        throw new ForbiddenException('You do not meet the academic eligibility requirements for this drive');
      }
    }
    return drive;
  }

  async update(
    id: string,
    updateDto: UpdatePlacementDriveDto,
    actorId?: string,
  ): Promise<PlacementDriveDocument> {
    const drive = await this.findOne(id);

    await this.assertPlacementHeadApproved(drive);

    if (drive.status !== DriveStatus.DRAFT) {
      throw new ForbiddenException('Only approved drives awaiting publication can have operational details updated.');
    }

    const allowed = new Set(['applicationStart', 'applicationDeadline', 'driveDate', 'prePlacementTalkDate', 'resultDate', 'interviewMode', 'publicationInstructions']);
    const submittedFields = Object.keys(updateDto).filter((key) => (updateDto as any)[key] !== undefined);
    const blockedFields = submittedFields.filter((key) => !allowed.has(key));
    if (blockedFields.length) throw new ForbiddenException('Recruiter-submitted company, role, package, and eligibility details cannot be changed by a Placement Officer.');
    for (const field of ['applicationStart', 'applicationDeadline', 'driveDate', 'prePlacementTalkDate', 'resultDate'] as const) {
      const value = updateDto[field];
      if (value && Number.isNaN(Date.parse(value))) throw new BadRequestException(`${field} must be a valid date`);
    }
    const nextStart = updateDto.applicationStart ?? drive.applicationStart;
    const nextDeadline = updateDto.applicationDeadline ?? drive.applicationDeadline;
    if (nextStart && nextDeadline && Date.parse(nextStart) > Date.parse(nextDeadline)) {
      throw new BadRequestException('Application opening must be before the deadline');
    }
    const update = Object.fromEntries(Object.entries(updateDto).filter(([key, value]) => value !== undefined && allowed.has(key)));
    const updated = await this.placementDriveModel
      .findByIdAndUpdate(id, update, { new: true })
      .exec();

    if (!updated) {
      throw new NotFoundException('Placement drive not found');
    }
    if (actorId) await this.audit?.logAction({ actorId, actorRole: UserRole.PLACEMENT_OFFICER, action: 'DRIVE_PUBLICATION_DETAILS_UPDATED', resourceType: 'PlacementDrive', resourceId: id, driveId: id, metadata: { fields: Object.keys(update) } });
    return updated;
  }

  async publish(id: string, actorId = 'system'): Promise<PlacementDriveDocument> {
    const drive = await this.findOne(id);
    const request = await this.assertPlacementHeadApproved(drive);

    if (drive.status !== DriveStatus.DRAFT && drive.status !== DriveStatus.SCHEDULED) {
      throw new BadRequestException(
        'Drive must be approved and awaiting or scheduled for publication',
      );
    }
    if (drive.status === DriveStatus.SCHEDULED && drive.scheduledPublishAt && drive.scheduledPublishAt > new Date()) throw new BadRequestException('This drive is scheduled for a future publication time.');
    await this.validateForPublication(drive, request);
    const publishedAt = new Date();
    const saved = await this.placementDriveModel.findOneAndUpdate(
      { _id: id, status: drive.status },
      { $set: { status: DriveStatus.PUBLISHED, publishedBy: actorId, publishedAt }, $unset: { scheduledPublishAt: 1 } },
      { new: true, runValidators: true },
    ).exec();
    if (!saved) throw new BadRequestException('This drive has already changed state. Refresh and try again.');
    try {
      await this.assertPlacementHeadApproved(saved);
      await this.assertCompanyActive(saved);
    } catch (error) {
      await this.placementDriveModel.updateOne({ _id: id, status: DriveStatus.PUBLISHED, publishedAt }, { $set: { status: DriveStatus.DRAFT }, $unset: { publishedBy: 1, publishedAt: 1 } }).exec();
      throw error;
    }
    await this.audit?.logAction({ actorId, actorRole: UserRole.PLACEMENT_OFFICER, action: 'DRIVE_PUBLISHED', resourceType: 'PlacementDrive', resourceId: id, driveId: id, metadata: { companyId: String(drive.companyId ?? ''), publishedAt: drive.publishedAt } });
    // Announces the drive to students (each one's notification preferences apply).
    this.eventEmitter?.emit('drive.published', { drive: saved });
    return saved;
  }

  async schedule(id: string, scheduledPublishAt: string | Date, actorId: string) {
    const at = new Date(scheduledPublishAt);
    if (Number.isNaN(at.getTime()) || at <= new Date()) throw new BadRequestException('Choose a valid publication time in the future.');
    const drive = await this.findOne(id);
    const request = await this.assertPlacementHeadApproved(drive);
    if (drive.status !== DriveStatus.DRAFT) throw new BadRequestException('Only an approved draft can be scheduled.');
    const deadlineTimestamp = drive.applicationDeadline ? Date.parse(drive.applicationDeadline) : NaN;
    const deadlineClosesAt = Number.isFinite(deadlineTimestamp) && deadlineTimestamp % DAY_MS === 0 ? deadlineTimestamp + DAY_MS - 1 : deadlineTimestamp;
    if (!Number.isFinite(deadlineClosesAt) || at.getTime() > deadlineClosesAt) throw new BadRequestException('Publication must be scheduled before the application deadline.');
    await this.validateForPublication(drive, request);
    const saved = await this.placementDriveModel.findOneAndUpdate(
      { _id: id, status: DriveStatus.DRAFT },
      { $set: { status: DriveStatus.SCHEDULED, scheduledPublishAt: at } },
      { new: true, runValidators: true },
    ).exec();
    if (!saved) throw new BadRequestException('This drive has already changed state. Refresh and try again.');
    await this.audit?.logAction({ actorId, actorRole: UserRole.PLACEMENT_OFFICER, action: 'DRIVE_PUBLICATION_SCHEDULED', resourceType: 'PlacementDrive', resourceId: id, driveId: id, metadata: { scheduledPublishAt: at } });
    return saved;
  }

  async publicationChecklist(id: string) {
    const drive = await this.findOneForPlacementOfficer(id);
    const request = await this.assertPlacementHeadApproved(drive);
    const company = this.companyModel && drive.companyId ? await this.companyModel.findById(drive.companyId).select('status').lean().exec() : null;
    const rawDeadline = drive.applicationDeadline ? Date.parse(drive.applicationDeadline) : NaN;
    const deadline = Number.isFinite(rawDeadline) && rawDeadline % DAY_MS === 0 ? rawDeadline + DAY_MS - 1 : rawDeadline;
    const criteria: any = drive.requirements ?? {};
    const hasCriteria = criteria.minimumCGPA != null || criteria.minimumPercentage != null || criteria.minimumTenthPercentage != null || criteria.minimumTwelfthPercentage != null || criteria.maximumBacklogs != null || criteria.graduationYear != null || criteria.allowedDepartments?.length || criteria.allowedPrograms?.length || criteria.skills?.length;
    return [
      { key: 'approval', label: 'Placement Head approval', complete: request.status === DriveRequestStatus.APPROVED && Boolean(request.approvedAt) },
      { key: 'company', label: 'Company is active', complete: Boolean(company && company.status === 'ACTIVE') },
      { key: 'role', label: 'Job role and description are available', complete: Boolean(drive.roleTitle?.trim() && drive.description?.trim()) },
      { key: 'compensation', label: 'Package or stipend is configured', complete: Boolean(drive.package?.trim() || drive.stipend?.trim() || drive.minimumPackage != null) },
      { key: 'eligibility', label: 'Eligibility criteria are configured', complete: Boolean(hasCriteria) },
      { key: 'deadline', label: 'Application deadline is in the future', complete: Number.isFinite(deadline) && deadline > Date.now() },
      { key: 'selection', label: 'Selection process is available', complete: Boolean(drive.selectionRounds?.some((round) => round.trim())) },
      { key: 'documents', label: 'Required information and documents are complete', complete: Boolean(drive.companyName?.trim() && drive.location?.trim() && (request.documents?.length || !(request as any).requiredDocuments?.length)) },
    ];
  }

  private async validateForPublication(drive: PlacementDriveDocument, request: any) {
    const checklist = await this.publicationChecklist(drive.id);
    const incomplete = checklist.filter((item) => !item.complete);
    if (incomplete.length) throw new BadRequestException(`Drive is not ready to publish: ${incomplete.map((item) => item.label).join('; ')}.`);
    if (request.status !== DriveRequestStatus.APPROVED) throw new ForbiddenException('Placement Head approval is required before publication.');
  }

  private async assertCompanyActive(drive: PlacementDriveDocument) {
    if (!this.companyModel || !drive.companyId) throw new ForbiddenException('This drive has no active company profile.');
    const company = await this.companyModel.findOne({ _id: drive.companyId, status: 'ACTIVE' }).select('_id').lean().exec();
    if (!company) throw new ForbiddenException('This drive belongs to an inactive company.');
  }

  private meetsAcademicCriteria(profile: any, requirements: any = {}, skillProfile?: any) {
    if (requirements.minimumCGPA != null && (profile.cgpa == null || profile.cgpa < requirements.minimumCGPA)) return false;
    if (requirements.maximumBacklogs != null && (profile.backlogs == null || profile.backlogs > requirements.maximumBacklogs)) return false;
    if (requirements.graduationYear != null && profile.graduationYear !== requirements.graduationYear) return false;
    if (requirements.allowedDepartments?.length && (!profile.department || !requirements.allowedDepartments.includes(profile.department))) return false;
    if (requirements.allowedPrograms?.length && (!profile.program || !requirements.allowedPrograms.includes(profile.program))) return false;
    const academicRecords = profile.academicRecords;
    const officialRecords = academicRecords?.source === 'UNIVERSITY_CSV' || academicRecords?.source === 'ERP';
    if (requirements.minimumPercentage != null && (!officialRecords || academicRecords.aggregatePercentage == null || academicRecords.aggregatePercentage < requirements.minimumPercentage)) return false;
    if (requirements.minimumTenthPercentage != null && (!officialRecords || academicRecords.tenthPercentage == null || academicRecords.tenthPercentage < requirements.minimumTenthPercentage)) return false;
    if (requirements.minimumTwelfthPercentage != null && (!officialRecords || academicRecords.twelfthPercentage == null || academicRecords.twelfthPercentage < requirements.minimumTwelfthPercentage)) return false;
    for (const required of requirements.skills ?? []) {
      if (required.isOptional) continue;
      const match = skillProfile?.skills?.find((skill: any) => (String(skill.skillId) === String(required.skillId) || (!!required.skillName && normalizeSkillKey(skill.canonicalName) === normalizeSkillKey(required.skillName))) && skill.verificationStatus === 'VERIFIED' && skill.level >= required.minimumLevel);
      if (!match) return false;
    }
    return true;
  }

  async close(id: string, actorId?: string): Promise<PlacementDriveDocument> {
    const drive = await this.findOne(id);
    await this.assertPlacementHeadApproved(drive);

    if (drive.status !== DriveStatus.PUBLISHED) {
      throw new BadRequestException('Only published drives can be closed');
    }

    drive.status = DriveStatus.CLOSED;
    const saved = await drive.save();
    if (actorId) await this.audit?.logAction({ actorId, actorRole: UserRole.PLACEMENT_OFFICER, action: 'DRIVE_CLOSED', resourceType: 'PlacementDrive', resourceId: id, driveId: id });
    return saved;
  }
}
