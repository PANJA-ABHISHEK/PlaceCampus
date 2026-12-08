import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { UserRole } from '@placecampus/shared-types';
import { User, UserDocument } from '../../users/schemas/user.schema.js';
import { StudentProfile, StudentProfileDocument } from '../../students/schemas/student-profile.schema.js';
import { AcademicSyncRun, AcademicSyncRunDocument } from './academic-sync-run.schema.js';
import { AcademicCorrection, AcademicCorrectionDocument } from './academic-correction.schema.js';
import { CsvRow, parseAcademicCsv } from './academic-records.csv.js';
import { StorageService } from '../../storage/storage.service.js';

const STALE_AFTER_DAYS = 30;
const MAX_ROWS = 20_000;
type DataStatus = 'IMPORTED' | 'SYNCED' | 'PENDING' | 'STALE' | 'ATTENTION' | 'DEMO';

function numberField(row: CsvRow, field: string, min: number, max: number, integer = false) {
  const value = row[field];
  if (value === undefined || value === '') return undefined;
  const number = Number(value);
  if (!Number.isFinite(number) || number < min || number > max || (integer && !Number.isInteger(number))) {
    throw new Error(`${field} must be a ${integer ? 'whole number' : 'number'} from ${min} to ${max}.`);
  }
  return number;
}

function semesterPatch(row: CsvRow) {
  const bySemester = new Map<number, Record<string, number>>();
  for (const [field, raw] of Object.entries(row)) {
    const match = /^semester(\d+)(sgpa|cgpa|activebacklogs|historicalbacklogs)$/.exec(field);
    if (!match || raw === '') continue;
    const semester = Number(match[1]);
    const key = match[2];
    const value = Number(raw);
    const isBacklog = key.includes('backlogs');
    const maximum = isBacklog ? 100 : 10;
    if (!Number.isInteger(semester) || semester < 1 || semester > 12 || !Number.isFinite(value) || value < 0 || value > maximum || (isBacklog && !Number.isInteger(value))) {
      throw new Error(`Invalid ${field} value.`);
    }
    bySemester.set(semester, { ...bySemester.get(semester), [key]: value });
  }
  return [...bySemester].sort(([a], [b]) => a - b).map(([semester, values]) => ({ semester, ...values }));
}

@Injectable()
export class AcademicRecordsService {
  constructor(
    @InjectModel(User.name) private readonly userModel: Model<UserDocument>,
    @InjectModel(StudentProfile.name) private readonly profileModel: Model<StudentProfileDocument>,
    @InjectModel(AcademicSyncRun.name) private readonly syncModel: Model<AcademicSyncRunDocument>,
    @InjectModel(AcademicCorrection.name) private readonly correctionModel: Model<AcademicCorrectionDocument>,
    private readonly storage: StorageService,
  ) {}

  /** The repository has no ERP connector. Report this explicitly until one is configured and implemented. */
  sourceStatus() {
    return { erp: { connected: false, configured: false, status: 'NOT_CONFIGURED' as const, message: 'No university ERP connector is configured. Import an official academic CSV to update records.' }, csvImportAvailable: true };
  }

  private async students() {
    const users = await this.userModel.find({ $or: [{ role: UserRole.STUDENT }, { roles: UserRole.STUDENT }], isActive: true })
      .select('fullName email accountStatus isDemoData').sort({ fullName: 1 }).lean().exec();
    const ids = users.map((user: any) => String(user._id));
    const profiles = ids.length ? await this.profileModel.find({ userId: { $in: ids } })
      .select('userId registrationNumber department program batch graduationYear cgpa backlogs academicPercentage academicRecords isDemoData').lean().exec() : [];
    const byUser = new Map(profiles.map((profile: any) => [String(profile.userId), profile]));
    return users.flatMap((user: any) => {
      if (user.accountStatus === 'SUSPENDED' || user.accountStatus === 'DEACTIVATED') return [];
      const profile: any = byUser.get(String(user._id)) ?? {};
      return [{ user, profile, id: String(user._id) }];
    });
  }

  private statusOf(user: any, profile: any, now = Date.now()): DataStatus {
    if (user.isDemoData || profile.isDemoData) return 'DEMO';
    const record = profile.academicRecords;
    if (!record?.source || !record.lastSyncedAt) return 'PENDING';
    if ((record.mismatchWarnings ?? []).length || record.status === 'NEEDS_ATTENTION' ||
      record.tenthPercentage == null || record.twelfthPercentage == null || profile.cgpa == null || profile.backlogs == null) return 'ATTENTION';
    if (now - new Date(record.lastSyncedAt).getTime() > STALE_AFTER_DAYS * 24 * 60 * 60 * 1000) return 'STALE';
    return record.source === 'ERP' ? 'SYNCED' : 'IMPORTED';
  }

  async summary() {
    const rows = await this.students();
    const statuses = rows.map(({ user, profile }) => this.statusOf(user, profile));
    const recentRuns = await this.syncModel.find().sort({ createdAt: -1 }).limit(5).lean().exec();
    return {
      totalStudents: rows.length,
      recordsSynced: rows.filter(({ profile }) => ['UNIVERSITY_CSV', 'ERP'].includes(profile.academicRecords?.source) && Boolean(profile.academicRecords?.lastSyncedAt)).length,
      pendingUpdates: statuses.filter((s) => s === 'PENDING' || s === 'STALE').length,
      requiresAttention: statuses.filter((s) => s === 'ATTENTION').length + recentRuns.filter((run: any) => run.status === 'FAILED' || run.status === 'PARTIAL').length,
      source: this.sourceStatus(),
      latestRun: recentRuns[0] ?? null,
      recentRuns,
    };
  }

  async listStudents(query: { search?: string; department?: string; batch?: string; status?: string; backlog?: string; sort?: string; page?: number; limit?: number }) {
    const rows = await this.students();
    const needle = query.search?.trim().toLocaleLowerCase();
    let items = rows.map(({ user, profile, id }) => {
      const record: any = profile.academicRecords ?? {};
      const status = this.statusOf(user, profile);
      return {
        id, name: user.fullName, email: user.email,
        registrationNumber: profile.registrationNumber ?? null,
        department: profile.department ?? null, program: profile.program ?? null,
        batch: profile.batch ?? null, graduationYear: profile.graduationYear ?? null,
        tenthPercentage: record.tenthPercentage ?? null,
        twelfthPercentage: record.twelfthPercentage ?? null,
        cgpa: profile.cgpa ?? null,
        backlogs: profile.backlogs ?? null,
        dataStatus: status,
        isDemoData: Boolean(user.isDemoData || profile.isDemoData),
      };
    });
    if (needle) items = items.filter((s) => [s.name, s.registrationNumber, s.department, s.program].some((v) => String(v ?? '').toLocaleLowerCase().includes(needle)));
    if (query.department) items = items.filter((s) => s.department === query.department);
    if (query.batch) items = items.filter((s) => String(s.batch ?? s.graduationYear ?? '') === query.batch);
    if (query.status) items = items.filter((s) => s.dataStatus === query.status);
    if (query.backlog === 'with') items = items.filter((s) => (s.backlogs ?? 0) > 0);
    if (query.backlog === 'clear') items = items.filter((s) => s.backlogs === 0);
    const compare = (a: any, b: any) => String(a.name).localeCompare(String(b.name));
    if (query.sort === 'cgpa_desc') items.sort((a, b) => (b.cgpa ?? -1) - (a.cgpa ?? -1) || compare(a, b));
    else if (query.sort === 'backlogs_desc') items.sort((a, b) => (b.backlogs ?? -1) - (a.backlogs ?? -1) || compare(a, b));
    else if (query.sort === 'registration') items.sort((a, b) => String(a.registrationNumber ?? '').localeCompare(String(b.registrationNumber ?? '')) || compare(a, b));
    else items.sort(compare);
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(query.limit) || 25));
    const departments = [...new Set(rows.map(({ profile }) => profile.department).filter(Boolean))].sort();
    const batches = [...new Set(rows.map(({ profile }) => String(profile.batch ?? profile.graduationYear ?? '')).filter(Boolean))].sort();
    return { items: items.slice((page - 1) * limit, page * limit), total: items.length, page, limit, departments, batches };
  }

  async academicProfile(studentId: string) {
    const user: any = await this.userModel.findOne({ _id: studentId, $or: [{ role: UserRole.STUDENT }, { roles: UserRole.STUDENT }] })
      .select('fullName email isDemoData').lean().exec();
    if (!user) throw new NotFoundException('Student account not found');
    const profile: any = await this.profileModel.findOne({ userId: studentId }).lean().exec() ?? {};
    const correctionRows: any[] = await this.correctionModel.find({ studentId }).sort({ createdAt: -1 }).limit(10).lean().exec();
    const corrections = correctionRows.map(({ evidence, ...row }) => ({ ...row, evidence: evidence ? { id: evidence.id, originalName: evidence.originalName, mimeType: evidence.mimeType, size: evidence.size } : null }));
    return {
      student: {
        id: studentId, name: user.fullName, email: user.email, registrationNumber: profile.registrationNumber ?? null,
        department: profile.department ?? null, program: profile.program ?? null, batch: profile.batch ?? null, graduationYear: profile.graduationYear ?? null,
      },
      academic: {
        tenthPercentage: profile.academicRecords?.tenthPercentage ?? null,
        twelfthPercentage: profile.academicRecords?.twelfthPercentage ?? null,
        aggregatePercentage: profile.academicRecords?.aggregatePercentage ?? null,
        semesterResults: profile.academicRecords?.semesterResults ?? [],
        cgpa: profile.cgpa ?? null,
        activeBacklogs: profile.backlogs ?? null,
        historicalBacklogs: profile.academicRecords?.historicalBacklogs ?? null,
      },
      data: {
        source: user.isDemoData || profile.isDemoData ? 'DEMO' : profile.academicRecords?.source ?? 'NOT_RECORDED',
        sourceLabel: user.isDemoData || profile.isDemoData ? 'Demo data' : profile.academicRecords?.sourceLabel ?? null,
        lastSyncedAt: profile.academicRecords?.lastSyncedAt ?? null,
        status: this.statusOf(user, profile),
        missingFields: ['tenthPercentage', 'twelfthPercentage', 'cgpa', 'backlogs'].filter((field) => {
          const value = field === 'tenthPercentage' ? profile.academicRecords?.tenthPercentage : field === 'twelfthPercentage' ? profile.academicRecords?.twelfthPercentage : profile[field];
          return value === undefined || value === null;
        }),
        mismatchWarnings: profile.academicRecords?.mismatchWarnings ?? [],
      },
      corrections,
    };
  }

  async requestCorrection(studentId: string, actorId: string, actorRole: string, message: string, file?: any) {
    const user: any = await this.userModel.findOne({ _id: studentId, $or: [{ role: UserRole.STUDENT }, { roles: UserRole.STUDENT }] }).select('_id').lean().exec();
    if (!user) throw new NotFoundException('Student account not found');
    const profile: any = await this.profileModel.findOne({ userId: studentId }).select('registrationNumber').lean().exec();
    const evidence = file ? await this.storage.saveFile(`academic-corrections/${studentId}`, file) : undefined;
    return this.correctionModel.create({ studentId, registrationNumber: profile?.registrationNumber || 'Not provided', message: message.trim(), requestedBy: actorId, requestedByRole: actorRole, status: 'OPEN', evidence });
  }

  async listCorrections() {
    const rows: any[] = await this.correctionModel.find({ status: { $in: ['OPEN', 'IN_REVIEW'] } }).sort({ createdAt: -1 }).limit(200).lean().exec();
    return rows.map(({ evidence, ...row }) => ({ ...row, evidence: evidence ? { id: evidence.id, originalName: evidence.originalName, mimeType: evidence.mimeType, size: evidence.size } : null }));
  }

  async updateCorrectionStatus(id: string, status: 'IN_REVIEW' | 'RESOLVED' | 'DISMISSED') {
    const correction = await this.correctionModel.findByIdAndUpdate(id, { $set: { status } }, { new: true }).lean().exec();
    if (!correction) throw new NotFoundException('Academic correction case not found');
    return correction;
  }

  async correctionEvidence(id: string) {
    const row: any = await this.correctionModel.findById(id).lean().exec();
    if (!row?.evidence?.key) throw new NotFoundException('Evidence file not found');
    return { evidence: row.evidence, buffer: await this.storage.getFileBuffer(row.evidence.key) };
  }

  async syncFromErp(actorId: string, actorRole: string) {
    const status = this.sourceStatus();
    const summary = { processed: 0, synced: 0, updated: 0, missing: 0, failed: 0, mismatches: 0 };
    const run = await this.syncModel.create({ source: 'ERP', status: 'NOT_CONFIGURED', actorId, actorRole, summary, issues: [], message: status.erp.message });
    return { ...run.toObject(), source: status.erp };
  }

  async history() {
    return this.syncModel.find().sort({ createdAt: -1 }).limit(50).lean().exec();
  }

  async importOfficialCsv(file: any, actorId: string, actorRole: string) {
    if (!file?.buffer?.length) throw new BadRequestException('Choose an official academic CSV file.');
    if (file.size > 10 * 1024 * 1024) throw new BadRequestException('CSV file must be 10 MB or smaller.');
    const totals = { processed: 0, synced: 0, updated: 0, missing: 0, failed: 0, mismatches: 0 };
    const issues: { registrationNumber?: string; code: string; message: string }[] = [];
    const makeRun = async (status: 'COMPLETED' | 'PARTIAL' | 'FAILED', message?: string) => this.syncModel.create({ source: 'UNIVERSITY_CSV', status, fileName: file.originalname, actorId, actorRole, summary: totals, issues: issues.slice(0, 1000), message });
    let rows: CsvRow[];
    try {
      rows = parseAcademicCsv(file.buffer.toString('utf8'));
      if (rows.length > MAX_ROWS) throw new Error(`CSV may contain at most ${MAX_ROWS.toLocaleString()} student rows.`);
    } catch (error) {
      totals.failed = 1;
      issues.push({ code: 'INVALID_CSV', message: error instanceof Error ? error.message : 'CSV could not be read.' });
      await makeRun('FAILED', 'No academic records were imported.');
      throw new BadRequestException(issues[0].message);
    }
    const students = await this.students();
    const byRegistration = new Map<string, { user: any; profile: any; id: string } | null>();
    for (const student of students) {
      const reg = String(student.profile.registrationNumber ?? '').trim().toLocaleLowerCase();
      if (!reg) continue;
      if (byRegistration.has(reg)) byRegistration.set(reg, null);
      else byRegistration.set(reg, student);
    }
    const frequencies = new Map<string, number>();
    for (const row of rows) {
      const reg = row.registrationnumber?.trim().toLocaleLowerCase();
      if (reg) frequencies.set(reg, (frequencies.get(reg) ?? 0) + 1);
    }
    const present = new Set<string>();
    for (const [index, row] of rows.entries()) {
      totals.processed++;
      const registrationNumber = row.registrationnumber?.trim();
      if (!registrationNumber) {
        totals.failed++;
        issues.push({ code: 'MISSING_REGISTRATION_NUMBER', message: `Row ${index + 2} has no registration number.` });
        continue;
      }
      const normalizedRegistration = registrationNumber.toLocaleLowerCase();
      if ((frequencies.get(normalizedRegistration) ?? 0) > 1) {
        totals.failed++;
        issues.push({ registrationNumber, code: 'DUPLICATE_IN_FILE', message: `Registration number ${registrationNumber} appears more than once in this file.` });
        continue;
      }
      const student = byRegistration.get(normalizedRegistration);
      if (!student) {
        totals.failed++;
        const ambiguous = byRegistration.has(normalizedRegistration);
        issues.push({ registrationNumber, code: ambiguous ? 'AMBIGUOUS_REGISTRATION_NUMBER' : 'NO_MATCHING_STUDENT', message: ambiguous ? 'More than one student profile has this registration number; no profile was changed.' : 'No student account has this registration number; no profile was changed.' });
        continue;
      }
      if (student.user.isDemoData || student.profile.isDemoData) {
        totals.failed++;
        issues.push({ registrationNumber, code: 'DEMO_RECORD', message: 'Demo records are not updated by official academic imports.' });
        continue;
      }
      try {
        const incoming: Record<string, any> = {
          tenthPercentage: numberField(row, 'tenthpercentage', 0, 100),
          twelfthPercentage: numberField(row, 'twelfthpercentage', 0, 100),
          aggregatePercentage: numberField(row, 'aggregatepercentage', 0, 100),
          cgpa: numberField(row, 'cgpa', 0, 10),
          backlogs: numberField(row, 'backlogs', 0, 100, true),
          historicalBacklogs: numberField(row, 'historicalbacklogs', 0, 100, true),
        };
        const semesterUpdates = semesterPatch(row);
        const hasValues = Object.values(incoming).some((v) => v !== undefined) || semesterUpdates.length > 0;
        if (!hasValues) throw new Error('Row has no academic values to import.');
        const warnings: string[] = [];
        if (row.department && student.profile.department && row.department.trim().toLocaleLowerCase() !== student.profile.department.trim().toLocaleLowerCase()) warnings.push(`Department differs from the current student profile (${student.profile.department} vs ${row.department.trim()}).`);
        if (row.program && student.profile.program && row.program.trim().toLocaleLowerCase() !== student.profile.program.trim().toLocaleLowerCase()) warnings.push(`Programme differs from the current student profile (${student.profile.program} vs ${row.program.trim()}).`);
        const graduationYear = numberField(row, 'graduationyear', 2000, 2100, true);
        const incomingBatch = row.batch?.trim();
        if (graduationYear !== undefined && student.profile.graduationYear && graduationYear !== student.profile.graduationYear) warnings.push(`Graduation year differs from the current student profile (${student.profile.graduationYear} vs ${graduationYear}).`);
        if (incomingBatch && student.profile.batch && incomingBatch.toLocaleLowerCase() !== student.profile.batch.trim().toLocaleLowerCase()) warnings.push(`Batch differs from the current student profile (${student.profile.batch} vs ${incomingBatch}).`);
        const now = new Date();
        const set: Record<string, any> = {};
        for (const [key, value] of Object.entries(incoming)) if (value !== undefined) set[`academicRecords.${key}`] = value;
        if (incoming.cgpa !== undefined) set.cgpa = incoming.cgpa;
        if (incoming.backlogs !== undefined) set.backlogs = incoming.backlogs;
        if (row.department?.trim() && !student.profile.department) set.department = row.department.trim();
        if (row.program?.trim() && !student.profile.program) set.program = row.program.trim();
        if (incomingBatch && !student.profile.batch) set.batch = incomingBatch;
        if (graduationYear !== undefined && !student.profile.graduationYear) set.graduationYear = graduationYear;
        if (semesterUpdates.length) {
          const existing = student.profile.academicRecords?.semesterResults ?? [];
          const bySemester = new Map<number, any>(existing.map((result: any) => [result.semester, result]));
          for (const update of semesterUpdates) bySemester.set(update.semester, { ...bySemester.get(update.semester), ...update });
          set['academicRecords.semesterResults'] = [...bySemester.values()].sort((a: any, b: any) => a.semester - b.semester);
        }
        set['academicRecords.source'] = 'UNIVERSITY_CSV';
        set['academicRecords.sourceLabel'] = file.originalname;
        set['academicRecords.lastSyncedAt'] = now;
        set['academicRecords.status'] = warnings.length ? 'NEEDS_ATTENTION' : 'IMPORTED';
        set['academicRecords.mismatchWarnings'] = warnings;
        await this.profileModel.updateOne({ userId: student.id }, { $set: set }, { upsert: true }).exec();
        present.add(normalizedRegistration);
        totals.synced++;
        if (Object.values(incoming).some((v) => v !== undefined) && student.profile.academicRecords?.source) totals.updated++;
        if (warnings.length) {
          totals.mismatches++;
          issues.push({ registrationNumber, code: 'PROFILE_MISMATCH', message: warnings.join(' ') });
        }
      } catch (error) {
        totals.failed++;
        issues.push({ registrationNumber, code: 'INVALID_RECORD', message: error instanceof Error ? error.message : 'Academic record could not be imported.' });
      }
    }
    totals.missing = students.filter(({ profile }) => profile.registrationNumber && !present.has(String(profile.registrationNumber).trim().toLocaleLowerCase())).length;
    const status = totals.failed || totals.mismatches || totals.missing ? (totals.synced ? 'PARTIAL' : 'FAILED') : 'COMPLETED';
    return makeRun(status, `Processed ${totals.processed} row(s); synchronized ${totals.synced}.`);
  }
}
