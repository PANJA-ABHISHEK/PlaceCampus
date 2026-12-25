import { Test, TestingModule } from '@nestjs/testing';
import {
  ALLOWED_RELEASE_FIELDS,
  RecruiterAccessService,
} from './recruiter-access.service.js';
import { getModelToken } from '@nestjs/mongoose';
import { RecruiterAccessGrant } from './schemas/access-grant.schema.js';
import { AuditService } from '../audit/audit.service.js';
import { DrivesService } from '../drives/drives.service.js';
import { UsersService } from '../users/users.service.js';
import { vi } from 'vitest';
import { RecruiterProfile } from '../recruiter/schemas/recruiter-profile.schema.js';

class MockRecruiterAccessGrantModel {
  static findOne = vi.fn();
  static findById = vi.fn();
  static find = vi.fn();
  save = vi.fn();

  constructor(data: Record<string, unknown>) {
    Object.assign(this, data);
  }
}

describe('RecruiterAccessService', () => {
  let service: RecruiterAccessService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RecruiterAccessService,
        {
          provide: getModelToken(RecruiterAccessGrant.name),
          useValue: MockRecruiterAccessGrantModel,
        },
        { provide: AuditService, useValue: { logAction: vi.fn() } },
        { provide: DrivesService, useValue: { findOne: vi.fn() } },
        { provide: UsersService, useValue: { findById: vi.fn() } },
        { provide: getModelToken(RecruiterProfile.name), useValue: { findOne: vi.fn() } },
      ],
    }).compile();

    service = module.get<RecruiterAccessService>(RecruiterAccessService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('never allows recruiters to receive student readiness scores', () => {
    expect(ALLOWED_RELEASE_FIELDS).not.toContain('readinessScore');
  });

  describe('getActiveGrant', () => {
    const profileLookup = (companyId: string | null) => ({ select: () => ({ lean: () => ({ exec: async () => (companyId ? { companyId } : null) }) }) });
    let users: { findById: ReturnType<typeof vi.fn> };
    let drives: { findOne: ReturnType<typeof vi.fn> };
    let profiles: { findOne: ReturnType<typeof vi.fn> };

    beforeEach(async () => {
      users = { findById: vi.fn() };
      drives = { findOne: vi.fn().mockResolvedValue({ companyId: 'company-1' }) };
      profiles = { findOne: vi.fn() };
      MockRecruiterAccessGrantModel.findOne = vi.fn().mockResolvedValue({ id: 'grant-1' });
      const module = await Test.createTestingModule({
        providers: [
          RecruiterAccessService,
          { provide: getModelToken(RecruiterAccessGrant.name), useValue: MockRecruiterAccessGrantModel },
          { provide: AuditService, useValue: { logAction: vi.fn() } },
          { provide: DrivesService, useValue: drives },
          { provide: UsersService, useValue: users },
          { provide: getModelToken(RecruiterProfile.name), useValue: profiles },
        ],
      }).compile();
      service = module.get(RecruiterAccessService);
    });

    it('lets a demo recruiter use a real grant on a drive of their own approved company', async () => {
      users.findById.mockResolvedValue({ isDemoData: true });
      profiles.findOne.mockReturnValue(profileLookup('company-1'));
      await expect(service.getActiveGrant('drive-1', 'recruiter-1')).resolves.toEqual({ id: 'grant-1' });
      expect(MockRecruiterAccessGrantModel.findOne.mock.calls[0][0]).not.toHaveProperty('isDemoData');
    });

    it('keeps a demo recruiter limited to demo grants on other companies\u2019 drives', async () => {
      users.findById.mockResolvedValue({ isDemoData: true });
      profiles.findOne.mockReturnValue(profileLookup('company-2'));
      await service.getActiveGrant('drive-1', 'recruiter-1');
      expect(MockRecruiterAccessGrantModel.findOne.mock.calls[0][0]).toMatchObject({ isDemoData: true });
    });

    it('denies a real recruiter access to another company\u2019s drive', async () => {
      users.findById.mockResolvedValue({ isDemoData: false });
      profiles.findOne.mockReturnValue(profileLookup('company-2'));
      await expect(service.getActiveGrant('drive-1', 'recruiter-1')).resolves.toBeNull();
      expect(MockRecruiterAccessGrantModel.findOne).not.toHaveBeenCalled();
    });
  });
});
