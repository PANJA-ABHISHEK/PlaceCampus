import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ApplicationStatus, DriveStatus, UserRole } from '@placecampus/shared-types';
import { Model } from 'mongoose';
import { PlacementApplication } from '../applications/schemas/application.schema.js';
import { PlacementDrive } from '../drives/schemas/placement-drive.schema.js';
import { User } from '../users/schemas/user.schema.js';
import { PlacementOffer } from './schemas/placement-offer.schema.js';
import { PlacementInterview } from './schemas/placement-interview.schema.js';
import { EligibilityService } from '../eligibility/eligibility.service.js';
import { AuditService } from '../audit/audit.service.js';

@Injectable()
export class PlacementOverviewService {
  constructor(
    @InjectModel(PlacementDrive.name) private readonly drives: Model<any>,
    @InjectModel(PlacementApplication.name) private readonly applications: Model<any>,
    @InjectModel(PlacementOffer.name) private readonly offers: Model<any>,
    @InjectModel(PlacementInterview.name) private readonly interviews: Model<any>,
    @InjectModel(User.name) private readonly users: Model<any>,
    private readonly eligibility: EligibilityService,
    private readonly audit: AuditService,
  ) {}

  async get() {
    const [drives, applicationRows, activeDrives, users] = await Promise.all([
      this.drives.find().sort({ updatedAt: -1 }).limit(5).lean().exec(),
      this.applications.find().sort({ appliedAt: -1 }).limit(8).lean().exec(),
      this.drives.countDocuments({ status: DriveStatus.PUBLISHED }).exec(),
      this.users.find({ $or: [{ role: UserRole.STUDENT }, { roles: UserRole.STUDENT }], isActive: true }).select('_id').lean().exec(),
    ]);
    const [draftDrives, totalApplications, pendingReview, shortlisted, scheduledInterviews, releasedOffers, acceptedOffers, selectedStudents, joinedStudents, cohortRows] = await Promise.all([
      this.drives.countDocuments({ status: DriveStatus.DRAFT }).exec(),
      this.applications.countDocuments().exec(),
      this.applications.countDocuments({ status: { $in: [ApplicationStatus.APPLIED, ApplicationStatus.UNDER_REVIEW] } }).exec(),
      this.applications.distinct('studentId', { status: { $in: [ApplicationStatus.SHORTLISTED, ApplicationStatus.INTERVIEW_SCHEDULED, ApplicationStatus.OFFER_RELEASED, ApplicationStatus.SELECTED] } }).exec(),
      this.interviews.countDocuments({ status: 'SCHEDULED' }).exec(),
      this.offers.countDocuments({ status: { $in: ['RELEASED', 'ACCEPTED', 'REJECTED', 'JOINED', 'NOT_JOINED'] } }).exec(),
      this.offers.countDocuments({ status: 'ACCEPTED' }).exec(),
      this.offers.distinct('studentId', { status: 'ACCEPTED' }).exec(),
      this.offers.distinct('studentId', { status: 'JOINED' }).exec(),
      this.users.db.collection('student_profiles').find({ userId: { $in: users.map((row: any) => String(row._id)) } }, { projection: { userId: 1, graduationYear: 1 } }).toArray(),
    ]);
    const activeIds = users.map((row: any) => String(row._id));
    const cohortYear = cohortRows.reduce((max: number, row: any) => Math.max(max, Number(row.graduationYear) || 0), 0);
    const cohortUserIds = cohortRows.filter((row: any) => Number(row.graduationYear) === cohortYear).map((row: any) => String(row.userId));
    const cohortSelected = selectedStudents.filter((id: any) => cohortUserIds.includes(String(id))).length;
    const cohortJoined = joinedStudents.filter((id: any) => cohortUserIds.includes(String(id))).length;
    const published = await this.drives.find({ status: DriveStatus.PUBLISHED }).lean().exec();
    const eligibleStudents = await this.eligibility.countEligibleAcrossDrives(published);
    const [upcomingInterviews, activityPage] = await Promise.all([
      this.interviews.find({ status: 'SCHEDULED', startsAt: { $gte: new Date() } }).sort({ startsAt: 1 }).limit(5).lean().exec(),
      this.audit.placementActivity({ limit: 6 }),
    ]);
    const [appStudents, appDrives, interviewStudents, interviewDrives] = await Promise.all([
      this.users.find({ _id: { $in: applicationRows.map((app: any) => app.studentId) } }).select('fullName').lean().exec(),
      this.drives.find({ _id: { $in: applicationRows.map((app: any) => app.driveId) } }).select('companyName roleTitle').lean().exec(),
      this.users.find({ _id: { $in: upcomingInterviews.map((row: any) => row.studentId) } }).select('fullName').lean().exec(),
      this.drives.find({ _id: { $in: upcomingInterviews.map((row: any) => row.driveId) } }).select('companyName roleTitle').lean().exec(),
    ]);
    const appStudentMap = new Map<string, any>(appStudents.map((row: any) => [String(row._id), row]));
    const appDriveMap = new Map<string, any>(appDrives.map((row: any) => [String(row._id), row]));
    const interviewStudentMap = new Map<string, any>(interviewStudents.map((row: any) => [String(row._id), row]));
    const interviewDriveMap = new Map<string, any>(interviewDrives.map((row: any) => [String(row._id), row]));
    const recentApps = applicationRows.map((app: any) => ({ id: String(app._id), studentId: String(app.studentId), student: appStudentMap.get(String(app.studentId)) ?? null, driveId: String(app.driveId), drive: appDriveMap.get(String(app.driveId)) ?? null, status: app.status, appliedAt: app.appliedAt }));
    return {
      stats: {
        activeDrives,
        draftDrives,
        totalApplications,
        pendingReview,
        eligibleStudents,
        shortlistedStudents: shortlisted.length,
        scheduledInterviews,
        offersReleased: releasedOffers,
        offersAccepted: acceptedOffers,
        studentsSelected: selectedStudents.length,
        studentsJoined: joinedStudents.length,
        placementPercentage: cohortUserIds.length ? Math.round((cohortJoined / cohortUserIds.length) * 1000) / 10 : 0,
        cohortAccepted: cohortSelected,
        cohortJoined,
        cohortYear: cohortYear || null,
        cohortSize: cohortUserIds.length,
      },
      recentDrives: drives.map((row: any) => ({ id: String(row._id), companyName: row.companyName, roleTitle: row.roleTitle, status: row.status, updatedAt: row.updatedAt })),
      recentApplications: recentApps,
      upcomingInterviews: upcomingInterviews.map((row: any) => ({ ...row, id: String(row._id), drive: interviewDriveMap.get(String(row.driveId)) ?? null, student: interviewStudentMap.get(String(row.studentId)) ?? null })),
      recentActivity: activityPage.items,
      totalStudents: activeIds.length,
    };
  }
}
