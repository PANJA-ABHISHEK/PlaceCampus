import { Test, TestingModule } from '@nestjs/testing';
import { AuthService } from './auth.service.js';
import { UsersService } from '../users/users.service.js';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { getModelToken } from '@nestjs/mongoose';
import { RefreshSession } from './schemas/refresh-session.schema.js';
import { PasswordResetToken } from './schemas/password-reset-token.schema.js';
import { PasswordResetRateLimit } from './schemas/password-reset-rate-limit.schema.js';
import { AuthEmailService } from './email.service.js';
import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { AuditService } from '../audit/audit.service.js';
import * as bcrypt from 'bcrypt';
import { RecruiterProfile } from '../recruiter/schemas/recruiter-profile.schema.js';
import { PlacementCompany } from '../placement-operations/schemas/company.schema.js';
import { NotificationsService } from '../notifications/notifications.service.js';

vi.mock('bcrypt', () => ({
  genSalt: vi.fn(),
  hash: vi.fn(),
  compare: vi.fn(),
}));

describe('AuthService', () => {
  let service: AuthService;
  let usersService: Partial<UsersService>;
  let jwtService: Partial<JwtService>;
  let configService: Partial<ConfigService>;
  let refreshModel: any;
  let passwordResetTokenModel: any;
  let passwordResetRateLimitModel: any;
  let emailService: { isConfigured: ReturnType<typeof vi.fn>; sendPasswordReset: ReturnType<typeof vi.fn> };
  let auditService: { logAction: ReturnType<typeof vi.fn> };
  let recruiterProfileModel: any;
  let companyModel: any;
  let notificationsService: any;

  beforeEach(async () => {
    usersService = {
      createStudent: vi.fn(),
      createRecruiter: vi.fn(),
      findByEmail: vi.fn(),
      findById: vi.fn(),
      findActivePlacementReviewerIds: vi.fn(),
      updateLastLogin: vi.fn(),
      sanitize: vi.fn(),
    };

    jwtService = {
      sign: vi.fn().mockReturnValue('access-token'),
    };

    configService = {
      get: vi.fn((key: string, fallback?: unknown) => key === 'JWT_REFRESH_EXPIRES_DAYS' ? 7 : fallback),
    };

    refreshModel = vi.fn().mockImplementation(function (data: any) {
      return {
        ...data,
        id: 'new-session-id',
        save: vi.fn().mockResolvedValue({ id: 'new-session-id' }),
      };
    });
    refreshModel.findOne = vi.fn();
    refreshModel.findById = vi.fn();
    refreshModel.findOneAndUpdate = vi.fn();
    refreshModel.updateMany = vi.fn();
    passwordResetTokenModel = {
      create: vi.fn().mockResolvedValue({}),
      deleteMany: vi.fn().mockReturnValue({ exec: vi.fn().mockResolvedValue({ deletedCount: 0 }) }),
      deleteOne: vi.fn().mockReturnValue({ exec: vi.fn().mockResolvedValue({ deletedCount: 1 }) }),
      findOne: vi.fn().mockReturnValue({ exec: vi.fn().mockResolvedValue(null) }),
      findOneAndUpdate: vi.fn().mockReturnValue({ exec: vi.fn().mockResolvedValue(null) }),
    };
    passwordResetRateLimitModel = {
      findOneAndUpdate: vi.fn().mockReturnValue({ exec: vi.fn().mockResolvedValue({ requests: 1 }) }),
    };
    emailService = { isConfigured: vi.fn().mockReturnValue(true), sendPasswordReset: vi.fn().mockResolvedValue(undefined) };
    auditService = { logAction: vi.fn() };
    recruiterProfileModel = { findOne: vi.fn(), create: vi.fn() };
    companyModel = { findOne: vi.fn(), create: vi.fn() };
    notificationsService = { createForRecipients: vi.fn().mockResolvedValue(1) };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: UsersService, useValue: usersService },
        { provide: JwtService, useValue: jwtService },
        { provide: ConfigService, useValue: configService },
        { provide: AuditService, useValue: auditService },
        { provide: getModelToken(RefreshSession.name), useValue: refreshModel },
        { provide: getModelToken(PasswordResetToken.name), useValue: passwordResetTokenModel },
        { provide: getModelToken(PasswordResetRateLimit.name), useValue: passwordResetRateLimitModel },
        { provide: AuthEmailService, useValue: emailService },
        { provide: getModelToken(RecruiterProfile.name), useValue: recruiterProfileModel },
        { provide: getModelToken(PlacementCompany.name), useValue: companyModel },
        { provide: NotificationsService, useValue: notificationsService },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
  });

  describe('login', () => {
    it('should throw UnauthorizedException for invalid email', async () => {
      vi.spyOn(usersService, 'findByEmail').mockResolvedValue(null);
      await expect(
        service.login({ email: 'test@test.com', password: 'password' }),
      ).rejects.toThrow(UnauthorizedException);
    });

    it('should throw UnauthorizedException for invalid password', async () => {
      vi.spyOn(usersService, 'findByEmail').mockResolvedValue({
        id: '1',
        isActive: true,
        passwordHash: 'hash',
        role: 'student',
      } as any);
      vi.spyOn(bcrypt, 'compare').mockResolvedValue(false as never);
      await expect(
        service.login({ email: 'test@test.com', password: 'wrong' }),
      ).rejects.toThrow(UnauthorizedException);
    });
  });

  describe('recruiter approval gate', () => {
    it('blocks pending recruiters with the Placement Head approval message after verifying their password', async () => {
      vi.spyOn(usersService, 'findByEmail').mockResolvedValue({ id: 'rec-1', _id: 'rec-1', role: 'recruiter', isActive: false, passwordHash: 'hash' } as any);
      vi.mocked(bcrypt.compare).mockResolvedValue(true as never);
      recruiterProfileModel.findOne.mockReturnValue({ select: vi.fn().mockReturnThis(), lean: vi.fn().mockReturnThis(), exec: vi.fn().mockResolvedValue({ status: 'PENDING_APPROVAL' }) });
      await expect(service.login({ email: 'recruiter@example.com', password: 'original' }, undefined, undefined, 'RECRUITER')).rejects.toMatchObject({ message: 'Your account is awaiting approval from the Placement Head.' });
    });

    it('creates a pending recruiter profile and notifies active placement reviewers', async () => {
      const user = { id: 'rec-2', _id: 'rec-2', toObject: () => ({ _id: 'rec-2', fullName: 'Riya Singh', passwordHash: 'secret' }) };
      vi.spyOn(usersService, 'findByEmail').mockResolvedValue(null);
      vi.mocked(bcrypt.genSalt).mockResolvedValue('salt' as never);
      vi.mocked(bcrypt.hash).mockResolvedValue('bcrypt-hash' as never);
      vi.spyOn(usersService, 'createRecruiter').mockResolvedValue(user as any);
      vi.spyOn(usersService, 'findActivePlacementReviewerIds').mockResolvedValue(['head-1']);
      vi.spyOn(usersService, 'sanitize').mockReturnValue({ id: 'rec-2' } as any);
      companyModel.findOne.mockReturnValue({ exec: vi.fn().mockResolvedValue(null) });
      companyModel.create.mockResolvedValue({ _id: 'company-1' });
      recruiterProfileModel.create.mockResolvedValue({});
      const result = await service.registerRecruiter({ fullName: 'Riya Singh', email: 'RIYA@example.com', password: 'Str0ng!Pass', confirmPassword: 'Str0ng!Pass', companyName: 'Northstar', contactPhone: '+1 555 010 1000', companyWebsite: 'https://northstar.example', designation: 'Recruiting Lead', companyAddress: '123 Market St' } as any);
      expect(companyModel.create).toHaveBeenCalledWith(expect.objectContaining({ name: 'Northstar', status: 'INACTIVE' }));
      expect(recruiterProfileModel.create).toHaveBeenCalledWith(expect.objectContaining({ recruiterId: 'rec-2', companyId: 'company-1', status: 'PENDING_APPROVAL' }));
      expect(notificationsService.createForRecipients).toHaveBeenCalledWith(['head-1'], expect.objectContaining({ type: 'RECRUITER_REGISTERED', actionUrl: '/placement-head/recruiters/rec-2' }));
      expect(result.user).toEqual({ id: 'rec-2' });
    });
  });

  describe('login roles', () => {
    const account = (role: string, roles?: string[]) =>
      ({ id: '507f1f77bcf86cd799439011', isActive: true, passwordHash: 'hash', role, roles }) as any;
    const signIn = (audience: 'CAMPUS' | 'RECRUITER' = 'CAMPUS') =>
      service.login({ email: 'a@b.com', password: 'pw' }, undefined, undefined, audience);

    beforeEach(() => {
      vi.spyOn(bcrypt, 'compare').mockResolvedValue(true as never);
    });

    it.each(['student', 'faculty', 'placement_officer', 'placement_head', 'admin'])(
      'signs a single-role %s account straight into its role',
      async (role) => {
        vi.spyOn(usersService, 'findByEmail').mockResolvedValue(account(role));
        const result = await signIn();
        expect(result).toMatchObject({ activeRole: role, roles: [role], requiresRoleSelection: false });
        expect(jwtService.sign).toHaveBeenCalledWith({ sub: '507f1f77bcf86cd799439011', sid: 'new-session-id', role });
      },
    );

    it('asks a multi-role account to choose, with no role in the token', async () => {
      vi.spyOn(usersService, 'findByEmail').mockResolvedValue(account('faculty', ['placement_officer']));
      const result = await signIn();
      expect(result).toMatchObject({ activeRole: null, roles: ['faculty', 'placement_officer'], requiresRoleSelection: true });
      expect(jwtService.sign).toHaveBeenCalledWith({ sub: '507f1f77bcf86cd799439011', sid: 'new-session-id' });
    });

    it('keeps recruiters out of the campus login and campus users out of the recruiter login', async () => {
      vi.spyOn(usersService, 'findByEmail').mockResolvedValue(account('recruiter'));
      await expect(signIn('CAMPUS')).rejects.toThrow(ForbiddenException);
      expect((await signIn('RECRUITER')).activeRole).toBe('recruiter');

      vi.spyOn(usersService, 'findByEmail').mockResolvedValue(account('student'));
      await expect(signIn('RECRUITER')).rejects.toThrow(ForbiddenException);
    });

    it('never lets a recruiter hold campus roles', async () => {
      vi.spyOn(usersService, 'findByEmail').mockResolvedValue(account('recruiter', ['admin']));
      expect((await signIn('RECRUITER')).roles).toEqual(['recruiter']);
    });
  });

  describe('setActiveRole', () => {
    const userId = '507f1f77bcf86cd799439011';
    const sessionId = '507f1f77bcf86cd799439022';
    const liveSession = () => ({
      id: sessionId,
      userId: { toString: () => userId },
      audience: 'CAMPUS',
      expiresAt: new Date(Date.now() + 60_000),
      save: vi.fn(),
    });

    beforeEach(() => {
      vi.spyOn(usersService, 'findById').mockResolvedValue({ id: userId, isActive: true, role: 'faculty', roles: ['placement_officer'] } as any);
    });

    it('rejects a role the user does not hold', async () => {
      await expect(service.setActiveRole(userId, sessionId, 'admin')).rejects.toThrow(ForbiddenException);
    });

    it('rejects a session that belongs to someone else', async () => {
      refreshModel.findById.mockResolvedValue({ ...liveSession(), userId: { toString: () => 'other' } });
      await expect(service.setActiveRole(userId, sessionId, 'faculty')).rejects.toThrow(UnauthorizedException);
    });

    it('rotates the session into the chosen role and audits it', async () => {
      const session = liveSession();
      refreshModel.findById.mockResolvedValue(session);
      const result = await service.setActiveRole(userId, sessionId, 'placement_officer');
      expect(session.save).toHaveBeenCalled();
      expect((session as any).revokedAt).toBeInstanceOf(Date);
      expect(jwtService.sign).toHaveBeenCalledWith({ sub: userId, sid: 'new-session-id', role: 'placement_officer' });
      expect(refreshModel).toHaveBeenCalledWith(expect.objectContaining({ activeRole: 'placement_officer', rotatedFrom: sessionId }));
      expect(auditService.logAction).toHaveBeenCalledWith(expect.objectContaining({ action: 'AUTH_ACTIVE_ROLE_SWITCHED' }));
      expect(result.accessToken).toBe('access-token');
    });
  });

  describe('changePassword', () => {
    const userId = '507f1f77bcf86cd799439011';
    const sessionId = '507f1f77bcf86cd799439022';
    const user = {
      id: userId,
      email: 'faculty@placecampus.local',
      isActive: true,
      role: 'faculty',
      passwordHash: 'old-hash',
      save: vi.fn(),
    };

    beforeEach(() => {
      user.save.mockClear();
      vi.spyOn(usersService, 'findById').mockResolvedValue(user as any);
      vi.spyOn(bcrypt, 'compare').mockResolvedValue(true as never);
      vi.spyOn(bcrypt, 'genSalt').mockResolvedValue('salt' as never);
      vi.spyOn(bcrypt, 'hash').mockResolvedValue('new-hash' as never);
      refreshModel.findById.mockResolvedValue({
        id: sessionId,
        audience: 'CAMPUS',
        activeRole: 'faculty',
      });
    });

    it('rejects an incorrect current password', async () => {
      vi.spyOn(bcrypt, 'compare').mockResolvedValue(false as never);
      await expect(
        service.changePassword(userId, sessionId, 'wrong', 'SecurePassword~2026'),
      ).rejects.toThrow('Your current password is incorrect.');
    });

    it('updates the password, revokes old sessions, and returns a rotated token', async () => {
      const result = await service.changePassword(
        userId,
        sessionId,
        'CurrentPassword!2025',
        'SecurePassword~2026',
      );

      expect(user.passwordHash).toBe('new-hash');
      expect(user.save).toHaveBeenCalled();
      expect(refreshModel.updateMany).toHaveBeenCalledWith(
        { userId: expect.anything(), revokedAt: { $exists: false } },
        { $set: { revokedAt: expect.any(Date) } },
      );
      expect(refreshModel).toHaveBeenCalledWith(
        expect.objectContaining({
          audience: 'CAMPUS',
          activeRole: 'faculty',
          rotatedFrom: sessionId,
        }),
      );
      expect(result).toMatchObject({ accessToken: 'access-token' });
      expect(auditService.logAction).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'AUTH_PASSWORD_CHANGED' }),
      );
    });

    it('rejects a password that fails the strength policy even if the controller is bypassed', async () => {
      await expect(service.changePassword(userId, sessionId, 'CurrentPassword!2025', 'plainpassword1234'))
        .rejects.toThrow('Password must contain an uppercase letter.');
      expect(user.save).not.toHaveBeenCalled();
    });

    it('rejects reuse of the current password', async () => {
      await expect(service.changePassword(userId, sessionId, 'SamePassword!2025', 'SamePassword!2025'))
        .rejects.toThrow('Choose a password different from your current one.');
      expect(user.save).not.toHaveBeenCalled();
    });
  });

  describe('password recovery', () => {
    it('returns the same message for an unknown email and sends no email', async () => {
      vi.spyOn(usersService, 'findByEmail').mockResolvedValue(null);
      const response = await service.requestPasswordReset('missing@example.com', '127.0.0.1');
      expect(response.message).toBe('If an account exists, reset instructions will be sent.');
      expect(emailService.sendPasswordReset).not.toHaveBeenCalled();
      expect(passwordResetTokenModel.create).not.toHaveBeenCalled();
    });

    it('rejects expired or already-used reset tokens', async () => {
      passwordResetTokenModel.findOne.mockReturnValue({ exec: vi.fn().mockResolvedValue(null) });
      await expect(service.resetPassword('expired-token', 'SecurePassword~2026'))
        .rejects.toThrow('This password reset link is invalid or expired. Request a new link.');
      expect(usersService.findById).not.toHaveBeenCalled();
    });

    it('hashes and saves a password, consumes the reset token, and revokes all sessions', async () => {
      const userId = '507f1f77bcf86cd799439011';
      const user = { id: userId, _id: userId, fullName: 'Faculty User', email: 'faculty@placecampus.local', emailStatus: 'VERIFIED', isActive: true, role: 'faculty', passwordHash: 'old-hash', save: vi.fn().mockResolvedValue(undefined) };
      vi.spyOn(usersService, 'findById').mockResolvedValue(user as any);
      vi.spyOn(bcrypt, 'compare').mockResolvedValue(false as never);
      vi.spyOn(bcrypt, 'genSalt').mockResolvedValue('salt' as never);
      vi.spyOn(bcrypt, 'hash').mockResolvedValue('new-hash' as never);
      passwordResetTokenModel.findOne.mockReturnValue({ exec: vi.fn().mockResolvedValue({ _id: 'token-id', userId }) });
      passwordResetTokenModel.findOneAndUpdate.mockReturnValue({ exec: vi.fn().mockResolvedValue({ _id: 'token-id' }) });
      refreshModel.updateMany.mockReturnValue({ exec: vi.fn().mockResolvedValue({ modifiedCount: 2 }) });

      const response = await service.resetPassword('single-use-token', 'SecurePassword~2026');

      expect(user.passwordHash).toBe('new-hash');
      expect(user.save).toHaveBeenCalled();
      expect(passwordResetTokenModel.findOneAndUpdate).toHaveBeenCalledWith(
        expect.objectContaining({ _id: 'token-id', usedAt: null }), expect.anything(), expect.anything(),
      );
      expect(refreshModel.updateMany).toHaveBeenCalledWith(
        { userId: expect.anything(), revokedAt: { $exists: false } }, expect.anything(),
      );
      expect(response.message).toContain('sign in');
    });
  });

  describe('refresh', () => {
    it('should throw if no refresh token', async () => {
      await expect(service.refresh('')).rejects.toThrow(UnauthorizedException);
    });

    it('should throw if token not found', async () => {
      refreshModel.findOne.mockResolvedValue(null);
      await expect(service.refresh('token')).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('should throw if token revoked', async () => {
      refreshModel.findOne.mockResolvedValue({ revokedAt: new Date() });
      await expect(service.refresh('token')).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('should throw if token expired', async () => {
      refreshModel.findOne.mockResolvedValue({
        expiresAt: new Date(Date.now() - 10000),
      });
      await expect(service.refresh('token')).rejects.toThrow(
        UnauthorizedException,
      );
    });
  });

  describe('register', () => {
    it('should successfully register a user', async () => {
      vi.spyOn(bcrypt, 'genSalt').mockResolvedValue('salt' as never);
      vi.spyOn(bcrypt, 'hash').mockResolvedValue('hash' as never);

      const mockUser = { id: '1', email: 'test@test.com', fullName: 'Test' };
      vi.spyOn(usersService, 'createStudent').mockResolvedValue(
        mockUser as any,
      );
      vi.spyOn(usersService, 'sanitize').mockReturnValue(mockUser as any);

      const result = await service.register({
        email: 'test@test.com',
        fullName: 'Test',
        password: 'password',
      });

      expect(result.user).toEqual(mockUser);
    });
  });
});
