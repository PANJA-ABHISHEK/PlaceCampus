import {
  Injectable,
  UnauthorizedException,
  ForbiddenException,
  BadRequestException,
  ServiceUnavailableException,
  ConflictException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import * as bcrypt from 'bcrypt';
import { NotificationType, UserRole } from '@placecampus/shared-types';
import { UsersService, assignedRoles } from '../users/users.service.js';
import { UserDocument } from '../users/schemas/user.schema.js';
import { AuditService } from '../audit/audit.service.js';
import { RecruiterRegisterDto, RegisterDto, LoginDto } from './dto/auth.dto.js';
import {
  RefreshSession,
  RefreshSessionDocument,
} from './schemas/refresh-session.schema.js';
import * as crypto from 'crypto';
import { PasswordResetToken, PasswordResetTokenDocument } from './schemas/password-reset-token.schema.js';
import { PasswordResetRateLimit, PasswordResetRateLimitDocument } from './schemas/password-reset-rate-limit.schema.js';
import { AuthEmailService } from './email.service.js';
import { RecruiterProfile, RecruiterProfileDocument } from '../recruiter/schemas/recruiter-profile.schema.js';
import { PlacementCompany, PlacementCompanyDocument } from '../placement-operations/schemas/company.schema.js';
import { NotificationsService } from '../notifications/notifications.service.js';

export type AuthAudience = 'CAMPUS' | 'RECRUITER';

/** Same message for unknown email, wrong password and inactive accounts. */
const INVALID_CREDENTIALS = 'Email or password is incorrect';

@Injectable()
export class AuthService {
  constructor(
    private usersService: UsersService,
    private jwtService: JwtService,
    private configService: ConfigService,
    private auditService: AuditService,
    @InjectModel(RefreshSession.name)
    private refreshSessionModel: Model<RefreshSessionDocument>,
    @InjectModel(PasswordResetToken.name)
    private passwordResetTokenModel: Model<PasswordResetTokenDocument>,
    @InjectModel(PasswordResetRateLimit.name)
    private passwordResetRateLimitModel: Model<PasswordResetRateLimitDocument>,
    private emailService: AuthEmailService,
    @InjectModel(RecruiterProfile.name) private recruiterProfileModel: Model<RecruiterProfileDocument>,
    @InjectModel(PlacementCompany.name) private companyModel: Model<PlacementCompanyDocument>,
    private notifications: NotificationsService,
  ) {}

  async register(registerDto: RegisterDto) {
    const salt = await bcrypt.genSalt();
    const passwordHash = await bcrypt.hash(registerDto.password, salt);

    const user = await this.usersService.createStudent(
      registerDto.fullName,
      registerDto.email,
      passwordHash,
    );

    return {
      message: 'Registration successful',
      user: this.usersService.sanitize(user),
    };
  }

  async registerRecruiter(registerDto: RecruiterRegisterDto) {
    if (registerDto.password !== registerDto.confirmPassword) throw new BadRequestException('Passwords do not match.');
    const email = registerDto.email.trim().toLowerCase();
    if (await this.usersService.findByEmail(email)) throw new ConflictException('Email already exists');
    const salt = await bcrypt.genSalt();
    const passwordHash = await bcrypt.hash(registerDto.password, salt);
    const user = await this.usersService.createRecruiter(
      registerDto.fullName,
      email,
      passwordHash,
      registerDto.companyName,
    );

    const companyName = registerDto.companyName.trim();
    const escapedCompanyName = companyName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    let company = await this.companyModel.findOne({ name: new RegExp(`^${escapedCompanyName}$`, 'i') }).exec();
    if (!company) {
      try {
        company = await this.companyModel.create({ name: companyName, website: registerDto.companyWebsite, location: registerDto.companyAddress?.trim(), contactName: registerDto.fullName.trim(), contactEmail: email, contactPhone: registerDto.contactPhone.trim(), status: 'INACTIVE' });
      } catch (error: any) {
        if (error?.code !== 11000) throw error;
        company = await this.companyModel.findOne({ name: companyName }).exec();
      }
    }
    if (!company) throw new BadRequestException('Company profile could not be associated. Please try again.');
    await this.recruiterProfileModel.create({
      recruiterId: user._id, companyId: company._id, companyName, fullName: registerDto.fullName.trim(), workEmail: email,
      contactPhone: registerDto.contactPhone.trim(), designation: registerDto.designation.trim(), companyWebsite: registerDto.companyWebsite,
      companyAddress: registerDto.companyAddress?.trim(), verificationDetails: registerDto.verificationDetails?.trim(), status: 'PENDING_APPROVAL',
      approvalHistory: [{ action: 'REGISTERED', occurredAt: new Date() }],
    });
    const placementHeads = await this.usersService.findActivePlacementReviewerIds();
    await this.notifications.createForRecipients(placementHeads, {
      type: NotificationType.RECRUITER_REGISTERED, title: 'New recruiter registration',
      message: `${registerDto.fullName.trim()} from ${companyName} (${email}) is awaiting approval.`,
      actionUrl: `/placement-head/recruiters/${user.id}`, entityType: 'recruiter', entityId: user.id,
      idempotencyKeyPrefix: `recruiter-registered:${user.id}`,
    });
    await this.auditService.logAction({ actorId: user.id, actorRole: UserRole.RECRUITER, action: 'RECRUITER_REGISTERED', resourceType: 'RecruiterProfile', resourceId: user.id, metadata: { companyId: String(company._id) } });

    return {
      message: 'Registration received. Your account is awaiting approval from the Placement Head.',
      user: this.usersService.sanitize(user),
    };
  }

  /**
   * Campus and recruiter logins are separate endpoints. The role always comes
   * from the account's role assignments, never from the request.
   */
  async login(
    loginDto: LoginDto,
    ip?: string,
    userAgent?: string,
    audience: AuthAudience = 'CAMPUS',
  ) {
    const user = await this.usersService.findByEmail(loginDto.email);

    if (!user) {
      throw new UnauthorizedException(INVALID_CREDENTIALS);
    }

    const isMatch = await bcrypt.compare(loginDto.password, user.passwordHash);

    if (!isMatch) {
      throw new UnauthorizedException(INVALID_CREDENTIALS);
    }

    if (user.role === UserRole.RECRUITER && !user.isActive) {
      const profile = await this.recruiterProfileModel.findOne({ recruiterId: user._id }).select('status rejectionReason').lean().exec();
      if (profile?.status === 'PENDING_APPROVAL' || !profile) throw new ForbiddenException('Your account is awaiting approval from the Placement Head.');
      if (profile.status === 'REJECTED') throw new ForbiddenException(`Your recruiter application was rejected${profile.rejectionReason ? `: ${profile.rejectionReason}` : '.'} Contact the Placement Head for next steps.`);
      if (profile.status === 'SUSPENDED') throw new ForbiddenException('Your recruiter account is suspended. Contact the Placement Head for assistance.');
    }
    if (!user.isActive) throw new UnauthorizedException(INVALID_CREDENTIALS);

    // The password is already proven, so naming the right sign-in page leaks nothing.
    const isRecruiter = user.role === UserRole.RECRUITER;
    if (audience === 'CAMPUS' && isRecruiter) {
      throw new ForbiddenException(
        'This is a recruiter account. Please sign in through Recruiter access.',
      );
    }
    if (audience === 'RECRUITER' && !isRecruiter) {
      throw new ForbiddenException(
        'This is a campus account. Please sign in through the campus login.',
      );
    }

    await this.usersService.updateLastLogin(user.id);

    const roles = assignedRoles(user);
    const activeRole = roles.length === 1 ? roles[0] : undefined;
    const tokens = await this.generateAuthResponse(user.id, {
      audience,
      activeRole,
      mustChangePassword: !!user.mustChangePassword,
    });

    return {
      ...tokens,
      user: this.usersService.sanitize(user),
      roles,
      activeRole: activeRole ?? null,
      requiresRoleSelection: !activeRole,
      mustChangePassword: !!user.mustChangePassword,
    };
  }

  async refresh(refreshToken: string) {
    if (!refreshToken) {
      throw new UnauthorizedException('Refresh token is required');
    }

    const tokenHash = crypto
      .createHash('sha256')
      .update(refreshToken)
      .digest('hex');
    const session = await this.refreshSessionModel.findOne({ tokenHash });

    if (!session) {
      throw new UnauthorizedException('Invalid refresh token');
    }

    if (session.revokedAt) {
      // Possible token reuse attack - we could optionally revoke ALL sessions for this user here
      throw new UnauthorizedException('Session has been revoked');
    }

    if (new Date() > session.expiresAt) {
      throw new UnauthorizedException('Refresh token expired');
    }

    // Revoke the old session
    session.revokedAt = new Date();
    await session.save();

    const user = await this.usersService.findById(session.userId.toString());
    if (!user || !user.isActive) {
      throw new UnauthorizedException('User no longer active');
    }

    return this.generateAuthResponse(user.id, {
      audience: session.audience ?? 'CAMPUS',
      activeRole: this.resolveActiveRole(user, session.activeRole),
      rotatedFrom: session.id,
      mustChangePassword: !!user.mustChangePassword,
    });
  }

  /**
   * Switches a multi-role user's session to another of their own role
   * assignments. The current session is rotated so the old role's tokens die.
   */
  async setActiveRole(userId: string, sessionId: string | undefined, role: UserRole) {
    const user = await this.usersService.findById(userId);
    if (!user || !user.isActive) {
      throw new UnauthorizedException('User no longer active');
    }
    if (!assignedRoles(user).includes(role)) {
      throw new ForbiddenException('You do not hold this role.');
    }

    const session =
      sessionId && Types.ObjectId.isValid(sessionId)
        ? await this.refreshSessionModel.findById(sessionId)
        : null;
    if (
      !session ||
      session.userId.toString() !== user.id ||
      session.revokedAt ||
      new Date() > session.expiresAt
    ) {
      throw new UnauthorizedException('Session expired. Please sign in again.');
    }

    session.revokedAt = new Date();
    await session.save();

    await this.auditService.logAction({
      actorId: user.id,
      actorRole: role,
      action: 'AUTH_ACTIVE_ROLE_SWITCHED',
      resourceType: 'USER',
      resourceId: user.id,
      metadata: { from: session.activeRole ?? null, to: role },
    });

    return this.generateAuthResponse(user.id, {
      audience: session.audience ?? 'CAMPUS',
      activeRole: role,
      rotatedFrom: session.id,
      mustChangePassword: !!user.mustChangePassword,
    });
  }

  /**
   * Replaces the caller's password (required after a temporary password).
   * Other sessions are revoked; the current one is rotated with fresh tokens.
   */
  async changePassword(userId: string, sessionId: string | undefined, currentPassword: string, newPassword: string) {
    const user = await this.usersService.findById(userId);
    if (!user || !user.isActive) throw new UnauthorizedException('User no longer active');
    const matches = await bcrypt.compare(currentPassword, user.passwordHash).catch(() => false);
    if (!matches) throw new BadRequestException('Your current password is incorrect.');
    if (newPassword === currentPassword) throw new BadRequestException('Choose a password different from your current one.');
    this.validateNewPassword(newPassword, user.email);

    user.passwordHash = await bcrypt.hash(newPassword, await bcrypt.genSalt());
    user.mustChangePassword = false;
    user.temporaryPasswordIssuedAt = undefined;
    await user.save();

    const session = sessionId && Types.ObjectId.isValid(sessionId) ? await this.refreshSessionModel.findById(sessionId) : null;
    await this.refreshSessionModel.updateMany(
      { userId: new Types.ObjectId(userId), revokedAt: { $exists: false } },
      { $set: { revokedAt: new Date() } },
    );
    await this.auditService.logAction({
      actorId: userId, actorRole: user.role, action: 'AUTH_PASSWORD_CHANGED', resourceType: 'USER', resourceId: userId,
    });
    return this.generateAuthResponse(userId, {
      audience: session?.audience ?? 'CAMPUS',
      activeRole: this.resolveActiveRole(user, session?.activeRole),
      rotatedFrom: session?.id,
      mustChangePassword: false,
    });
  }

  async requestPasswordReset(email: string, requesterIp: string) {
    const normalizedEmail = email.trim().toLowerCase();
    const allowed = await this.allowPasswordResetRequest(normalizedEmail, requesterIp || 'unknown');
    if (!allowed) return { message: 'If an account exists, reset instructions will be sent.' };
    if (!this.emailService.isConfigured()) {
      throw new ServiceUnavailableException('Password recovery is temporarily unavailable. Please try again later.');
    }

    const user = await this.usersService.findByEmail(normalizedEmail);
    if (!user || !user.isActive || user.emailStatus !== 'VERIFIED') {
      return { message: 'If an account exists, reset instructions will be sent.' };
    }

    const token = crypto.randomBytes(32).toString('base64url');
    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
    await this.passwordResetTokenModel.deleteMany({ userId: user._id }).exec();
    await this.passwordResetTokenModel.create({
      userId: user._id,
      tokenHash,
      expiresAt: new Date(Date.now() + 30 * 60 * 1000),
      usedAt: null,
    });

    const frontendUrl = this.configService.get<string>('FRONTEND_URL', 'http://localhost:3000');
    const resetUrl = new URL('/reset-password', frontendUrl);
    // URL fragments are not sent to web servers or included in HTTP access logs.
    resetUrl.hash = new URLSearchParams({ token }).toString();
    try {
      await this.emailService.sendPasswordReset(user.email, user.fullName, resetUrl.toString());
    } catch {
      await this.passwordResetTokenModel.deleteOne({ tokenHash }).exec();
      throw new ServiceUnavailableException('Password recovery is temporarily unavailable. Please try again later.');
    }
    return { message: 'If an account exists, reset instructions will be sent.' };
  }

  async resetPassword(token: string, newPassword: string) {
    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
    const reset = await this.passwordResetTokenModel.findOne({ tokenHash, expiresAt: { $gt: new Date() }, usedAt: null }).exec();
    if (!reset) throw new BadRequestException('This password reset link is invalid or expired. Request a new link.');

    const user = await this.usersService.findById(String(reset.userId));
    if (!user || !user.isActive || user.emailStatus !== 'VERIFIED') {
      throw new BadRequestException('This password reset link is invalid or expired. Request a new link.');
    }
    this.validateNewPassword(newPassword, user.email);
    if (await bcrypt.compare(newPassword, user.passwordHash).catch(() => false)) {
      throw new BadRequestException('Choose a password different from your current password.');
    }

    // Atomically consume after validation so a typo or weak password does not burn the link.
    const consumed = await this.passwordResetTokenModel.findOneAndUpdate(
      { _id: reset._id, expiresAt: { $gt: new Date() }, usedAt: null },
      { $set: { usedAt: new Date() } },
      { new: true },
    ).exec();
    if (!consumed) throw new BadRequestException('This password reset link is invalid or expired. Request a new link.');

    user.passwordHash = await bcrypt.hash(newPassword, await bcrypt.genSalt());
    user.mustChangePassword = false;
    user.temporaryPasswordIssuedAt = undefined;
    await user.save();
    await Promise.all([
      this.refreshSessionModel.updateMany(
        { userId: new Types.ObjectId(user.id), revokedAt: { $exists: false } },
        { $set: { revokedAt: new Date() } },
      ).exec(),
      this.passwordResetTokenModel.deleteMany({ userId: user._id }).exec(),
      this.auditService.logAction({ actorId: user.id, actorRole: user.role, action: 'AUTH_PASSWORD_RESET', resourceType: 'USER', resourceId: user.id }),
    ]);
    return { message: 'Password reset successfully. You can now sign in with your new password.' };
  }

  private validateNewPassword(password: string, email: string) {
    if (password.length < 12 || password.length > 128) throw new BadRequestException('Choose a password between 12 and 128 characters.');
    if (!/[A-Z]/.test(password)) throw new BadRequestException('Password must contain an uppercase letter.');
    if (!/[a-z]/.test(password)) throw new BadRequestException('Password must contain a lowercase letter.');
    if (!/[0-9]/.test(password)) throw new BadRequestException('Password must contain a number.');
    if (!/[^A-Za-z0-9]/.test(password)) throw new BadRequestException('Password must contain a special character.');
    const emailName = email.split('@')[0]?.toLowerCase();
    if (emailName && password.toLowerCase().includes(emailName)) throw new BadRequestException('Your password must not contain the name part of your email address.');
  }

  private async allowPasswordResetRequest(email: string, requesterIp: string) {
    const secret = this.configService.get<string>('JWT_SECRET', 'development-reset-rate-key');
    const emailKey = crypto.createHmac('sha256', secret).update(`email:${email}`).digest('hex');
    const ipKey = crypto.createHmac('sha256', secret).update(`ip:${requesterIp}`).digest('hex');
    const emailAllowed = await this.consumeResetLimit(emailKey);
    const ipAllowed = await this.consumeResetLimit(ipKey);
    return emailAllowed && ipAllowed;
  }

  private async consumeResetLimit(key: string) {
    const now = new Date();
    const active = await this.passwordResetRateLimitModel.findOneAndUpdate(
      { _id: key, windowEndsAt: { $gt: now }, requests: { $lt: 5 } },
      { $inc: { requests: 1 } },
      { new: true },
    ).exec();
    if (active) return true;

    try {
      const reset = await this.passwordResetRateLimitModel.findOneAndUpdate(
        { _id: key, $or: [{ windowEndsAt: { $lte: now } }, { windowEndsAt: { $exists: false } }] },
        { $set: { requests: 1, windowEndsAt: new Date(now.getTime() + 15 * 60 * 1000) } },
        { new: true, upsert: true },
      ).exec();
      return Boolean(reset);
    } catch (error: any) {
      if (error?.code === 11000) return false;
      throw error;
    }
  }

  /** Role state of the current access token, for `/auth/me`. */
  describeRoles(user: UserDocument, tokenRole?: string) {
    const roles = assignedRoles(user);
    const activeRole = this.resolveActiveRole(user, tokenRole) ?? null;
    return { roles, activeRole, requiresRoleSelection: !activeRole };
  }

  async logout(refreshToken: string) {
    if (!refreshToken) return;

    const tokenHash = crypto
      .createHash('sha256')
      .update(refreshToken)
      .digest('hex');
    await this.refreshSessionModel.findOneAndUpdate(
      { tokenHash },
      { revokedAt: new Date() },
    );
  }

  /**
   * Single-role users always act as that role (this also covers sessions
   * created before role selection existed). Multi-role users keep their chosen
   * role only while they still hold it.
   */
  private resolveActiveRole(user: UserDocument, requested?: string) {
    const roles = assignedRoles(user);
    if (roles.length === 1) return roles[0];
    return roles.find((role) => role === requested);
  }

  private async generateAuthResponse(
    userId: string,
    options: {
      audience: AuthAudience;
      activeRole?: UserRole;
      rotatedFrom?: string;
      mustChangePassword?: boolean;
    },
  ) {
    // Generate random refresh token
    const refreshToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = crypto
      .createHash('sha256')
      .update(refreshToken)
      .digest('hex');

    const expiresInDays = this.configService.get<number>(
      'JWT_REFRESH_EXPIRES_DAYS',
      7,
    );
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + expiresInDays);

    const newSession = new this.refreshSessionModel({
      userId: new Types.ObjectId(userId),
      tokenHash,
      expiresAt,
      rotatedFrom: options.rotatedFrom,
      audience: options.audience,
      activeRole: options.activeRole,
    });

    await newSession.save();

    // No role claim until a multi-role user picks one, so RBAC denies everything.
    const payload: Record<string, unknown> = { sub: userId, sid: newSession.id };
    if (options.activeRole) payload.role = options.activeRole;
    // Temporary password: the API refuses everything except changing it.
    if (options.mustChangePassword) payload.pwc = true;
    const accessToken = this.jwtService.sign(payload);

    return {
      accessToken,
      refreshToken, // This will be sent as httpOnly cookie in the controller
    };
  }
}
