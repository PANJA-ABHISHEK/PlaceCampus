import { Test, TestingModule } from '@nestjs/testing';
import { SkillNormalizationService } from './skill-normalization.service.js';
import { getModelToken } from '@nestjs/mongoose';
import { Skill } from './schemas/skill.schema.js';
import { SkillEquivalence } from './schemas/skill-equivalence.schema.js';
import { Types } from 'mongoose';

describe('SkillNormalizationService', () => {
  let service: SkillNormalizationService;

  const mockSkillModel = { findOne: vi.fn(), findById: vi.fn(), find: vi.fn() };
  const mockEquivalenceModel = { findOne: vi.fn() };
  const exec = (value: unknown) => ({ exec: vi.fn().mockResolvedValue(value) });
  const candidates = (rows: unknown[]) => {
    const q: any = { select: () => q, lean: () => q, exec: vi.fn().mockResolvedValue(rows) };
    return q;
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SkillNormalizationService,
        { provide: getModelToken(Skill.name), useValue: mockSkillModel },
        {
          provide: getModelToken(SkillEquivalence.name),
          useValue: mockEquivalenceModel,
        },
      ],
    }).compile();

    service = module.get<SkillNormalizationService>(SkillNormalizationService);
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it('should resolve direct canonical match', async () => {
    const skill = { _id: new Types.ObjectId(), normalizedName: 'react' };
    mockSkillModel.findOne.mockReturnValueOnce(exec(skill));
    mockEquivalenceModel.findOne.mockReturnValueOnce(exec(null));

    const result = await service.normalizeSkill(' React ');

    expect(result).toBe(skill);
    expect(mockSkillModel.findOne).toHaveBeenCalledWith({
      normalizedName: 'react',
      active: true,
    });
    expect(mockSkillModel.find).not.toHaveBeenCalled();
  });

  it('should resolve synonym match and ignore false substring matches', async () => {
    const reactId = new Types.ObjectId();
    const skill = { _id: reactId, normalizedName: 'react' };
    mockSkillModel.findOne.mockReturnValueOnce(exec(null));
    mockSkillModel.find.mockReturnValueOnce(
      candidates([
        { _id: new Types.ObjectId(), synonyms: ['ReactJS Native'] },
        { _id: reactId, synonyms: ['React.js', 'ReactJS'] },
      ]),
    );
    mockSkillModel.findById.mockReturnValueOnce(exec(skill));
    mockEquivalenceModel.findOne.mockReturnValueOnce(exec(null));

    const result = await service.normalizeSkill('ReactJS');

    expect(result).toBe(skill);
    expect(mockSkillModel.find).toHaveBeenCalledWith({ active: true });
    expect(mockSkillModel.findById).toHaveBeenCalledWith(reactId);
  });

  it('should resolve explicit equivalence', async () => {
    const aliasSkill = { _id: new Types.ObjectId(), normalizedName: 'reactjs' };
    const canonicalSkill = {
      _id: new Types.ObjectId(),
      normalizedName: 'react',
      active: true,
    };
    mockSkillModel.findOne.mockReturnValueOnce(exec(aliasSkill));
    mockEquivalenceModel.findOne.mockReturnValueOnce(
      exec({
        skillId1: aliasSkill._id,
        skillId2: canonicalSkill._id,
        relationshipType: 'EXACT_ALIAS',
        active: true,
      }),
    );
    mockSkillModel.findById.mockReturnValueOnce(exec(canonicalSkill));

    const result = await service.normalizeSkill('reactjs');

    expect(result).toBe(canonicalSkill);
    expect(mockSkillModel.findById).toHaveBeenCalledWith(canonicalSkill._id);
  });

  it('should return null for unknown skill', async () => {
    mockSkillModel.findOne.mockReturnValueOnce(exec(null));
    mockSkillModel.find.mockReturnValueOnce(
      candidates([{ _id: new Types.ObjectId(), synonyms: ['ReactJS'] }]),
    );

    const result = await service.normalizeSkill('SomeUnknownSkill');

    expect(result).toBeNull();
    expect(mockSkillModel.findById).not.toHaveBeenCalled();
  });
});
