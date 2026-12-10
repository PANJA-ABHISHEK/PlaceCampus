import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { UserRole } from '@placecampus/shared-types';
import { PlacementDrive } from '../drives/schemas/placement-drive.schema.js';
import { User } from '../users/schemas/user.schema.js';
import { AuditService } from '../audit/audit.service.js';
import { AuditLog } from '../audit/schemas/audit-log.schema.js';
import { RecruiterProfile } from '../recruiter/schemas/recruiter-profile.schema.js';
import { CreatePlacementCompanyDto, UpdatePlacementCompanyDto } from './dto/company.dto.js';
import { PlacementCompany, PlacementCompanyDocument } from './schemas/company.schema.js';

const key = (value: string) => value.trim().toLocaleLowerCase();
const escaped = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

@Injectable()
export class PlacementCompaniesService {
  constructor(
    @InjectModel(PlacementCompany.name) private readonly companyModel: Model<PlacementCompanyDocument>,
    @InjectModel(PlacementDrive.name) private readonly driveModel: Model<any>,
    @InjectModel(User.name) private readonly userModel: Model<any>,
    @InjectModel(RecruiterProfile.name) private readonly recruiterProfileModel: Model<any>,
    @InjectModel(AuditLog.name) private readonly auditLogModel: Model<any>,
    private readonly audit: AuditService,
  ) {}

  async list(query: { search?: string; status?: string; industry?: string; sort?: string; page?: string; limit?: string }) {
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(query.limit) || 25));
    const [companies, driveRows, recruiters, industryOptions] = await Promise.all([
      this.companyModel.find(query.status ? { status: query.status } : {}).sort({ name: 1 }).lean().exec(),
      this.driveModel.aggregate([
        { $group: { _id: '$companyName', driveCount: { $sum: 1 }, activeDriveCount: { $sum: { $cond: [{ $eq: ['$status', 'PUBLISHED'] }, 1, 0] } }, lastDriveAt: { $max: '$updatedAt' }, industry: { $first: '$companyIndustry' } } },
      ]).exec(),
      this.recruiterProfileModel.find().populate('recruiterId', 'fullName email companyName isActive accountStatus').lean().exec(),
      this.companyModel.distinct('industry').exec(),
    ]);
    const registered = new Map(companies.map((company: any) => [key(company.name), company]));
    const driveMap = new Map(driveRows.filter((row: any) => row._id).map((row: any) => [key(row._id), row]));
    const recruiterMap = new Map<string, any[]>();
    for (const profile of recruiters as any[]) {
      const user = profile.recruiterId && typeof profile.recruiterId === 'object' ? profile.recruiterId : null;
      const companyKey = profile.companyName ? key(profile.companyName) : user?.companyName ? key(user.companyName) : '';
      if (companyKey) recruiterMap.set(companyKey, [...(recruiterMap.get(companyKey) ?? []), { id: String(user?._id ?? profile.recruiterId), fullName: user?.fullName ?? profile.fullName, email: user?.email ?? profile.workEmail, status: profile.status, accountStatus: user?.accountStatus ?? (user?.isActive ? 'ACTIVE' : 'INACTIVE') }]);
    }
    const names = new Set([...registered.keys(), ...driveMap.keys(), ...recruiterMap.keys()]);
    const items = [...names].map((companyKey) => {
      const stored: any = registered.get(companyKey);
      const drive: any = driveMap.get(companyKey);
      const profileForCompany = (recruiters as any[]).find((profile) => key(profile.companyName ?? profile.recruiterId?.companyName ?? '') === companyKey);
      const name = stored?.name ?? String(drive?._id ?? profileForCompany?.companyName ?? profileForCompany?.recruiterId?.companyName ?? companyKey);
      return {
        ...(stored ? { id: String(stored._id) } : {}),
        name,
        industry: stored?.industry ?? drive?.industry ?? '',
        location: stored?.location ?? '',
        website: stored?.website ?? '',
        logoUrl: stored?.logoUrl ?? '',
        size: stored?.size ?? '',
        contactName: stored?.contactName ?? '',
        contactEmail: stored?.contactEmail ?? '',
        contactPhone: stored?.contactPhone ?? '',
        description: stored?.description ?? '',
        hrContacts: stored?.hrContacts ?? [],
        status: stored?.status ?? 'ACTIVE',
        isRegistered: Boolean(stored),
        driveCount: drive?.driveCount ?? 0,
        activeDriveCount: drive?.activeDriveCount ?? 0,
        lastDriveAt: drive?.lastDriveAt ?? null,
        recruiters: recruiterMap.get(companyKey) ?? [],
      };
    }).filter((company) => {
      const search = query.search?.trim().toLocaleLowerCase();
      return (!search || [company.name, company.industry, company.location, ...company.recruiters.map((item: any) => item.fullName), ...company.recruiters.map((item: any) => item.email)].some((value) => String(value ?? '').toLocaleLowerCase().includes(search)))
        && (!query.status || company.status === query.status)
        && (!query.industry || company.industry === query.industry);
    }).sort((a, b) => query.sort === 'industry' ? a.industry.localeCompare(b.industry) || a.name.localeCompare(b.name) : query.sort === 'recent' ? String(b.lastDriveAt ?? '').localeCompare(String(a.lastDriveAt ?? '')) : a.name.localeCompare(b.name));
    return {
      items: items.slice((page - 1) * limit, page * limit), total: items.length, page, limit, totalPages: Math.max(1, Math.ceil(items.length / limit)),
      industries: (industryOptions as string[]).filter(Boolean).sort((a, b) => a.localeCompare(b)),
      summary: { companyProfiles: companies.length, recruiters: [...recruiterMap.values()].reduce((sum, group) => sum + group.length, 0), drives: driveRows.reduce((sum: number, row: any) => sum + (row.driveCount ?? 0), 0) },
    };
  }

  async create(dto: CreatePlacementCompanyDto, actorId: string) {
    const name = dto.name.trim();
    const websiteDomain = this.domain(dto.website);
    if (await this.companyModel.exists({ $or: [{ name: new RegExp(`^${escaped(name)}$`, 'i') }, ...(websiteDomain ? [{ websiteDomain }, { website: new RegExp(escaped(websiteDomain), 'i') }] : [])] })) throw new ConflictException('A company with this name or website domain already exists');
    try {
      const company = await this.companyModel.create({ ...dto, name, websiteDomain });
      await this.audit.logAction({ actorId, actorRole: UserRole.PLACEMENT_OFFICER, action: 'COMPANY_CREATED', resourceType: 'PlacementCompany', resourceId: String(company._id) });
      return company;
    } catch (error: any) {
      if (error?.code === 11000) throw new ConflictException('A company with this name or website domain already exists');
      throw error;
    }
  }

  async update(id: string, dto: UpdatePlacementCompanyDto, actorId: string) {
    const company = await this.companyModel.findById(id).exec();
    if (!company) throw new NotFoundException('Company not found');
    const previousName = company.name;
    const websiteDomain = dto.website === undefined ? company.websiteDomain : this.domain(dto.website);
    const duplicateQuery: any[] = [];
    if (dto.name && key(dto.name) !== key(previousName)) duplicateQuery.push({ name: new RegExp(`^${escaped(dto.name.trim())}$`, 'i') });
    if (websiteDomain) duplicateQuery.push({ websiteDomain }, { website: new RegExp(escaped(websiteDomain), 'i') });
    if (duplicateQuery.length && await this.companyModel.exists({ _id: { $ne: id }, $or: duplicateQuery })) throw new ConflictException('A company with this name or website domain already exists');
    Object.assign(company, dto, dto.name ? { name: dto.name.trim() } : {}, { websiteDomain });
    const saved = await company.save();
    if (saved.name !== previousName) {
      const match = { companyName: new RegExp(`^${escaped(previousName)}$`, 'i') };
      await Promise.all([
        this.driveModel.updateMany(match, { $set: { companyName: saved.name } }).exec(),
        this.userModel.updateMany({ role: UserRole.RECRUITER, ...match }, { $set: { companyName: saved.name } }).exec(),
        this.recruiterProfileModel.updateMany({ companyId: id }, { $set: { companyName: saved.name } }).exec(),
      ]);
    }
    await this.audit.logAction({ actorId, actorRole: UserRole.PLACEMENT_OFFICER, action: 'COMPANY_UPDATED', resourceType: 'PlacementCompany', resourceId: String(saved._id) });
    return saved;
  }

  async findOne(id: string): Promise<any> {
    const company = await this.companyModel.findById(id).lean().exec();
    if (!company) throw new NotFoundException('Company not found');
    const [drives, recruiterProfiles] = await Promise.all([
      this.driveModel.find({ $or: [{ companyId: id }, { companyName: new RegExp(`^${escaped(company.name)}$`, 'i') }] }).select('companyName roleTitle location package applicationDeadline status updatedAt').sort({ updatedAt: -1 }).lean().exec(),
      this.recruiterProfileModel.find({ companyId: id }).populate('recruiterId', 'fullName email isActive accountStatus createdAt').sort({ createdAt: -1 }).lean().exec(),
    ]);
    const history = await this.auditLogModel.find({ $or: [{ resourceType: 'PlacementCompany', resourceId: id }, { resourceType: 'PlacementCompany', resourceId: company._id }, { driveId: { $in: drives.map((drive: any) => drive._id) } }] }).sort({ createdAt: -1 }).limit(100).populate('actorId', 'fullName').lean().exec();
    const recruiters = recruiterProfiles.map((profile: any) => ({ id: String(profile.recruiterId?._id ?? profile.recruiterId), fullName: profile.recruiterId?.fullName ?? profile.fullName, email: profile.recruiterId?.email ?? profile.workEmail, status: profile.status, accountStatus: profile.recruiterId?.accountStatus ?? (profile.recruiterId?.isActive ? 'ACTIVE' : 'INACTIVE') }));
    return { ...company, id: String(company._id), drives: drives.map((drive: any) => ({ ...drive, id: String(drive._id) })), recruiters, hrContacts: company.hrContacts ?? [], activity: history.map((row: any) => ({ id: String(row._id), action: row.action, resourceType: row.resourceType, actor: row.actorId?.fullName ?? 'System', createdAt: row.createdAt, driveId: row.driveId ? String(row.driveId) : undefined })) };
  }

  private domain(website?: string) {
    if (!website?.trim()) return undefined;
    try { return new URL(website.trim()).hostname.toLocaleLowerCase().replace(/^www\./, ''); }
    catch { return undefined; }
  }
}
