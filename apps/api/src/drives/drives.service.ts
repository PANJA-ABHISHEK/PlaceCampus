import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
  Optional,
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

@Injectable()
export class DrivesService {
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
  ) {}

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

  async findAllForStudent(userId?: string): Promise<PlacementDriveDocument[]> {
    if (!userId || !this.studentProfileModel) return this.placementDriveModel.find({ status: DriveStatus.PUBLISHED }).sort({ createdAt: -1 }).exec();
    const profile = await this.studentProfileModel.findOne({ userId }).lean().exec();
    if (!profile) return [];
    const skillProfile = this.studentSkillsModel ? await this.studentSkillsModel.findOne({ studentId: { $in: [userId, String(profile._id)] } }).lean().exec() : null;
    const drives = await this.placementDriveModel
      .find({ status: DriveStatus.PUBLISHED })
      .sort({ createdAt: -1 })
      .exec();
    return drives.filter((drive) => this.meetsAcademicCriteria(profile as any, drive.requirements as any, skillProfile as any));
  }

  async findAllForPlacementOfficer(): Promise<PlacementDriveDocument[]> {
    return this.placementDriveModel.find().sort({ createdAt: -1 }).exec();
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
    if (drive.status !== DriveStatus.PUBLISHED) {
      throw new ForbiddenException('This drive is not currently published');
    }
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

    if (drive.status !== DriveStatus.DRAFT) {
      throw new ForbiddenException('Only draft drives can be fully edited');
    }

    if (drive.driveRequestId) {
      const request = await this.driveRequestModel.findById(drive.driveRequestId).select('status').lean().exec();
      if (!request || request.status !== DriveRequestStatus.APPROVED) throw new ForbiddenException('Only drives from an approved Placement Head request can be configured');
      const allowed = new Set(['applicationStart', 'applicationDeadline', 'driveDate', 'prePlacementTalkDate', 'resultDate', 'interviewMode', 'publicationInstructions']);
      const changedFields = Object.keys(updateDto).filter((key) => (updateDto as any)[key] !== undefined);
      const changedCriteria = changedFields.filter((key) => !allowed.has(key) && JSON.stringify((updateDto as any)[key]) !== JSON.stringify((drive as any)[key]));
      if (changedCriteria.length) throw new ForbiddenException('Recruiter supplied job and eligibility criteria are locked after approval');
      for (const field of ['applicationStart', 'applicationDeadline', 'driveDate', 'prePlacementTalkDate', 'resultDate'] as const) {
        const value = updateDto[field];
        if (value && Number.isNaN(Date.parse(value))) throw new BadRequestException(`${field} must be a valid date`);
      }
      if (updateDto.applicationStart && updateDto.applicationDeadline && Date.parse(updateDto.applicationStart) > Date.parse(updateDto.applicationDeadline)) {
        throw new BadRequestException('Application opening must be before the deadline');
      }
    }

    const update = drive.driveRequestId
      ? Object.fromEntries(Object.entries(updateDto).filter(([key, value]) => value !== undefined && ['applicationStart', 'applicationDeadline', 'driveDate', 'prePlacementTalkDate', 'resultDate', 'interviewMode', 'publicationInstructions'].includes(key)))
      : updateDto;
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

    if (!drive.driveRequestId && !drive.isDemoData) throw new ForbiddenException('Only a Placement Head approved recruiter request can be published');
    if (drive.driveRequestId) {
      const request = await this.driveRequestModel.findById(drive.driveRequestId).select('status placementDriveId placementDriveIds').lean().exec();
      const linkedDriveIds = (request?.placementDriveIds ?? []).map((id: any) => String(id));
      if (!request || request.status !== DriveRequestStatus.APPROVED || (!linkedDriveIds.includes(String(drive._id)) && String(request.placementDriveId) !== String(drive._id))) {
        throw new ForbiddenException('A recruiter drive must have an approved, linked request before publication');
      }
    }

    if (drive.status !== DriveStatus.DRAFT) {
      throw new BadRequestException(
        'Drive must be in DRAFT status to be published',
      );
    }

    // Validate critical fields
    if (!drive.companyName || !drive.roleTitle || !drive.description) {
      throw new BadRequestException(
        'Company Name, Role Title, and Description are required to publish',
      );
    }

    drive.status = DriveStatus.PUBLISHED;
    drive.publishedBy = actorId;
    drive.publishedAt = new Date();
    const saved = await drive.save();
    await this.audit?.logAction({ actorId, actorRole: UserRole.PLACEMENT_OFFICER, action: 'DRIVE_PUBLISHED', resourceType: 'PlacementDrive', resourceId: id, driveId: id, metadata: { companyId: String(drive.companyId ?? ''), publishedAt: drive.publishedAt } });
    // Announces the drive to students (each one's notification preferences apply).
    this.eventEmitter?.emit('drive.published', { drive: saved });
    return saved;
  }

  private meetsAcademicCriteria(profile: any, requirements: any = {}, skillProfile?: any) {
    if (requirements.minimumCGPA != null && (profile.cgpa == null || profile.cgpa < requirements.minimumCGPA)) return false;
    if (requirements.maximumBacklogs != null && (profile.backlogs == null || profile.backlogs > requirements.maximumBacklogs)) return false;
    if (requirements.graduationYear != null && profile.graduationYear !== requirements.graduationYear) return false;
    if (requirements.allowedDepartments?.length && (!profile.department || !requirements.allowedDepartments.includes(profile.department))) return false;
    if (requirements.allowedPrograms?.length && (!profile.program || !requirements.allowedPrograms.includes(profile.program))) return false;
    if (requirements.minimumPercentage != null && (!profile.academicPercentageVerifiedAt || profile.academicPercentage == null || profile.academicPercentage < requirements.minimumPercentage)) return false;
    for (const required of requirements.skills ?? []) {
      if (required.isOptional) continue;
      const normalize = (value?: string) => (value ?? '').trim().toLocaleLowerCase().replace(/[^a-z0-9]/g, '');
      const match = skillProfile?.skills?.find((skill: any) => (String(skill.skillId) === String(required.skillId) || (!!required.skillName && normalize(skill.canonicalName) === normalize(required.skillName))) && skill.verificationStatus === 'VERIFIED' && skill.level >= required.minimumLevel);
      if (!match) return false;
    }
    return true;
  }

  async close(id: string, actorId?: string): Promise<PlacementDriveDocument> {
    const drive = await this.findOne(id);

    if (drive.status !== DriveStatus.PUBLISHED) {
      throw new BadRequestException('Only published drives can be closed');
    }

    drive.status = DriveStatus.CLOSED;
    const saved = await drive.save();
    if (actorId) await this.audit?.logAction({ actorId, actorRole: UserRole.PLACEMENT_OFFICER, action: 'DRIVE_CLOSED', resourceType: 'PlacementDrive', resourceId: id, driveId: id });
    return saved;
  }
}
