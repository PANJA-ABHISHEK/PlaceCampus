import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { UserRole } from '@placecampus/shared-types';
import { PlacementDrive } from '../drives/schemas/placement-drive.schema.js';
import { User } from '../users/schemas/user.schema.js';
import { AuditService } from '../audit/audit.service.js';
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
    private readonly audit: AuditService,
  ) {}

  async list(query: { search?: string; status?: string; page?: string; limit?: string }) {
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(query.limit) || 25));
    const [companies, driveRows, recruiters] = await Promise.all([
      this.companyModel.find(query.status ? { status: query.status } : {}).sort({ name: 1 }).lean().exec(),
      this.driveModel.aggregate([
        { $group: { _id: '$companyName', driveCount: { $sum: 1 }, activeDriveCount: { $sum: { $cond: [{ $eq: ['$status', 'PUBLISHED'] }, 1, 0] } }, lastDriveAt: { $max: '$updatedAt' }, industry: { $first: '$companyIndustry' } } },
      ]).exec(),
      this.userModel.find({ role: UserRole.RECRUITER, isActive: true }).select('fullName email companyName').lean().exec(),
    ]);
    const registered = new Map(companies.map((company: any) => [key(company.name), company]));
    const driveMap = new Map(driveRows.filter((row: any) => row._id).map((row: any) => [key(row._id), row]));
    const recruiterMap = new Map<string, any[]>();
    for (const recruiter of recruiters as any[]) {
      const companyKey = recruiter.companyName ? key(recruiter.companyName) : '';
      if (companyKey) recruiterMap.set(companyKey, [...(recruiterMap.get(companyKey) ?? []), { id: String(recruiter._id), fullName: recruiter.fullName, email: recruiter.email }]);
    }
    const names = new Set([...registered.keys(), ...driveMap.keys(), ...recruiterMap.keys()]);
    const items = [...names].map((companyKey) => {
      const stored: any = registered.get(companyKey);
      const drive: any = driveMap.get(companyKey);
      const name = stored?.name ?? String(drive?._id ?? recruiters.find((item: any) => key(item.companyName ?? '') === companyKey)?.companyName ?? companyKey);
      return {
        ...(stored ? { id: String(stored._id) } : {}),
        name,
        industry: stored?.industry ?? drive?.industry ?? '',
        location: stored?.location ?? '',
        website: stored?.website ?? '',
        contactName: stored?.contactName ?? '',
        contactEmail: stored?.contactEmail ?? '',
        contactPhone: stored?.contactPhone ?? '',
        description: stored?.description ?? '',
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
        && (!query.status || company.status === query.status);
    }).sort((a, b) => a.name.localeCompare(b.name));
    return { items: items.slice((page - 1) * limit, page * limit), total: items.length, page, limit, totalPages: Math.max(1, Math.ceil(items.length / limit)) };
  }

  async create(dto: CreatePlacementCompanyDto, actorId: string) {
    const name = dto.name.trim();
    if (await this.companyModel.exists({ name: new RegExp(`^${escaped(name)}$`, 'i') })) throw new ConflictException('A company with this name already exists');
    try {
      const company = await this.companyModel.create({ ...dto, name });
      await this.audit.logAction({ actorId, actorRole: UserRole.PLACEMENT_OFFICER, action: 'COMPANY_CREATED', resourceType: 'PlacementCompany', resourceId: String(company._id) });
      return company;
    } catch (error: any) {
      if (error?.code === 11000) throw new ConflictException('A company with this name already exists');
      throw error;
    }
  }

  async update(id: string, dto: UpdatePlacementCompanyDto, actorId: string) {
    const company = await this.companyModel.findById(id).exec();
    if (!company) throw new NotFoundException('Company not found');
    const previousName = company.name;
    if (dto.name && key(dto.name) !== key(previousName) && await this.companyModel.exists({ _id: { $ne: id }, name: new RegExp(`^${escaped(dto.name.trim())}$`, 'i') })) throw new ConflictException('A company with this name already exists');
    Object.assign(company, dto, dto.name ? { name: dto.name.trim() } : {});
    const saved = await company.save();
    if (saved.name !== previousName) {
      const match = { companyName: new RegExp(`^${escaped(previousName)}$`, 'i') };
      await Promise.all([
        this.driveModel.updateMany(match, { $set: { companyName: saved.name } }).exec(),
        this.userModel.updateMany({ role: UserRole.RECRUITER, ...match }, { $set: { companyName: saved.name } }).exec(),
      ]);
    }
    await this.audit.logAction({ actorId, actorRole: UserRole.PLACEMENT_OFFICER, action: 'COMPANY_UPDATED', resourceType: 'PlacementCompany', resourceId: String(saved._id) });
    return saved;
  }

  async findOne(id: string): Promise<any> {
    const company = await this.companyModel.findById(id).lean().exec();
    if (!company) throw new NotFoundException('Company not found');
    const [drives, recruiters] = await Promise.all([
      this.driveModel.find({ companyName: new RegExp(`^${escaped(company.name)}$`, 'i') }).select('companyName roleTitle location package applicationDeadline status updatedAt').sort({ updatedAt: -1 }).lean().exec(),
      this.userModel.find({ role: UserRole.RECRUITER, isActive: true, companyName: new RegExp(`^${escaped(company.name)}$`, 'i') }).select('fullName email companyName').lean().exec(),
    ]);
    return { ...company, id: String(company._id), drives: drives.map((drive: any) => ({ ...drive, id: String(drive._id) })), recruiters: recruiters.map((user: any) => ({ id: String(user._id), fullName: user.fullName, email: user.email })) };
  }
}
