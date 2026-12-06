import {
  Injectable,
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { User, UserDocument } from './schemas/user.schema.js';
import { UserRole } from '@placecampus/shared-types';
import { AuditService } from '../audit/audit.service.js';
import { StudentProfile } from '../students/schemas/student-profile.schema.js';
import { RecruiterProfile } from '../recruiter/schemas/recruiter-profile.schema.js';
import { AuditLog } from '../audit/schemas/audit-log.schema.js';

/**
 * Every role the user may act as. Recruiters are always separate identities
 * and never hold campus roles.
 */
export function assignedRoles(user: Pick<User, 'role' | 'roles'>): UserRole[] {
  if (user.role === UserRole.RECRUITER) return [UserRole.RECRUITER];
  const extra = (user.roles ?? []).filter((role) => role !== UserRole.RECRUITER);
  return [...new Set([user.role, ...extra])];
}

@Injectable()
export class UsersService {
  constructor(
    @InjectModel(User.name) private userModel: Model<UserDocument>,
    private audit: AuditService,
    @Optional() @InjectModel(StudentProfile.name) private studentProfileModel: Model<StudentProfile> = undefined as any,
    @Optional() @InjectModel(RecruiterProfile.name) private recruiterProfileModel: Model<RecruiterProfile> = undefined as any,
    @Optional() @InjectModel(AuditLog.name) private auditLogModel: Model<AuditLog> = undefined as any,
  ) {}

  private async adminUserFilter(query: { search?: string; role?: string; status?: string; department?: string; batch?: string; graduationYear?: string; lastLogin?: string; source?: string }) {
    const filter: Record<string, any> = {};
    const and: any[] = [];
    const search = query.search?.trim();
    if (search) {
      const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(escaped, 'i');
      const profiles = await this.studentProfileModel.find({ registrationNumber: regex }).select('userId').lean().exec();
      and.push({ $or: [{ fullName: regex }, { email: regex }, { employeeId: regex }, ...(profiles.length ? [{ _id: { $in: profiles.map((p: any) => p.userId) } }] : [])] });
    }
    if (query.role) and.push({ $or: [{ role: query.role }, { roles: query.role }] });
    if (query.status === 'ACTIVE') and.push({ isActive: true, accountStatus: { $nin: ['INVITED', 'PENDING_APPROVAL', 'SUSPENDED', 'DEACTIVATED', 'REJECTED'] } });
    if (query.status === 'INVITED') filter.accountStatus = 'INVITED';
    if (query.status === 'PENDING_APPROVAL') {
      const recruiterIds = await this.recruiterProfileModel.find({ status: 'PENDING_APPROVAL' }).distinct('recruiterId').exec();
      and.push({ $or: [{ accountStatus: 'PENDING_APPROVAL' }, { role: UserRole.RECRUITER, _id: { $in: recruiterIds } }] });
    }
    if (query.status === 'SUSPENDED') filter.accountStatus = 'SUSPENDED';
    if (query.status === 'DEACTIVATED') filter.accountStatus = 'DEACTIVATED';
    const profileFilter: Record<string, any> = {};
    if (query.batch) profileFilter.batch = query.batch;
    if (query.graduationYear) profileFilter.graduationYear = Number(query.graduationYear);
    if (query.department && (query.batch || query.graduationYear)) profileFilter.department = query.department;
    if (Object.keys(profileFilter).length) {
      const profiles = await this.studentProfileModel.find(profileFilter).select('userId').lean().exec();
      and.push({ _id: { $in: profiles.map((p: any) => p.userId) } });
    } else if (query.department) {
      const profileIds = await this.studentProfileModel.find({ department: query.department }).distinct('userId').exec();
      and.push({ $or: [{ department: query.department }, { _id: { $in: profileIds } }] });
    }
    if (query.lastLogin === 'NEVER') and.push({ $or: [{ lastLoginAt: { $exists: false } }, { lastLoginAt: null }] });
    if (query.lastLogin === '30_DAYS') and.push({ lastLoginAt: { $gte: new Date(Date.now() - 30 * 86400000) } });
    if (query.lastLogin === '90_DAYS') and.push({ lastLoginAt: { $gte: new Date(Date.now() - 90 * 86400000) } });
    if (query.source === 'BULK_IMPORT') and.push({ $or: [{ importJobId: { $exists: true, $ne: '' } }, { 'source.importJobId': { $exists: true, $ne: '' } }] });
    if (query.source === 'REGISTRATION') and.push({ role: UserRole.RECRUITER, importJobId: { $exists: false } });
    if (query.source === 'OTHER') and.push({ importJobId: { $exists: false }, 'source.importJobId': { $exists: false }, role: { $ne: UserRole.RECRUITER } });
    if (and.length) filter.$and = [...(filter.$and ?? []), ...and];
    return filter;
  }

  async listAdminUsers(query: { search?: string; role?: string; status?: string; department?: string; batch?: string; graduationYear?: string; lastLogin?: string; source?: string; page?: number; limit?: number }) {
    const filter = await this.adminUserFilter(query);
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(query.limit) || 25));
    const [rows, total] = await Promise.all([
      this.userModel.find(filter).select('fullName email role roles designation department employeeId isActive accountStatus emailStatus identityStatus employmentStatus isDemoData lastLoginAt createdAt importJobId source companyName').sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean().exec(),
      this.userModel.countDocuments(filter).exec(),
    ]);
    const studentIds = rows.filter((user: any) => assignedRoles(user).includes(UserRole.STUDENT)).map((user: any) => String(user._id));
    const profiles = studentIds.length ? await this.studentProfileModel.find({ userId: { $in: studentIds } }).select('userId registrationNumber department batch graduationYear').lean().exec() : [];
    const profileByUser = new Map(profiles.map((profile: any) => [String(profile.userId), profile]));
    return {
      items: rows.map((user: any) => ({
        institutionalId: user.employeeId ?? (profileByUser.get(String(user._id)) as any)?.registrationNumber,
        batch: (profileByUser.get(String(user._id)) as any)?.batch,
        graduationYear: (profileByUser.get(String(user._id)) as any)?.graduationYear,
        id: String(user._id), fullName: user.fullName, email: user.email, roles: assignedRoles(user),
        designation: user.designation, department: user.department ?? (profileByUser.get(String(user._id)) as any)?.department, employeeId: user.employeeId,
        isActive: !!user.isActive, accountStatus: user.accountStatus ?? (user.isActive ? 'ACTIVE' : 'INVITED'),
        emailStatus: user.emailStatus, identityStatus: user.identityStatus, employmentStatus: user.employmentStatus,
        isDemoData: !!user.isDemoData, lastLoginAt: user.lastLoginAt, createdAt: user.createdAt,
        accountSource: user.importJobId || user.source?.importJobId ? 'BULK_IMPORT' : assignedRoles(user).includes(UserRole.RECRUITER) ? 'REGISTRATION' : 'Institutional',
      })),
      total, page, limit,
    };
  }

  async getAdminUserOverview() {
    const recruiterIds = await this.recruiterProfileModel.find({ status: 'PENDING_APPROVAL' }).distinct('recruiterId').exec();
    const [total, active, pendingApprovals, suspended, departments, batches, graduationYears] = await Promise.all([
      this.userModel.countDocuments({}).exec(),
      this.userModel.countDocuments({ isActive: true, accountStatus: { $nin: ['INVITED', 'PENDING_APPROVAL', 'SUSPENDED', 'DEACTIVATED', 'REJECTED'] } }).exec(),
      this.userModel.countDocuments({ $or: [{ accountStatus: 'PENDING_APPROVAL' }, { role: UserRole.RECRUITER, _id: { $in: recruiterIds } }] }).exec(),
      this.userModel.countDocuments({ accountStatus: 'SUSPENDED' }).exec(),
      this.studentProfileModel.distinct('department').exec(),
      this.studentProfileModel.distinct('batch').exec(),
      this.studentProfileModel.distinct('graduationYear').exec(),
    ]);
    return { total, active, pendingApprovals, suspended,
      departments: [...new Set(departments.filter(Boolean))].sort(),
      batches: [...new Set(batches.filter(Boolean))].sort(),
      graduationYears: [...new Set(graduationYears.filter(Boolean))].sort((a: any, b: any) => a - b) };
  }

  async getAdminUserDetails(id: string) {
    const user: any = await this.userModel.findById(id).select('-passwordHash -temporaryPasswordIssuedAt').lean().exec();
    if (!user) throw new NotFoundException('User not found.');
    const userId = String(user._id);
    const roles = assignedRoles(user);
    const [student, recruiter, activity] = await Promise.all([
      roles.includes(UserRole.STUDENT) ? this.studentProfileModel.findOne({ userId }).select('phone registrationNumber department program batch graduationYear').lean().exec() : null,
      roles.includes(UserRole.RECRUITER) ? this.recruiterProfileModel.findOne({ recruiterId: user._id }).select('companyName designation contactPhone status reviewedAt createdAt').lean().exec() : null,
      this.auditLogModel.find({ resourceType: 'USER', resourceId: user._id }).sort({ createdAt: -1 }).limit(20).select('action actorRole success reason createdAt').lean().exec(),
    ]);
    return { id: userId, fullName: user.fullName, email: user.email, roles,
      status: user.accountStatus ?? (user.isActive ? 'ACTIVE' : 'INVITED'), isActive: !!user.isActive,
      phone: student?.phone ?? recruiter?.contactPhone, institutionalId: user.employeeId ?? student?.registrationNumber,
      department: user.department ?? student?.department, designation: user.designation ?? recruiter?.designation,
      program: student?.program, batch: student?.batch, graduationYear: student?.graduationYear,
      companyName: user.companyName ?? recruiter?.companyName, emailStatus: user.emailStatus,
      identityStatus: user.identityStatus, employmentStatus: user.employmentStatus,
      accountSource: user.importJobId || user.source?.importJobId ? 'BULK_IMPORT' : roles.includes(UserRole.RECRUITER) ? 'REGISTRATION' : 'Institutional',
      createdAt: user.createdAt, lastLoginAt: user.lastLoginAt,
      activity: activity.map((entry: any) => ({ action: entry.action, actorRole: entry.actorRole, success: entry.success !== false, reason: entry.reason, createdAt: entry.createdAt })) };
  }

  async exportAdminUsers(query: { search?: string; role?: string; status?: string; department?: string; batch?: string; graduationYear?: string; lastLogin?: string; source?: string; ids?: string }) {
    const filter = await this.adminUserFilter(query);
    if (query.ids) {
      const ids = query.ids.split(',').filter((id) => /^[a-f\d]{24}$/i.test(id));
      filter._id = { $in: ids };
    }
    const rows = await this.userModel.find(filter).select('fullName email role roles designation department employeeId isActive accountStatus lastLoginAt createdAt importJobId source').sort({ createdAt: -1 }).limit(10000).lean().exec();
    const ids = rows.map((user: any) => String(user._id));
    const profiles = ids.length ? await this.studentProfileModel.find({ userId: { $in: ids } }).select('userId registrationNumber department').lean().exec() : [];
    const profileByUser = new Map(profiles.map((profile: any) => [String(profile.userId), profile]));
    return rows.map((user: any) => { const profile: any = profileByUser.get(String(user._id)); return {
      name: user.fullName, email: user.email, institutionalId: user.employeeId ?? profile?.registrationNumber ?? '',
      roles: assignedRoles(user).join(', '), department: user.department ?? profile?.department ?? '',
      status: user.accountStatus ?? (user.isActive ? 'ACTIVE' : 'INVITED'), lastLoginAt: user.lastLoginAt ?? '',
      source: user.importJobId || user.source?.importJobId ? 'BULK_IMPORT' : assignedRoles(user).includes(UserRole.RECRUITER) ? 'REGISTRATION' : 'Institutional' }; });
  }

  async setAdminUserStatus(id: string, status: 'ACTIVE' | 'SUSPENDED', actor: { userId: string; role: string }) {
    if (!['ACTIVE', 'SUSPENDED'].includes(status)) throw new BadRequestException('Unsupported account status.');
    const user = await this.userModel.findById(id).exec();
    if (!user) throw new NotFoundException('User not found.');
    if (String(user._id) === actor.userId && status === 'SUSPENDED') throw new ForbiddenException('You cannot suspend your own account.');
    if (['INVITED', 'PENDING_APPROVAL', 'REJECTED', 'DEACTIVATED'].includes(user.accountStatus ?? '')) {
      throw new ConflictException('Invited, pending, rejected, or deactivated accounts must use their existing account lifecycle workflow.');
    }
    if (assignedRoles(user).includes(UserRole.RECRUITER)) {
      const recruiterProfile = await this.recruiterProfileModel.findOne({ recruiterId: user._id }).select('status').lean().exec();
      if (recruiterProfile && ['PENDING_APPROVAL', 'REJECTED'].includes(recruiterProfile.status)) {
        throw new ConflictException('Pending or rejected recruiter accounts must use the recruiter approval workflow.');
      }
    }
    const hasAdminRole = assignedRoles(user).includes(UserRole.ADMIN);
    if (hasAdminRole && status === 'SUSPENDED' && user.isActive) {
      const activeAdmins = await this.userModel.countDocuments({ isActive: true, $or: [{ role: UserRole.ADMIN }, { roles: UserRole.ADMIN }] }).exec();
      if (activeAdmins <= 1) throw new ConflictException('The last active administrator cannot be suspended.');
    }
    user.isActive = status === 'ACTIVE';
    user.accountStatus = status;
    await user.save();
    await this.audit.logAction({ actorId: actor.userId, actorRole: actor.role, action: status === 'SUSPENDED' ? 'USER_SUSPENDED' : 'USER_REACTIVATED', resourceType: 'USER', resourceId: id, metadata: { status } });
    return { id, isActive: user.isActive, accountStatus: user.accountStatus };
  }

  async createStudent(
    fullName: string,
    email: string,
    passwordHash: string,
  ): Promise<UserDocument> {
    const existing = await this.userModel.findOne({
      email: email.toLowerCase(),
    });
    if (existing) {
      throw new ConflictException('Email already exists');
    }

    const newUser = new this.userModel({
      fullName,
      email: email.toLowerCase(),
      passwordHash,
      role: UserRole.STUDENT,
      isActive: true,
    });

    return newUser.save();
  }

  async createRecruiter(
    fullName: string,
    email: string,
    passwordHash: string,
    companyName: string,
  ): Promise<UserDocument> {
    const normalizedEmail = email.trim().toLowerCase();
    const existing = await this.userModel.findOne({ email: normalizedEmail });
    if (existing) {
      throw new ConflictException('Email already exists');
    }

    const recruiter = new this.userModel({
      fullName: fullName.trim(),
      email: normalizedEmail,
      passwordHash,
      companyName: companyName.trim(),
      role: UserRole.RECRUITER,
      isActive: false,
      accountStatus: 'PENDING_APPROVAL',
    });

    return recruiter.save();
  }

  async findByEmail(email: string): Promise<UserDocument | null> {
    return this.userModel.findOne({ email: email.toLowerCase() });
  }

  async findById(id: string): Promise<UserDocument | null> {
    return this.userModel.findById(id);
  }

  /** Active student recipients; demo accounts are included only in demo mode. */
  async findActiveStudentIds(): Promise<string[]> {
    const filter: Record<string, any> = {
      isActive: true,
      $or: [{ role: UserRole.STUDENT }, { roles: UserRole.STUDENT }],
    };
    if (process.env.DEMO_MODE !== 'true' || process.env.NODE_ENV === 'production') {
      filter.isDemoData = { $ne: true };
    }
    const users = await this.userModel
      .find(filter)
      .select('_id')
      .lean()
      .exec();
    return users.map((u: any) => String(u._id));
  }

  async findActivePlacementReviewerIds(): Promise<string[]> {
    const users = await this.userModel.find({ isActive: true, $or: [
      { role: { $in: [UserRole.PLACEMENT_HEAD, UserRole.ADMIN] } },
      { roles: { $in: [UserRole.PLACEMENT_HEAD, UserRole.ADMIN] } },
    ] }).distinct('_id').exec();
    return users.map(String);
  }

  async updateLastLogin(id: string): Promise<void> {
    await this.userModel.findByIdAndUpdate(id, { lastLoginAt: new Date() });
  }

  /**
   * Sanitizes a user document to ensure sensitive fields like passwordHash are removed
   */
  sanitize(user: UserDocument) {
    const obj = user.toObject();
    delete obj.passwordHash;

    // Map _id to id for the frontend
    const id = obj._id?.toString();
    delete obj._id;
    delete obj.__v;

    return {
      ...obj,
      id,
    };
  }
}
