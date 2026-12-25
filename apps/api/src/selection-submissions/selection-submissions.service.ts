import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ApplicationStatus, NotificationType, UserRole } from '@placecampus/shared-types';
import { Model, Types } from 'mongoose';
import { AuditService } from '../audit/audit.service.js';
import { PlacementApplication, ApplicationDocument } from '../applications/schemas/application.schema.js';
import { DrivesService } from '../drives/drives.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { RecruiterAccessService } from '../recruiter-access/recruiter-access.service.js';
import { RecruiterProfile, RecruiterProfileDocument } from '../recruiter/schemas/recruiter-profile.schema.js';
import { User, UserDocument } from '../users/schemas/user.schema.js';
import { CreateSelectionSubmissionDto, RecruiterDecision, ReviewSelectionSubmissionDto } from './dto/selection-submission.dto.js';
import { SelectionSubmission, SelectionSubmissionDocument } from './schemas/selection-submission.schema.js';

type Decision = { applicationId: string; decision: RecruiterDecision; score?: number; note?: string };

@Injectable()
export class SelectionSubmissionsService {
  constructor(
    @InjectModel(SelectionSubmission.name) private readonly submissions: Model<SelectionSubmissionDocument>,
    @InjectModel(PlacementApplication.name) private readonly applications: Model<ApplicationDocument>,
    @InjectModel(RecruiterProfile.name) private readonly recruiterProfiles: Model<RecruiterProfileDocument>,
    @InjectModel(User.name) private readonly users: Model<UserDocument>,
    private readonly drives: DrivesService,
    private readonly access: RecruiterAccessService,
    private readonly notifications: NotificationsService,
    private readonly audit: AuditService,
  ) {}

  async create(dto: CreateSelectionSubmissionDto, recruiterId: string) {
    const profile = await this.recruiterProfiles.findOne({ recruiterId, status: 'APPROVED' }).select('companyId companyName').lean().exec();
    if (!profile) throw new ForbiddenException('An approved recruiter profile is required');
    const drive = await this.drives.findOne(dto.driveId);
    if (!drive.companyId || String(drive.companyId) !== String(profile.companyId)) throw new ForbiddenException('The drive does not belong to your company');
    if (!(await this.access.getActiveGrant(dto.driveId, recruiterId))) throw new ForbiddenException('You do not have active access to this drive');
    const decisions = this.uniqueDecisions(dto.decisions);
    const applications = await this.applications.find({ _id: { $in: decisions.map((item) => item.applicationId) }, driveId: dto.driveId }).exec();
    if (applications.length !== decisions.length) throw new NotFoundException('One or more candidate applications do not belong to this drive');
    const currentById = new Map(applications.map((application) => [String(application._id), application]));
    for (const decision of decisions) {
      const application = currentById.get(decision.applicationId)!;
      if (String(application.forwardedToCompanyId) !== String(profile.companyId) || !application.forwardedAt) throw new ForbiddenException('You can only submit decisions for candidates forwarded by the Placement Officer');
      if (![ApplicationStatus.FORWARDED_TO_RECRUITER, ApplicationStatus.RECRUITER_UNDER_REVIEW, ApplicationStatus.SELECTED_FOR_NEXT_ROUND].includes(application.status as any)) throw new BadRequestException(`Application ${decision.applicationId} is not available for a recruiter decision`);
    }
    const duplicate = await this.submissions.findOne({ driveId: dto.driveId, roundName: dto.roundName.trim(), status: { $in: ['PENDING_HEAD_REVIEW', 'APPROVED_BY_HEAD', 'RELEASED'] }, 'decisions.applicationId': { $in: decisions.map((item) => item.applicationId) } }).lean().exec();
    if (duplicate) throw new ConflictException('A candidate already has a submitted decision for this recruitment round');

    const submission = await this.submissions.create({ driveId: dto.driveId, companyId: String(profile.companyId), recruiterId, roundName: dto.roundName.trim(), status: 'PENDING_HEAD_REVIEW', decisions });
    for (const application of applications) {
      application.status = ApplicationStatus.PENDING_HEAD_REVIEW;
      application.statusHistory.push({ status: application.status, actorId: recruiterId, actorRole: UserRole.RECRUITER, at: new Date() } as any);
      await application.save();
    }
    const placementHeads = await this.users.find({ isActive: true, $or: [{ role: UserRole.PLACEMENT_HEAD }, { roles: UserRole.PLACEMENT_HEAD }] }).distinct('_id').exec();
    await this.notifications.createForRecipients(placementHeads.map(String), {
      type: NotificationType.APPLICATION_STATUS_CHANGED, title: 'Recruiter submitted candidate decisions',
      message: `${profile.companyName ?? drive.companyName} submitted ${decisions.length} candidate decision${decisions.length === 1 ? '' : 's'} for ${dto.roundName.trim()}.`,
      actionUrl: `/placement-head/selections/${submission.id}`, entityType: 'selection-submission', entityId: submission.id,
      idempotencyKeyPrefix: `selection-submission:${submission.id}`,
    });
    await this.audit.logAction({ actorId: recruiterId, actorRole: UserRole.RECRUITER, action: 'RECRUITER_SELECTIONS_SUBMITTED', resourceType: 'SelectionSubmission', resourceId: submission.id, driveId: dto.driveId, metadata: { companyId: String(profile.companyId), roundName: submission.roundName, applicationIds: decisions.map((item) => item.applicationId) } });
    return this.serialize(submission.toObject());
  }

  async listForRecruiter(recruiterId: string) {
    const profile = await this.recruiterProfiles.findOne({ recruiterId, status: 'APPROVED' }).select('companyId').lean().exec();
    if (!profile) throw new ForbiddenException('An approved recruiter profile is required');
    return (await this.submissions.find({ recruiterId, companyId: profile.companyId }).sort({ createdAt: -1 }).lean().exec()).map((row) => this.serialize(row));
  }

  async listForHead(status?: string) {
    const filter = status ? { status } : {};
    return Promise.all((await this.submissions.find(filter).sort({ createdAt: -1 }).lean().exec()).map((row) => this.enrichForHead(row)));
  }

  async getForHead(id: string) { return this.enrichForHead(await this.find(id)); }

  async review(id: string, dto: ReviewSelectionSubmissionDto, actorId: string) {
    const submission = await this.find(id);
    if (submission.status !== 'PENDING_HEAD_REVIEW') throw new BadRequestException('Only pending recruiter submissions can be reviewed');
    if (dto.action === 'RETURN' && !dto.reason?.trim()) throw new BadRequestException('A reason is required when returning a submission');
    const decisions = submission.decisions as Decision[];
    const applicationIds = decisions.map((item) => String(item.applicationId));
    const applications = await this.applications.find({ _id: { $in: applicationIds }, driveId: String(submission.driveId), forwardedToCompanyId: String(submission.companyId) }).exec();
    if (applications.length !== applicationIds.length || applications.some((application) => application.status !== ApplicationStatus.PENDING_HEAD_REVIEW)) throw new ConflictException('Candidate application status changed before review; refresh and review the submission again');

    submission.status = dto.action === 'APPROVE' ? 'APPROVED_BY_HEAD' : 'RETURNED_TO_RECRUITER';
    submission.reviewedBy = actorId;
    submission.reviewedAt = new Date();
    submission.reviewReason = dto.reason?.trim();
    await submission.save();
    for (const application of applications) {
      application.status = dto.action === 'APPROVE' ? ApplicationStatus.APPROVED_BY_HEAD : ApplicationStatus.RECRUITER_UNDER_REVIEW;
      application.statusHistory.push({ status: application.status, actorId, actorRole: UserRole.PLACEMENT_HEAD, at: new Date() } as any);
      await application.save();
    }
    const recipients = dto.action === 'APPROVE' ? await this.users.find({ isActive: true, $or: [{ role: UserRole.PLACEMENT_OFFICER }, { roles: UserRole.PLACEMENT_OFFICER }] }).distinct('_id').exec() : [submission.recruiterId];
    await this.notifications.createForRecipients(recipients.map(String), {
      type: NotificationType.APPLICATION_STATUS_CHANGED,
      title: dto.action === 'APPROVE' ? 'Recruiter decisions approved' : 'Recruiter submission returned for changes',
      message: dto.action === 'APPROVE' ? `The Placement Head approved ${submission.roundName} decisions. They are ready for Placement Officer release.` : `The Placement Head returned ${submission.roundName} decisions: ${dto.reason!.trim()}`,
      actionUrl: dto.action === 'APPROVE' ? '/placement/applications' : '/recruiter/selections', entityType: 'selection-submission', entityId: id,
      idempotencyKeyPrefix: `selection-review:${id}:${submission.status}`,
    });
    if (dto.action === 'APPROVE') await this.notifications.createFromEvent({ recipientId: String(submission.recruiterId), type: NotificationType.APPLICATION_STATUS_CHANGED, title: 'Recruiter decisions approved', message: `The Placement Head approved your ${submission.roundName} submission. The Placement Officer will publish the student updates.`, actionUrl: '/recruiter/selections', entityType: 'selection-submission', entityId: id, idempotencyKey: `selection-review:${id}:recruiter-approved` });
    await this.audit.logAction({ actorId, actorRole: UserRole.PLACEMENT_HEAD, action: dto.action === 'APPROVE' ? 'RECRUITER_SELECTIONS_APPROVED' : 'RECRUITER_SELECTIONS_RETURNED', resourceType: 'SelectionSubmission', resourceId: id, driveId: String(submission.driveId), reason: dto.reason?.trim(), metadata: { applicationIds } });
    return this.serialize(submission.toObject());
  }

  async listForPlacementOfficer() {
    return Promise.all((await this.submissions.find({ status: 'APPROVED_BY_HEAD' }).sort({ reviewedAt: 1 }).lean().exec()).map((row) => this.enrichForHead(row)));
  }

  async release(id: string, actorId: string) {
    const submission = await this.find(id);
    if (submission.status !== 'APPROVED_BY_HEAD') throw new BadRequestException('Only Placement Head approved decisions can be released');
    const decisions = submission.decisions as Decision[];
    const applicationIds = decisions.map((item) => String(item.applicationId));
    const applications = await this.applications.find({ _id: { $in: applicationIds }, driveId: String(submission.driveId), status: ApplicationStatus.APPROVED_BY_HEAD, forwardedToCompanyId: String(submission.companyId) }).exec();
    if (applications.length !== applicationIds.length) throw new ConflictException('One or more candidate applications are no longer awaiting result release');
    const decisionByApplication = new Map(decisions.map((item) => [String(item.applicationId), item]));
    const studentRecipients = new Set<string>();
    for (const application of applications) {
      const decision = decisionByApplication.get(String(application._id))!;
      application.status = this.toApplicationStatus(decision.decision);
      application.reviewedBy = actorId;
      application.reviewedAt = new Date();
      application.statusHistory.push({ status: application.status, actorId, actorRole: UserRole.PLACEMENT_OFFICER, at: new Date() } as any);
      await application.save();
      studentRecipients.add(String(application.studentId));
    }
    submission.status = 'RELEASED';
    submission.releasedBy = actorId;
    submission.releasedAt = new Date();
    await submission.save();
    const appById = new Map(applications.map((application) => [String(application._id), application]));
    for (const decision of decisions) {
      const application = appById.get(String(decision.applicationId))!;
      const title = decision.decision === 'ADVANCE' ? 'Selected for the next recruitment round' : decision.decision === 'WAITLIST' ? 'Placement application waitlisted' : decision.decision === 'FINAL_SELECTED' ? 'Final placement selection' : 'Placement application update';
      const message = decision.decision === 'ADVANCE' ? `You advanced from ${submission.roundName} for this placement drive.` : decision.decision === 'WAITLIST' ? `You have been placed on the waitlist after ${submission.roundName}.` : decision.decision === 'FINAL_SELECTED' ? `You were selected by the recruiter. The Placement Officer has released the approved result.` : `The recruiter did not advance your application after ${submission.roundName}. You can continue applying to other placement opportunities.`;
      await this.notifications.createFromEvent({ recipientId: String(application.studentId), type: NotificationType.APPLICATION_STATUS_CHANGED, title, message, actionUrl: `/student/applications/${application._id}`, entityType: 'application', entityId: String(application._id), idempotencyKey: `selection-result:${id}:${application._id}` });
    }
    await this.audit.logAction({ actorId, actorRole: UserRole.PLACEMENT_OFFICER, action: 'RECRUITER_SELECTIONS_RELEASED_TO_STUDENTS', resourceType: 'SelectionSubmission', resourceId: id, driveId: String(submission.driveId), metadata: { applicationIds, studentsNotified: studentRecipients.size } });
    return this.serialize(submission.toObject());
  }

  private uniqueDecisions(items: Decision[]) {
    const seen = new Set<string>();
    for (const item of items) {
      if (!Types.ObjectId.isValid(item.applicationId)) throw new BadRequestException('Candidate application IDs must be valid');
      if (seen.has(item.applicationId)) throw new BadRequestException('A candidate may only appear once in a submission');
      seen.add(item.applicationId);
    }
    return items.map((item) => ({ ...item, note: item.note?.trim() }));
  }

  private toApplicationStatus(decision: RecruiterDecision): ApplicationStatus {
    if (decision === RecruiterDecision.ADVANCE) return ApplicationStatus.SELECTED_FOR_NEXT_ROUND;
    if (decision === RecruiterDecision.WAITLIST) return ApplicationStatus.WAITLISTED;
    if (decision === RecruiterDecision.FINAL_SELECTED) return ApplicationStatus.SELECTED;
    return ApplicationStatus.NOT_SELECTED;
  }

  private async find(id: string): Promise<SelectionSubmissionDocument> {
    if (!Types.ObjectId.isValid(id)) throw new NotFoundException('Selection submission not found');
    const row = await this.submissions.findById(id).exec();
    if (!row) throw new NotFoundException('Selection submission not found');
    return row;
  }

  private serialize(row: any) {
    const { _id, __v, ...rest } = row;
    return { ...rest, id: String(_id), driveId: String(row.driveId), companyId: String(row.companyId), recruiterId: String(row.recruiterId), reviewedBy: row.reviewedBy ? String(row.reviewedBy) : undefined, releasedBy: row.releasedBy ? String(row.releasedBy) : undefined, decisions: (row.decisions || []).map((item: any) => ({ ...item, applicationId: String(item.applicationId) })) };
  }

  private async enrichForHead(row: any) {
    const applicationIds = (row.decisions ?? []).map((decision: any) => String(decision.applicationId));
    const applications = applicationIds.length ? await this.applications.find({ _id: { $in: applicationIds }, driveId: String(row.driveId) }).select('_id studentId readinessSnapshot matchSnapshot').lean().exec() : [];
    const studentIds = [...new Set(applications.map((application: any) => String(application.studentId)))];
    const objectIds = studentIds.filter((id) => Types.ObjectId.isValid(id)).map((id) => new Types.ObjectId(id));
    const [users, profiles] = await Promise.all([
      objectIds.length ? this.users.find({ _id: { $in: objectIds } }).select('fullName').lean().exec() : [],
      studentIds.length ? this.applications.db.collection('student_profiles').find({ userId: { $in: studentIds } }, { projection: { userId: 1, registrationNumber: 1, department: 1, cgpa: 1, graduationYear: 1 } }).toArray() : [],
    ]);
    const applicationById = new Map(applications.map((application: any) => [String(application._id), application]));
    const userById = new Map(users.map((user: any) => [String(user._id), user]));
    const profileByUser = new Map(profiles.map((profile: any) => [String(profile.userId), profile]));
    const result = this.serialize(row);
    result.decisions = result.decisions.map((decision: any) => {
      const application: any = applicationById.get(decision.applicationId);
      const studentId = String(application?.studentId ?? '');
      const user: any = userById.get(studentId);
      const profile: any = profileByUser.get(studentId);
      return { ...decision, studentName: user?.fullName, registrationNumber: profile?.registrationNumber, department: profile?.department, cgpa: profile?.cgpa, graduationYear: profile?.graduationYear, readinessScore: application?.readinessSnapshot?.overallScore, assessmentScore: application?.readinessSnapshot?.assessmentsScore };
    });
    return result;
  }
}
