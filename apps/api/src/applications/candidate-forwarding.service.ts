import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ApplicationStatus, NotificationType, UserRole } from '@placecampus/shared-types';
import { Model, Types } from 'mongoose';
import { AuditService } from '../audit/audit.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { RecruiterAccessService } from '../recruiter-access/recruiter-access.service.js';
import { RecruiterProfile, RecruiterProfileDocument } from '../recruiter/schemas/recruiter-profile.schema.js';
import { User, UserDocument } from '../users/schemas/user.schema.js';
import { PlacementApplication, ApplicationDocument } from './schemas/application.schema.js';
import { DrivesService } from '../drives/drives.service.js';
import { DriveRequest, DriveRequestDocument } from '../drive-requests/schemas/drive-request.schema.js';

const RELEASED_FIELDS = ['studentName', 'studentEmail', 'registrationNumber', 'department', 'graduationYear', 'cgpa', 'skills', 'skillMatchCoverage', 'applicationStatus', 'projects', 'internshipExperience', 'resumeUrl'];

@Injectable()
export class CandidateForwardingService {
  constructor(
    @InjectModel(PlacementApplication.name) private readonly applications: Model<ApplicationDocument>,
    @InjectModel(RecruiterProfile.name) private readonly recruiterProfiles: Model<RecruiterProfileDocument>,
    @InjectModel(User.name) private readonly users: Model<UserDocument>,
    @InjectModel(DriveRequest.name) private readonly requests: Model<DriveRequestDocument>,
    private readonly drives: DrivesService,
    private readonly recruiterAccess: RecruiterAccessService,
    private readonly notifications: NotificationsService,
    private readonly audit: AuditService,
  ) {}

  async forward(driveId: string, applicationIds: string[], actorId: string, note?: string) {
    const uniqueIds = [...new Set(applicationIds)];
    if (!Types.ObjectId.isValid(driveId) || uniqueIds.some((id) => !Types.ObjectId.isValid(id))) throw new BadRequestException('Drive and application IDs must be valid');
    if (!uniqueIds.length || uniqueIds.length > 100) throw new BadRequestException('Select between 1 and 100 shortlisted applications');
    const drive = await this.drives.findOne(driveId);
    if (!drive.companyId || !drive.driveRequestId) throw new ForbiddenException('Only a company-owned drive approved from a recruiter request can be forwarded');
    const request = await this.requests.findById(drive.driveRequestId).select('status placementDriveIds').lean().exec();
    if (!request || request.status !== 'APPROVED' || !(request.placementDriveIds || []).some((id: any) => String(id) === driveId)) throw new ForbiddenException('This drive is not approved for recruiter candidate review');
    if (!['PUBLISHED', 'CLOSED'].includes(drive.status)) throw new BadRequestException('Publish the drive before forwarding candidates');

    const recipients = await this.recruiterProfiles.find({ companyId: drive.companyId, status: 'APPROVED' }).select('recruiterId').lean().exec();
    const recruiterIds = recipients.map((profile: any) => String(profile.recruiterId));
    const activeRecruiters = await this.users.find({ _id: { $in: recruiterIds }, isActive: true, role: UserRole.RECRUITER }).select('_id').lean().exec();
    const targets = activeRecruiters.map((user: any) => String(user._id));
    if (!targets.length) throw new ForbiddenException('No active, approved recruiter is associated with this company');

    const applications = await this.applications.find({ _id: { $in: uniqueIds }, driveId }).exec();
    if (applications.length !== uniqueIds.length) throw new NotFoundException('One or more applications do not belong to this drive');
    if (applications.some((application) => application.status !== ApplicationStatus.SHORTLISTED)) throw new BadRequestException('Only Placement Officer shortlisted applications can be forwarded');

    const expiresAt = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000);
    for (const recruiterId of targets) {
      if (!(await this.recruiterAccess.getActiveGrant(driveId, recruiterId))) {
        await this.recruiterAccess.grantAccess(driveId, actorId, UserRole.PLACEMENT_OFFICER, { recruiterId, expiresAt: expiresAt.toISOString(), releasedFields: RELEASED_FIELDS } as any);
      }
    }

    const newlyForwarded: string[] = [];
    for (const application of applications) {
      if (String(application.forwardedToCompanyId) === String(drive.companyId) && application.forwardedAt) continue;
      application.forwardedToCompanyId = String(drive.companyId);
      application.forwardedBy = actorId;
      application.forwardedAt = new Date();
      application.status = ApplicationStatus.FORWARDED_TO_RECRUITER;
      application.statusHistory.push({ status: application.status, actorId, actorRole: UserRole.PLACEMENT_OFFICER, note: note?.trim() || 'Candidate profile forwarded to the approved company recruiter.', at: new Date() } as any);
      await application.save();
      newlyForwarded.push(String(application._id));
    }

    if (newlyForwarded.length) {
      await this.notifications.createForRecipients(targets, {
        type: NotificationType.APPLICATION_STATUS_CHANGED,
        title: 'Shortlisted candidates shared with your company',
        message: `${newlyForwarded.length} candidate profile${newlyForwarded.length === 1 ? '' : 's'} were forwarded for ${drive.companyName} — ${drive.roleTitle}.`,
        actionUrl: `/recruiter/drives/${driveId}/candidates`,
        entityType: 'placement-drive', entityId: driveId,
        idempotencyKeyPrefix: `candidates-forwarded:${driveId}:${newlyForwarded.sort().join(',')}`,
      });
    }
    await this.audit.logAction({ actorId, actorRole: UserRole.PLACEMENT_OFFICER, action: 'CANDIDATES_FORWARDED_TO_RECRUITER', resourceType: 'PlacementDrive', resourceId: driveId, driveId, metadata: { companyId: String(drive.companyId), applicationIds: newlyForwarded, recruiterIds: targets } });
    return { driveId, companyId: String(drive.companyId), forwarded: newlyForwarded.length, alreadyForwarded: applications.length - newlyForwarded.length };
  }
}
