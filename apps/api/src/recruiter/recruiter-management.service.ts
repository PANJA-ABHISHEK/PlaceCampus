import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { NotificationType, UserRole } from '@placecampus/shared-types';
import { User, UserDocument } from '../users/schemas/user.schema.js';
import { RefreshSession, RefreshSessionDocument } from '../auth/schemas/refresh-session.schema.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { AuditService } from '../audit/audit.service.js';
import { PlacementCompany, PlacementCompanyDocument } from '../placement-operations/schemas/company.schema.js';
import { RecruiterProfile, RecruiterProfileDocument } from './schemas/recruiter-profile.schema.js';

@Injectable()
export class RecruiterManagementService {
  constructor(
    @InjectModel(RecruiterProfile.name) private profiles: Model<RecruiterProfileDocument>,
    @InjectModel(User.name) private users: Model<UserDocument>,
    @InjectModel(PlacementCompany.name) private companies: Model<PlacementCompanyDocument>,
    @InjectModel(RefreshSession.name) private sessions: Model<RefreshSessionDocument>,
    private notifications: NotificationsService,
    private audit: AuditService,
  ) {}

  async list(status?: string) {
    if (status && !['PENDING_APPROVAL', 'APPROVED', 'REJECTED', 'SUSPENDED'].includes(status)) throw new BadRequestException('Invalid recruiter status');
    const rows = await this.profiles.find(status ? { status } : {}).sort({ createdAt: -1 }).populate('recruiterId', 'fullName email isActive createdAt').populate('companyId', 'name website location status').lean().exec();
    return rows.map((row: any) => this.public(row));
  }

  async get(id: string) {
    if (!Types.ObjectId.isValid(id)) throw new NotFoundException('Recruiter not found');
    const row = await this.profiles.findOne({ recruiterId: id }).populate('recruiterId', 'fullName email isActive createdAt').populate('companyId', 'name website location status').lean().exec();
    if (!row) throw new NotFoundException('Recruiter not found');
    return this.public(row);
  }

  approve(id: string, actorId: string) { return this.transition(id, actorId, 'APPROVED'); }
  reject(id: string, actorId: string, reason: string) { return this.transition(id, actorId, 'REJECTED', reason); }
  suspend(id: string, actorId: string, reason: string) { return this.transition(id, actorId, 'SUSPENDED', reason); }

  private async transition(id: string, actorId: string, status: 'APPROVED' | 'REJECTED' | 'SUSPENDED', reason?: string) {
    if (!Types.ObjectId.isValid(id)) throw new NotFoundException('Recruiter not found');
    const profile = await this.profiles.findOne({ recruiterId: id }).exec();
    if (!profile) throw new NotFoundException('Recruiter not found');
    if (status === 'APPROVED' && profile.status !== 'PENDING_APPROVAL') throw new ConflictException('Only pending recruiters can be approved');
    if (status === 'REJECTED' && profile.status !== 'PENDING_APPROVAL') throw new ConflictException('Only pending recruiters can be rejected');
    if (status === 'SUSPENDED' && profile.status !== 'APPROVED') throw new ConflictException('Only approved recruiters can be suspended');
    if ((status === 'REJECTED' || status === 'SUSPENDED') && !reason?.trim()) throw new BadRequestException('A reason is required');
    const recruiter = await this.users.findById(id).exec();
    if (!recruiter) throw new NotFoundException('Recruiter account not found');
    const occurredAt = new Date();
    profile.status = status;
    profile.reviewedBy = actorId;
    profile.reviewedAt = occurredAt;
    if (status === 'REJECTED') profile.rejectionReason = reason!.trim();
    profile.approvalHistory.push({ action: status, actorId, reason: reason?.trim(), occurredAt } as any);
    recruiter.isActive = status === 'APPROVED';
    recruiter.accountStatus = status;
    await Promise.all([profile.save(), recruiter.save()]);
    if (status === 'APPROVED') await this.companies.updateOne({ _id: profile.companyId }, { $set: { status: 'ACTIVE' } }).exec();
    else {
      await this.sessions.updateMany({ userId: new Types.ObjectId(id), revokedAt: { $exists: false } }, { $set: { revokedAt: occurredAt } }).exec();
      this.notifications.disconnectUser(id);
    }
    const title = status === 'APPROVED' ? 'Recruiter account approved' : status === 'REJECTED' ? 'Recruiter application rejected' : 'Recruiter account suspended';
    const message = status === 'APPROVED' ? 'Your recruiter account is approved. Sign in to access your company dashboard.' : `${title}.${reason?.trim() ? ` Reason: ${reason.trim()}` : ''}`;
    await this.notifications.createFromEvent({ recipientId: id, type: NotificationType.RECRUITER_STATUS_CHANGED, title, message, actionUrl: '/recruiter/account-status', entityType: 'recruiter', entityId: id, idempotencyKey: `recruiter-status:${id}:${status}:${occurredAt.getTime()}` });
    await this.audit.logAction({ actorId, actorRole: UserRole.PLACEMENT_HEAD, action: `RECRUITER_${status}`, resourceType: 'RecruiterProfile', resourceId: id, reason: reason?.trim(), metadata: { previousStatus: status === 'APPROVED' || status === 'REJECTED' ? 'PENDING_APPROVAL' : 'APPROVED' } });
    return this.get(id);
  }

  private public(row: any) {
    const recruiter = row.recruiterId && typeof row.recruiterId === 'object' ? row.recruiterId : null;
    const company = row.companyId && typeof row.companyId === 'object' ? row.companyId : null;
    return { ...row, id: String(row._id), recruiterId: recruiter ? { id: String(recruiter._id), fullName: recruiter.fullName, email: recruiter.email, isActive: recruiter.isActive, registeredAt: recruiter.createdAt } : String(row.recruiterId), company: company ? { id: String(company._id), name: company.name, website: company.website, location: company.location, status: company.status } : undefined };
  }
}
