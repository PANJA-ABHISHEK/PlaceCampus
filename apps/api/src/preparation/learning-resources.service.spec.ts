import { BadRequestException } from '@nestjs/common';
import { LearningResourcesService } from './learning-resources.service.js';

describe('LearningResourcesService', () => {
  const resourceModel: any = {};
  const progressModel: any = {};
  const skillsService: any = { getStudentProfile: vi.fn() };
  const drivesService: any = { findOnePublished: vi.fn() };
  const service = new LearningResourcesService(resourceModel, progressModel, skillsService, drivesService);

  beforeEach(() => vi.clearAllMocks());

  it('uses only permanently verified skills when calculating target-role gaps', async () => {
    skillsService.getStudentProfile.mockResolvedValue({ skills: [
      { skillId: 'skill-java', canonicalName: 'Java', level: 2, verificationStatus: 'VERIFIED' },
      { skillId: 'skill-sql', canonicalName: 'SQL', level: 5, verificationStatus: 'UNVERIFIED' },
    ] });
    drivesService.findOnePublished.mockResolvedValue({
      companyName: 'Example Systems', roleTitle: 'Backend Engineer',
      requirements: { skills: [
        { skillId: 'skill-java', skillName: 'Java', minimumLevel: 3, isOptional: false },
        { skillId: 'skill-sql', skillName: 'SQL', minimumLevel: 2, isOptional: false },
        { skillId: 'skill-docker', skillName: 'Docker', minimumLevel: 1, isOptional: true },
      ] },
    });

    const context = await service['targetContext']('student-1', 'drive-1');
    expect(context.target).toEqual({ driveId: 'drive-1', companyName: 'Example Systems', roleTitle: 'Backend Engineer' });
    expect(context.verifiedSkills).toEqual(['Java']);
    expect(context.missingSkills).toEqual(['Java', 'SQL']);
  });

  it('rejects non-HTTPS and unapproved external resource URLs', () => {
    expect(() => service['validateUrl']('http://leetcode.com/problemset')).toThrow(BadRequestException);
    expect(() => service['validateUrl']('https://untrusted.example/course')).toThrow(BadRequestException);
    expect(() => service['validateUrl']('javascript:alert(1)')).toThrow(BadRequestException);
    expect(() => service['validateUrl']('https://leetcode.com/studyplan/top-interview-150/')).not.toThrow();
  });

  it('stores learning progress without changing verified skills', async () => {
    resourceModel.findOne = vi.fn().mockReturnValue({ select: () => ({ lean: () => ({ exec: vi.fn().mockResolvedValue({ _id: 'resource-1' }) }) }) });
    progressModel.findOne = vi.fn().mockReturnValue({ exec: vi.fn().mockResolvedValue(null) });
    const persisted = { _id: 'progress-1', resourceId: { title: 'SQLBolt' }, status: 'COMPLETED', startedAt: new Date(), completedAt: new Date(), updatedAt: new Date() };
    progressModel.findOneAndUpdate = vi.fn().mockReturnValue({ populate: () => ({ lean: () => ({ exec: vi.fn().mockResolvedValue(persisted) }) }) });

    const result = await service.updateProgress('student-1', 'sqlbolt', 'COMPLETED');
    expect(progressModel.findOneAndUpdate).toHaveBeenCalledWith(
      { studentId: 'student-1', resourceId: 'resource-1' },
      { $set: expect.objectContaining({ status: 'COMPLETED', startedAt: expect.any(Date), completedAt: expect.any(Date) }) },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    );
    expect(result.status).toBe('COMPLETED');
    expect(result.resource).toEqual({ title: 'SQLBolt' });
  });
});
