import {
  Injectable,
  ConflictException,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  Optional,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import {
  PlacementApplication,
  ApplicationDocument,
} from './schemas/application.schema.js';
import { DrivesService } from '../drives/drives.service.js';
import { EligibilityService } from '../eligibility/eligibility.service.js';
import { MatchingService } from '../matching/matching.service.js';
import { ReadinessService } from '../readiness/readiness.service.js';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { AuditService } from '../audit/audit.service.js';
import {
  ApplicationStatus,
  ReviewApplicationDto,
  DriveStatus,
  UserRole,
} from '@placecampus/shared-types';

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * When applications open and close (epoch ms, or null if unbounded).
 * Drive dates are picked as calendar dates and stored as UTC midnight, so a
 * date-only deadline stays open through the end of that day.
 */
export function getApplicationWindow(drive: {
  applicationStart?: string | Date | null;
  applicationDeadline?: string | Date | null;
}) {
  const toMs = (value?: string | Date | null) => {
    if (!value) return null;
    const ms = new Date(value).getTime();
    return Number.isNaN(ms) ? null : ms;
  };
  const opensAt = toMs(drive.applicationStart);
  const deadline = toMs(drive.applicationDeadline);
  const closesAt =
    deadline === null
      ? null
      : deadline % DAY_MS === 0
        ? deadline + DAY_MS - 1
        : deadline;
  return { opensAt, closesAt };
}

@Injectable()
export class ApplicationsService {
  constructor(
    @InjectModel(PlacementApplication.name)
    private applicationModel: Model<ApplicationDocument>,
    private drivesService: DrivesService,
    private eligibilityService: EligibilityService,
    private matchingService: MatchingService,
    private readinessService: ReadinessService,
    @Optional() private eventEmitter?: EventEmitter2,
    @Optional() private audit?: AuditService,
  ) {}

  async applyToDrive(driveId: string, studentId: string) {
    // 1. Verify drive
    const drive = await this.drivesService.findOnePublished(driveId);
    if (!drive) {
      throw new NotFoundException('Drive not found or not published');
    }

    if (drive.status !== DriveStatus.PUBLISHED) {
      throw new BadRequestException('Drive is not accepting applications');
    }

    // 1b. Respect the application window
    const window = getApplicationWindow(drive);
    const now = Date.now();
    if (window.opensAt !== null && now < window.opensAt) {
      throw new BadRequestException('Applications for this drive are not open yet');
    }
    if (window.closesAt !== null && now > window.closesAt) {
      throw new BadRequestException('The application deadline for this drive has passed');
    }

    // 2. Prevent duplicates
    const existing = await this.applicationModel.findOne({
      driveId,
      studentId,
    });
    if (existing) {
      throw new ConflictException('You have already applied to this drive');
    }

    // 3. Evaluate eligibility
    const eligibility = await this.eligibilityService.calculateForStudent(
      driveId,
      studentId,
    );
    if (!eligibility.eligible) {
      throw new ForbiddenException(
        'You are not eligible to apply for this drive',
      );
    }

    // 4. Gather snapshots
    const matchSnapshot = await this.matchingService.calculateForStudent(
      driveId,
      studentId,
    );
    const readinessSnapshot = await this.readinessService
      .getLatestSnapshot(studentId)
      .catch(() => null);

    // 5. Create application
    const application = await this.applicationModel.create({
      driveId,
      studentId,
      status: ApplicationStatus.APPLIED,
      eligibilitySnapshot: eligibility,
      matchSnapshot,
      readinessSnapshot,
      statusHistory: [{ status: ApplicationStatus.APPLIED, actorId: studentId, actorRole: UserRole.STUDENT, at: new Date() }],
    });
    this.eventEmitter?.emit('application.created', { application });
    return application;
  }

  async getStudentApplications(studentId: string) {
    return this.applicationModel
      .find({ studentId })
      .sort({ createdAt: -1 })
      .exec();
  }

  async getStudentApplication(id: string, studentId: string) {
    const app = await this.applicationModel
      .findOne({ _id: id, studentId })
      .exec();
    if (!app) throw new NotFoundException('Application not found');
    return app;
  }

  async withdrawApplication(id: string, studentId: string) {
    const app = await this.getStudentApplication(id, studentId);
    if (app.status !== ApplicationStatus.APPLIED) {
      throw new BadRequestException(
        'Can only withdraw applications in APPLIED state',
      );
    }
    app.status = ApplicationStatus.WITHDRAWN;
    app.statusHistory.push({ status: ApplicationStatus.WITHDRAWN, actorId: studentId, actorRole: UserRole.STUDENT, at: new Date() } as any);
    const saved = await app.save();
    this.eventEmitter?.emit('application.status-changed', { application: saved, previousStatus: ApplicationStatus.APPLIED });
    return saved;
  }

  // --- Placement Officer Methods ---

  async findAllForDrive(driveId: string) {
    const applications = await this.applicationModel
      .find({ driveId })
      .sort({ createdAt: -1 })
      .lean()
      .exec();
    const ids = [...new Set(applications.map((application: any) => String(application.studentId)))];
    const objectIds = ids.filter(Types.ObjectId.isValid).map((id) => new Types.ObjectId(id));
    const [users, profiles] = await Promise.all([
      objectIds.length ? this.applicationModel.db.collection('users').find({ _id: { $in: objectIds } }, { projection: { fullName: 1, email: 1 } }).toArray() : [],
      this.applicationModel.db.collection('student_profiles').find({ userId: { $in: ids } }, { projection: { userId: 1, cgpa: 1, department: 1, program: 1, graduationYear: 1, backlogs: 1 } }).toArray(),
    ]);
    const userById = new Map(users.map((user: any) => [String(user._id), user]));
    const profileByUser = new Map(profiles.map((profile: any) => [String(profile.userId), profile]));
    return applications.map((application: any) => {
      const user: any = userById.get(String(application.studentId));
      const profile: any = profileByUser.get(String(application.studentId));
      const components = [
        { key: 'cgpa', label: 'CGPA', score: typeof profile?.cgpa === 'number' ? Math.max(0, Math.min(100, profile.cgpa * 10)) : undefined, weight: 0.5 },
        { key: 'readiness', label: 'Placement readiness', score: typeof application.readinessSnapshot?.overallScore === 'number' ? application.readinessSnapshot.overallScore : undefined, weight: 0.2 },
        { key: 'assessments', label: 'Assessment performance', score: typeof application.readinessSnapshot?.assessmentsScore === 'number' ? application.readinessSnapshot.assessmentsScore : undefined, weight: 0.2 },
        { key: 'skillMatch', label: 'Required skill match', score: typeof application.matchSnapshot?.requiredSkillCoverage === 'number' ? application.matchSnapshot.requiredSkillCoverage : undefined, weight: 0.1 },
      ].filter((item) => item.score !== undefined);
      const totalWeight = components.reduce((sum, item) => sum + item.weight, 0);
      const rankingScore = totalWeight ? Math.round(components.reduce((sum, item) => sum + item.score! * item.weight, 0) / totalWeight) : null;
      return {
        ...application, id: String(application._id),
        student: { fullName: user?.fullName, email: user?.email, cgpa: profile?.cgpa, department: profile?.department, program: profile?.program, graduationYear: profile?.graduationYear, backlogs: profile?.backlogs },
        placementRanking: { score: rankingScore, components },
      };
    }).sort((left: any, right: any) => (right.placementRanking.score ?? -1) - (left.placementRanking.score ?? -1));
  }

  async findAllForDrivePaginated(
    driveId: string,
    page: number,
    limit: number,
    status?: string,
    query?: string,
    candidateFilters: {
      department?: string;
      minCgpa?: number;
      maxCgpa?: number;
      graduationYear?: number;
      skill?: string;
    } = {},
    searchFields: { studentName?: boolean; studentEmail?: boolean; registrationNumber?: boolean } = { studentName: true },
    forwardedToCompanyId?: string,
  ) {
    const filter: Record<string, any> = { driveId, ...(forwardedToCompanyId ? { forwardedToCompanyId } : {}) };
    if (status) {
      filter.status = status;
    }

    const studentIdClauses: string[][] = [];
    const { department, minCgpa, maxCgpa, graduationYear } = candidateFilters;
    if (department || minCgpa != null || maxCgpa != null || graduationYear != null) {
      const profileFilter: Record<string, any> = {};
      if (department) {
        const escapedDepartment = department.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        profileFilter.department = { $regex: escapedDepartment, $options: 'i' };
      }
      if (minCgpa != null || maxCgpa != null) {
        profileFilter.cgpa = {
          ...(minCgpa != null ? { $gte: minCgpa } : {}),
          ...(maxCgpa != null ? { $lte: maxCgpa } : {}),
        };
      }
      if (graduationYear != null) profileFilter.graduationYear = graduationYear;
      const profiles = await this.applicationModel.db
        .collection('student_profiles')
        .find(profileFilter, { projection: { userId: 1 } })
        .toArray();
      studentIdClauses.push(profiles.map((profile: any) => String(profile.userId)));
    }
    if (candidateFilters.skill) {
      const escapedSkill = candidateFilters.skill.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter['matchSnapshot.skills.skillName'] = { $regex: escapedSkill, $options: 'i' };
    }

    const normalizedQuery = query?.trim();
    if (normalizedQuery) {
      const applicantIds = await this.applicationModel
        .distinct('studentId', { ...filter })
        .exec();
      const applicantObjectIds = applicantIds
        .filter((studentId): studentId is string =>
          Types.ObjectId.isValid(studentId),
        )
        .map((studentId) => new Types.ObjectId(studentId));
      const escapedQuery = normalizedQuery.replace(
        /[.*+?^${}()|[\]\\]/g,
        '\\$&',
      );
      const userCriteria: Record<string, any>[] = [];
      if (searchFields.studentName) userCriteria.push({ fullName: { $regex: escapedQuery, $options: 'i' } });
      if (searchFields.studentEmail) userCriteria.push({ email: { $regex: escapedQuery, $options: 'i' } });
      const matchingUsers = applicantObjectIds.length && userCriteria.length
        ? await this.applicationModel.db
            .collection('users')
            .find(
              {
                _id: { $in: applicantObjectIds },
                $or: userCriteria,
              },
              { projection: { _id: 1 } },
            )
            .toArray()
        : [];
      const matchingStudentIds = matchingUsers.map((user) => user._id.toString());
      if (searchFields.registrationNumber) {
        const matchingProfiles = await this.applicationModel.db
          .collection('student_profiles')
          .find({ userId: { $in: applicantIds }, registrationNumber: { $regex: escapedQuery, $options: 'i' } }, { projection: { userId: 1 } })
          .toArray();
        matchingStudentIds.push(...matchingProfiles.map((profile: any) => String(profile.userId)));
      }
      studentIdClauses.push([...new Set(matchingStudentIds)]);
    }

    if (studentIdClauses.length) {
      filter.$and = studentIdClauses.map((ids) => ({ studentId: { $in: ids } }));
    }
    
    const skip = (page - 1) * limit;
    
    const [applications, total] = await Promise.all([
      this.applicationModel.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).exec(),
      this.applicationModel.countDocuments(filter).exec()
    ]);

    return { applications, total };
  }

  /**
   * Cross-drive candidate listing for recruiters. Every filter carries the drive IDs on which the
   * underlying field is released, so a filter can never reveal data from a drive that withholds it:
   * applications on drives outside a filter's scope are excluded while that filter is active.
   */
  async findScopedPaginated(options: {
    driveIds: string[];
    page: number;
    limit: number;
    status?: { value: string; driveIds: string[] };
    query?: { text: string; studentName: string[]; studentEmail: string[]; registrationNumber: string[] };
    department?: { value: string; driveIds: string[] };
    cgpa?: { min?: number; max?: number; driveIds: string[] };
    graduationYear?: { value: number; driveIds: string[] };
    skill?: { value: string; driveIds: string[] };
  }) {
    const escape = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const and: Record<string, any>[] = [{ driveId: { $in: options.driveIds } }];
    const profileIds = async (filter: Record<string, any>) => (await this.applicationModel.db
      .collection('student_profiles')
      .find(filter, { projection: { userId: 1 } })
      .toArray()).map((profile: any) => String(profile.userId));

    if (options.status) and.push({ driveId: { $in: options.status.driveIds }, status: options.status.value });
    if (options.department) {
      and.push({ driveId: { $in: options.department.driveIds }, studentId: { $in: await profileIds({ department: { $regex: escape(options.department.value), $options: 'i' } }) } });
    }
    if (options.cgpa && (options.cgpa.min != null || options.cgpa.max != null)) {
      const cgpa = { ...(options.cgpa.min != null ? { $gte: options.cgpa.min } : {}), ...(options.cgpa.max != null ? { $lte: options.cgpa.max } : {}) };
      and.push({ driveId: { $in: options.cgpa.driveIds }, studentId: { $in: await profileIds({ cgpa }) } });
    }
    if (options.graduationYear) {
      and.push({ driveId: { $in: options.graduationYear.driveIds }, studentId: { $in: await profileIds({ graduationYear: options.graduationYear.value }) } });
    }
    if (options.skill) {
      const pattern = { $regex: escape(options.skill.value), $options: 'i' };
      and.push({
        driveId: { $in: options.skill.driveIds },
        $or: [
          { studentId: { $in: await profileIds({ skills: pattern }) } },
          { 'matchSnapshot.skills': { $elemMatch: { skillName: pattern, status: 'SATISFIED' } } },
        ],
      });
    }
    const text = options.query?.text.trim();
    if (options.query && text) {
      const pattern = { $regex: escape(text), $options: 'i' };
      const applicantIds = (await this.applicationModel.distinct('studentId', { driveId: { $in: options.driveIds } }).exec()).map(String);
      const objectIds = applicantIds.filter((id) => Types.ObjectId.isValid(id)).map((id) => new Types.ObjectId(id));
      const users = (field: string) => this.applicationModel.db.collection('users')
        .find({ _id: { $in: objectIds }, [field]: pattern }, { projection: { _id: 1 } }).toArray()
        .then((rows) => rows.map((row) => String(row._id)));
      const clauses: Record<string, any>[] = [];
      if (options.query.studentName.length) clauses.push({ driveId: { $in: options.query.studentName }, studentId: { $in: await users('fullName') } });
      if (options.query.studentEmail.length) clauses.push({ driveId: { $in: options.query.studentEmail }, studentId: { $in: await users('email') } });
      if (options.query.registrationNumber.length) {
        clauses.push({ driveId: { $in: options.query.registrationNumber }, studentId: { $in: await profileIds({ userId: { $in: applicantIds }, registrationNumber: pattern }) } });
      }
      and.push(clauses.length ? { $or: clauses } : { _id: null });
    }

    const filter = { $and: and };
    const [applications, total] = await Promise.all([
      this.applicationModel.find(filter).sort({ appliedAt: -1, _id: -1 }).skip((options.page - 1) * options.limit).limit(options.limit).exec(),
      this.applicationModel.countDocuments(filter).exec(),
    ]);
    return { applications, total };
  }

  /** Lightweight projection used by recruiter analytics over assigned drives only. */
  async findLeanForDrives(driveIds: string[], filter: Record<string, any> = {}) {
    if (!driveIds.length) return [];
    return this.applicationModel
      .find({ ...filter, driveId: { $in: driveIds } })
      .select('driveId studentId status appliedAt reviewedAt createdAt updatedAt')
      .lean()
      .exec();
  }

  async findByStudentForDrives(studentId: string, driveIds: string[]) {
    if (!driveIds.length) return [];
    return this.applicationModel.find({ studentId, driveId: { $in: driveIds } }).sort({ appliedAt: -1 }).lean().exec();
  }

  async countForDrive(driveId: string, status?: string) {
    return this.applicationModel.countDocuments({
      driveId,
      ...(status ? { status } : {}),
    }).exec();
  }

  /** One grouped query for recruiter dashboard counts across assigned drives. */
  async getCountsByDrive(driveIds: string[]) {
    if (driveIds.length === 0) return {};
    const rows = await this.applicationModel.aggregate([
      { $match: { driveId: { $in: driveIds } } },
      { $group: { _id: { driveId: '$driveId', status: '$status' }, count: { $sum: 1 } } },
    ]).exec();
    const result: Record<string, { total: number; [status: string]: number }> = {};
    for (const driveId of driveIds) result[driveId] = { total: 0 };
    for (const row of rows) {
      const driveId = String(row._id.driveId);
      if (!result[driveId]) continue;
      result[driveId].total += row.count;
      result[driveId][row._id.status] = row.count;
    }
    return result;
  }

  async countUniqueStudentsForDrives(driveIds: string[]) {
    if (!driveIds.length) return 0;
    const rows = await this.applicationModel.aggregate([
      { $match: { driveId: { $in: driveIds } } },
      { $group: { _id: '$studentId' } },
      { $count: 'count' },
    ]).exec();
    return rows[0]?.count ?? 0;
  }

  async findOne(id: string) {
    const app = await this.applicationModel.findById(id).exec();
    if (!app) throw new NotFoundException('Application not found');
    return app;
  }

  async findOneForPlacement(id: string) {
    const app = await this.applicationModel.findById(id).exec();
    if (!app) throw new NotFoundException('Application not found');
    return app;
  }

  async reviewApplication(
    id: string,
    dto: ReviewApplicationDto,
    reviewerId: string,
  ) {
    const app = await this.findOneForPlacement(id);

    // Valid transitions
    const validTransitions: Record<string, string[]> = {
      [ApplicationStatus.APPLIED]: [ApplicationStatus.UNDER_REVIEW],
      [ApplicationStatus.UNDER_REVIEW]: [
        ApplicationStatus.SHORTLISTED,
        ApplicationStatus.REJECTED,
      ],
      [ApplicationStatus.SHORTLISTED]: [ApplicationStatus.INTERVIEW_SCHEDULED, ApplicationStatus.REJECTED],
      [ApplicationStatus.INTERVIEW_SCHEDULED]: [ApplicationStatus.OFFER_RELEASED, ApplicationStatus.REJECTED],
      [ApplicationStatus.OFFER_RELEASED]: [ApplicationStatus.SELECTED, ApplicationStatus.REJECTED],
    };

    const allowedNext = validTransitions[app.status] || [];
    if (!allowedNext.includes(dto.status)) {
      throw new BadRequestException(
        `Cannot transition application from ${app.status} to ${dto.status}`,
      );
    }

    const previousStatus = app.status;
    app.status = dto.status;
    app.reviewedBy = reviewerId;
    app.reviewedAt = new Date();
    (app.statusHistory ??= []).push({ status: dto.status, actorId: reviewerId, actorRole: UserRole.PLACEMENT_OFFICER, note: dto.reviewerComment, at: new Date() } as any);
    if (dto.reviewerComment) app.reviewerComment = dto.reviewerComment;
    if (dto.rejectionReason && dto.status === ApplicationStatus.REJECTED) {
      app.rejectionReason = dto.rejectionReason;
    }

    const saved = await app.save();
    this.eventEmitter?.emit('application.status-changed', { application: saved, previousStatus });
    return saved;
  }

  async bulkShortlist(applicationIds: string[], reviewerComment: string | undefined, reviewerId: string) {
    const uniqueIds = [...new Set(applicationIds)];
    if (!uniqueIds.length || uniqueIds.length > 100) throw new BadRequestException('Select between 1 and 100 applications');
    const applications = await this.applicationModel.find({ _id: { $in: uniqueIds } }).exec();
    if (applications.length !== uniqueIds.length) throw new NotFoundException('One or more applications could not be found');
    const ineligible = applications.filter((application) => application.status !== ApplicationStatus.UNDER_REVIEW);
    if (ineligible.length) throw new BadRequestException('Every selected application must be Under Review before shortlisting');
    const updated = [];
    for (const application of applications) {
      const result = await this.reviewApplication(String(application._id), { status: ApplicationStatus.SHORTLISTED, reviewerComment }, reviewerId);
      updated.push(result);
      await this.audit?.logAction({ actorId: reviewerId, actorRole: UserRole.PLACEMENT_OFFICER, action: 'APPLICATION_SHORTLISTED', resourceType: 'PlacementApplication', resourceId: String(result._id), driveId: String(result.driveId), applicationId: String(result._id), studentId: String(result.studentId), metadata: { bulk: true } });
    }
    return { updated: updated.length, applications: updated };
  }
}
