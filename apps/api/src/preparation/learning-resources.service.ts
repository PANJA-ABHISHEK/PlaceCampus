import { BadRequestException, Injectable, Logger, NotFoundException, OnModuleInit, Optional } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ConfigService } from '@nestjs/config';
import { Model } from 'mongoose';
import { z } from 'zod';
import { resolveAiProvider } from '../common/ai/ai-provider.config.js';
import { StructuredCompletionClient } from '../common/ai/structured-completion.client.js';
import { DrivesService } from '../drives/drives.service.js';
import { SkillsService } from '../skills/skills.service.js';
import { LearningResource, LearningResourceDocument } from './schemas/learning-resource.schema.js';
import { LearningProgress, LearningProgressDocument } from './schemas/learning-progress.schema.js';
import { LearningResourceQueryDto, UpsertLearningResourceDto } from './dto/learning-resource.dto.js';
import { LEARNING_RESOURCE_CATALOG } from './learning-resource.catalog.js';

const ALLOWED_RESOURCE_HOSTS = [
  'developer.mozilla.org', 'freecodecamp.org', 'leetcode.com', 'geeksforgeeks.org',
  'codeforces.com', 'github.com', 'aws.amazon.com', 'refactoring.guru',
  'postgresql.org', 'sqlbolt.com', 'wisc.edu', 'cloudflare.com', 'python.org',
  'khanacademy.org', 'hackerrank.com', 'react.dev', 'nestjs.com', 'docker.com',
  'roadmap.sh', 'docs.google.com', 'coursera.org', 'edx.org',
];
const clean = (value: string) => value.trim().toLocaleLowerCase();
const explanationSchema = z.object({ explanation: z.string().trim().min(1).max(500) });
const explanationJsonSchema = { type: 'object', properties: { explanation: { type: 'string', minLength: 1, maxLength: 500 } }, required: ['explanation'], additionalProperties: false };

@Injectable()
export class LearningResourcesService implements OnModuleInit {
  private readonly aiClient: StructuredCompletionClient | null;
  private readonly explanationCache = new Map<string, { value: string; expiresAt: number }>();
  constructor(
    @InjectModel(LearningResource.name) private readonly resourceModel: Model<LearningResourceDocument>,
    @InjectModel(LearningProgress.name) private readonly progressModel: Model<LearningProgressDocument>,
    private readonly skillsService: SkillsService,
    private readonly drivesService: DrivesService,
    @Optional() config?: ConfigService,
  ) {
    const provider = config ? resolveAiProvider(config, new Logger(LearningResourcesService.name)) : { enabled: false as const };
    this.aiClient = provider.enabled ? new StructuredCompletionClient({ ...provider, timeoutMs: Math.min(provider.timeoutMs, 8_000), maxRetries: 0 }, { maxOutputTokens: 220 }) : null;
  }

  async onModuleInit() {
    // Seed real publisher-maintained learning pages once, preserving staff edits on later boots.
    await this.resourceModel.bulkWrite(LEARNING_RESOURCE_CATALOG.map((item) => ({
      updateOne: { filter: { slug: item.slug }, update: { $setOnInsert: { ...item, active: true, managedByStaff: false } }, upsert: true },
    })), { ordered: false });
  }

  async list(studentId: string, query: LearningResourceQueryDto) {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 12;
    const filter: Record<string, any> = { active: true };
    if (query.category) filter.category = query.category;
    if (query.difficulty) filter.difficulty = query.difficulty;
    if (query.topic?.trim()) {
      const topic = query.topic.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter.$and = [{ $or: [{ title: { $regex: topic, $options: 'i' } }, { skill: { $regex: topic, $options: 'i' } }, { skillKeywords: { $regex: topic, $options: 'i' } }] }];
    }
    if (query.q?.trim()) {
      const escaped = query.q.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter.$or = [
        { title: { $regex: escaped, $options: 'i' } }, { skill: { $regex: escaped, $options: 'i' } },
        { provider: { $regex: escaped, $options: 'i' } }, { description: { $regex: escaped, $options: 'i' } },
        { skillKeywords: { $regex: escaped, $options: 'i' } },
      ];
    }
    const [resources, total, progress] = await Promise.all([
      this.resourceModel.find(filter).sort({ title: 1 }).skip((page - 1) * pageSize).limit(pageSize).lean().exec(),
      this.resourceModel.countDocuments(filter).exec(),
      this.progressModel.find({ studentId }).lean().exec(),
    ]);
    const progressByResource = new Map(progress.map((entry: any) => [String(entry.resourceId), entry]));
    const contextual = query.driveId ? await this.targetContext(studentId, query.driveId) : await this.targetContext(studentId);
    const withRelevance = resources.map((resource: any) => {
      const score = this.relevance(resource, contextual.missingSkills, contextual.verifiedSkills);
      const state: any = progressByResource.get(String(resource._id));
      return {
        ...resource, id: String(resource._id), _id: undefined,
        progress: state ? { status: state.status, updatedAt: state.updatedAt, driveId: state.driveId } : null,
        relevanceScore: score,
        recommendationReason: this.reason(resource, score, contextual),
      };
    }).sort((a: any, b: any) => b.relevanceScore - a.relevanceScore || a.title.localeCompare(b.title));

    const aiExplanation = await this.contextualExplanation(studentId, contextual, withRelevance.slice(0, 6));
    return {
      items: withRelevance,
      pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) },
      personalization: {
        target: contextual.target,
        verifiedSkills: contextual.verifiedSkills,
        missingSkills: contextual.missingSkills,
        explanation: aiExplanation ?? this.fallbackExplanation(contextual),
        explanationSource: aiExplanation ? 'AI_CONTEXTUAL' : 'RULE_BASED',
        note: contextual.target ? 'Role requirements come from this published placement drive; only permanently verified skills count as met.' : 'Choose a published placement drive to rank resources against its managed role requirements.',
      },
    };
  }

  async getProgress(studentId: string) {
    const entries = await this.progressModel.find({ studentId }).populate('resourceId').sort({ updatedAt: -1 }).lean().exec();
    return entries.filter((entry: any) => entry.resourceId).map((entry: any) => ({
      id: String(entry._id), resource: entry.resourceId, status: entry.status,
      driveId: entry.driveId, startedAt: entry.startedAt, completedAt: entry.completedAt,
      createdAt: entry.createdAt, updatedAt: entry.updatedAt,
    }));
  }

  async adminProgress(page = 1, pageSize = 25) {
    const [entries, total] = await Promise.all([
      this.progressModel.find().populate('resourceId').sort({ updatedAt: -1 }).skip((page - 1) * pageSize).limit(pageSize).lean().exec(),
      this.progressModel.countDocuments().exec(),
    ]);
    return {
      items: entries.filter((entry: any) => entry.resourceId).map((entry: any) => ({
        id: String(entry._id), studentId: String(entry.studentId), resource: { ...entry.resourceId, id: String(entry.resourceId._id), _id: undefined },
        status: entry.status, driveId: entry.driveId, startedAt: entry.startedAt,
        completedAt: entry.completedAt, updatedAt: entry.updatedAt,
      })),
      pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) },
    };
  }

  async adminUsage() {
    const rows = await this.progressModel.aggregate([
      { $group: { _id: { resourceId: '$resourceId', status: '$status' }, count: { $sum: 1 } } },
      { $sort: { '_id.resourceId': 1 } },
    ]).exec();
    return rows.reduce((result: Record<string, { saved: number; inProgress: number; completed: number; total: number }>, row: any) => {
      const id = String(row._id.resourceId);
      result[id] ??= { saved: 0, inProgress: 0, completed: 0, total: 0 };
      result[id].total += row.count;
      if (row._id.status === 'SAVED') result[id].saved = row.count;
      if (row._id.status === 'IN_PROGRESS') result[id].inProgress = row.count;
      if (row._id.status === 'COMPLETED') result[id].completed = row.count;
      return result;
    }, {});
  }

  async updateProgress(studentId: string, slug: string, status: 'SAVED' | 'IN_PROGRESS' | 'COMPLETED', driveId?: string) {
    const resource = await this.resourceModel.findOne({ slug, active: true }).select('_id').lean().exec();
    if (!resource) throw new NotFoundException('Learning resource not found');
    if (driveId) await this.drivesService.findOnePublished(driveId);
    const now = new Date();
    const current = await this.progressModel.findOne({ studentId, resourceId: resource._id }).exec();
    const values: any = { status, driveId };
    if (status === 'IN_PROGRESS') values.startedAt = current?.startedAt ?? now;
    else if (status === 'COMPLETED') {
      values.startedAt = current?.startedAt ?? now;
      values.completedAt = current?.completedAt ?? now;
    } else {
      values.startedAt = undefined;
      values.completedAt = undefined;
    }
    const saved = await this.progressModel.findOneAndUpdate(
      { studentId, resourceId: resource._id }, { $set: values }, { upsert: true, new: true, setDefaultsOnInsert: true },
    ).populate('resourceId').lean().exec();
    return { id: String((saved as any)._id), resource: (saved as any).resourceId, status: (saved as any).status, driveId: (saved as any).driveId, startedAt: (saved as any).startedAt, completedAt: (saved as any).completedAt, updatedAt: (saved as any).updatedAt };
  }

  async adminList() {
    const resources = await this.resourceModel.find().sort({ category: 1, title: 1 }).lean().exec();
    return resources.map((resource: any) => ({ ...resource, id: String(resource._id), _id: undefined }));
  }

  async create(dto: UpsertLearningResourceDto) {
    this.validateUrl(dto.url);
    const slug = this.slug(dto.title);
    const exists = await this.resourceModel.exists({ slug }).exec();
    if (exists) throw new BadRequestException('A resource with a similar title already exists.');
    return this.resourceModel.create({ ...dto, slug, managedByStaff: true, active: dto.active ?? true, skillKeywords: dto.skillKeywords ?? [dto.skill] });
  }

  async update(slug: string, dto: Partial<UpsertLearningResourceDto>) {
    if (dto.url) this.validateUrl(dto.url);
    const updated = await this.resourceModel.findOneAndUpdate({ slug }, { $set: dto }, { new: true, runValidators: true }).exec();
    if (!updated) throw new NotFoundException('Learning resource not found');
    return updated;
  }

  async archive(slug: string) {
    const updated = await this.resourceModel.findOneAndUpdate({ slug }, { $set: { active: false } }, { new: true }).exec();
    if (!updated) throw new NotFoundException('Learning resource not found');
    return { id: String(updated._id), slug: updated.slug, active: false };
  }

  private async targetContext(studentId: string, driveId?: string) {
    const profile: any = await this.skillsService.getStudentProfile(studentId).catch(() => null);
    const verifiedSkills = (profile?.skills ?? []).filter((skill: any) => skill.verificationStatus === 'VERIFIED').map((skill: any) => skill.canonicalName);
    if (!driveId) return { target: undefined, verifiedSkills, missingSkills: [] as string[] };
    const drive: any = await this.drivesService.findOnePublished(driveId);
    const driveSkills = drive.requirements?.skills ?? [];
    const verifiedById = new Map((profile?.skills ?? []).filter((skill: any) => skill.verificationStatus === 'VERIFIED').map((skill: any) => [String(skill.skillId), Number(skill.level)]));
    const missingSkills = driveSkills.filter((required: any) => !required.isOptional && (verifiedById.get(String(required.skillId)) ?? 0) < required.minimumLevel)
      .map((required: any) => required.skillName ?? `Skill ${String(required.skillId)}`);
    return { target: { driveId, companyName: drive.companyName, roleTitle: drive.roleTitle }, verifiedSkills, missingSkills };
  }

  private relevance(resource: any, missingSkills: string[], verifiedSkills: string[]) {
    const terms = [...(resource.skillKeywords ?? []), resource.skill, resource.title].map(clean);
    const gaps = missingSkills.map(clean);
    const verified = verifiedSkills.map(clean);
    const gapScore = gaps.reduce((sum, gap) => sum + (terms.some((term: string) => term.includes(gap) || gap.includes(term)) ? 10 : 0), 0);
    const verifiedScore = verified.reduce((sum, skill) => sum + (terms.some((term: string) => term.includes(skill) || skill.includes(term)) ? 1 : 0), 0);
    return gapScore + verifiedScore;
  }

  private reason(resource: any, score: number, context: { target?: { companyName: string; roleTitle: string }; missingSkills: string[]; verifiedSkills: string[] }) {
    if (context.target && score > 0) {
      const matchedGap = context.missingSkills.find((gap) => [...(resource.skillKeywords ?? []), resource.skill].some((term: string) => clean(term).includes(clean(gap)) || clean(gap).includes(clean(term))));
      if (matchedGap) return `Recommended because ${matchedGap} is a listed requirement for your ${context.target.roleTitle} drive at ${context.target.companyName} and is not covered by your verified skills.`;
      return `Relevant to your ${context.target.roleTitle} drive at ${context.target.companyName}; this is a general learning recommendation, not an official company resource.`;
    }
    if (context.target) return `General ${resource.category.toLocaleLowerCase().replaceAll('_', ' ')} resource. It does not match a listed required skill in this drive.`;
    return context.verifiedSkills.length ? `Related to your verified skill profile; choose a published drive for role-specific ranking.` : 'A general learning resource. Add verified skills and choose a published drive for personalized recommendations.';
  }

  private fallbackExplanation(context: { target?: { companyName: string; roleTitle: string }; missingSkills: string[]; verifiedSkills: string[] }) {
    if (!context.target) return 'Resources are ranked using verified skills where relevant. Select a published drive to compare them with its managed requirements.';
    if (!context.missingSkills.length) return `Your verified profile currently meets the listed skill levels for ${context.target.roleTitle} at ${context.target.companyName}. Explore the general materials to continue learning.`;
    return `For ${context.target.roleTitle} at ${context.target.companyName}, the published drive lists ${context.missingSkills.slice(0, 4).join(', ')} below your verified levels. Related resources are ranked first; completion does not verify a skill.`;
  }

  private async contextualExplanation(studentId: string, context: { target?: { driveId: string; companyName: string; roleTitle: string }; missingSkills: string[]; verifiedSkills: string[] }, resources: any[]) {
    if (!this.aiClient || !context.target) return undefined;
    const cacheKey = JSON.stringify({ studentId, target: context.target, missing: context.missingSkills, verified: context.verifiedSkills, resources: resources.map((resource) => resource.slug) });
    const cached = this.explanationCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) return cached.value;
    const result = await this.aiClient.complete({
      name: 'preparation_recommendation_explanation',
      system: 'Write one concise explanation for a student. Use only the supplied published placement drive requirements, verified skills, and resource titles. Never invent a company requirement, claim an unverified skill, or say a learning resource verifies competency. Say when a resource is general rather than company-provided. Return only the requested JSON.',
      user: JSON.stringify({ targetRole: context.target.roleTitle, company: context.target.companyName, publishedDriveUnmetRequiredSkills: context.missingSkills, permanentlyVerifiedSkills: context.verifiedSkills, recommendedPublicResources: resources.map((resource) => ({ title: resource.title, skill: resource.skill, provider: resource.provider })) }),
      jsonSchema: explanationJsonSchema,
      validator: explanationSchema,
      temperature: 0.2,
    }).catch(() => null);
    const explanation = result?.ok ? result.data.explanation : undefined;
    if (explanation) {
      this.explanationCache.set(cacheKey, { value: explanation, expiresAt: Date.now() + 10 * 60_000 });
      if (this.explanationCache.size > 200) {
        const oldest = this.explanationCache.keys().next().value;
        if (oldest) this.explanationCache.delete(oldest);
      }
    }
    return explanation;
  }

  private validateUrl(value: string) {
    let parsed: URL;
    try { parsed = new URL(value); } catch { throw new BadRequestException('Enter a valid HTTPS resource URL.'); }
    if (parsed.protocol !== 'https:' || !ALLOWED_RESOURCE_HOSTS.some((host) => parsed.hostname === host || parsed.hostname.endsWith(`.${host}`))) {
      throw new BadRequestException('Resource links must use HTTPS and an approved learning provider domain.');
    }
  }

  private slug(value: string) { return value.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 100); }
}
