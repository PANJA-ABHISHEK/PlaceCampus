import {
  Injectable,
  NotFoundException,
  BadRequestException,
  Logger,
  Optional,
  ForbiddenException,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Assessment, AssessmentDocument } from './schemas/assessment.schema.js';
import {
  AssessmentAttempt,
  AssessmentAttemptDocument,
} from './schemas/assessment-attempt.schema.js';
import { AssessmentAttemptStatus, FacultyAssignmentPurpose, NotificationType, UserRole } from '@placecampus/shared-types';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { StudentProfile } from '../students/schemas/student-profile.schema.js';
import { User } from '../users/schemas/user.schema.js';
import { FacultyAssignment } from '../assignments/schemas/faculty-assignment.schema.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { AuditService } from '../audit/audit.service.js';
import type { FacultyAssessmentDraftDto } from './dto/faculty-assessment.dto.js';

@Injectable()
export class AssessmentsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(AssessmentsService.name);
  private scheduledAssessmentTimer?: ReturnType<typeof setInterval>;

  constructor(
    @InjectModel(Assessment.name)
    private assessmentModel: Model<AssessmentDocument>,
    @InjectModel(AssessmentAttempt.name)
    private attemptModel: Model<AssessmentAttemptDocument>,
    @InjectModel(StudentProfile.name) private profileModel: Model<any>,
    @InjectModel(User.name) private userModel: Model<any>,
    @Optional() @InjectModel(FacultyAssignment.name) private assignmentModel?: Model<any>,
    @Optional() private readonly notifications?: NotificationsService,
    @Optional() private readonly audit?: AuditService,
    @Optional() private eventEmitter?: EventEmitter2,
  ) {}

  onModuleInit() {
    void this.publishDueScheduledAssessments();
    this.scheduledAssessmentTimer = setInterval(() => void this.publishDueScheduledAssessments(), 30_000);
    this.scheduledAssessmentTimer.unref?.();
  }

  onModuleDestroy() {
    if (this.scheduledAssessmentTimer) clearInterval(this.scheduledAssessmentTimer);
  }

  /**
   * Lean documents skip the schema's toJSON transform, so map `_id` to the
   * `id` the shared types promise.
   */
  private toAssessmentResponse(doc: any) {
    const { _id, __v, ...rest } = doc;
    return { ...rest, id: _id.toString() };
  }

  private toStudentAssessment(doc: any) {
    const response: any = this.toAssessmentResponse(doc);
    delete response.assignedStudentIds;
    delete response.targetDepartments;
    delete response.targetGraduationYears;
    delete response.targetPrograms;
    delete response.targetBatches;
    delete response.targetSemesters;
    delete response.targetStudentIds;
    delete response.createdBy;
    delete response.aiGeneration;
    response.questions = (response.questions ?? []).map((question: any) => ({
      id: question.id,
      questionText: question.questionText,
      type: question.type,
      responseKind: question.responseKind,
      options: question.options,
      marks: question.marks,
      order: question.order,
      category: question.category,
      difficultyLabel: question.difficultyLabel,
      difficulty: question.difficulty,
      active: question.active,
    }));
    return response;
  }

  /**
   * Keep `assessmentId` a string (per the shared AssessmentAttempt type) and
   * expose the populated summary separately as `assessment`.
   */
  private toAttemptResponse(doc: any) {
    const { _id, __v, assessmentId, ...rest } = doc;
    const populated =
      assessmentId && typeof assessmentId === 'object' && 'title' in assessmentId
        ? assessmentId
        : null;
    const resultHidden = populated?.resultsPublished === false;
    if (resultHidden) {
      delete rest.score;
      delete rest.percentage;
      delete rest.passed;
      delete rest.facultyFeedback;
    }
    return {
      ...rest,
      id: _id.toString(),
      assessmentId: (populated?._id ?? assessmentId)?.toString(),
      assessment: populated
        ? {
            id: populated._id.toString(),
            title: populated.title,
            type: populated.type,
            difficulty: populated.difficulty,
            ...(populated.resultsPublished !== undefined ? { resultsPublished: populated.resultsPublished } : {}),
          }
        : null,
    };
  }

  async getActiveAssessments(studentId?: string) {
    const now = new Date();
    const filter = studentId ? {
      active: true,
      $and: [
        { $or: [{ createdBy: { $exists: false } }, { assignedStudentIds: studentId }] },
        { $or: [{ createdBy: { $exists: false } }, { status: { $in: ['PUBLISHED', 'ACTIVE'] } }, { status: 'SCHEDULED', publicationDate: { $lte: now } }] },
        { $or: [{ publicationDate: { $exists: false } }, { publicationDate: null }, { publicationDate: { $lte: now } }] },
      ],
    } : { active: true };
    const assessments = await this.assessmentModel
      .find(filter)
      .select('-questions.correctAnswer -questions.explanation')
      .lean()
      .exec();
    return assessments.map((a) => studentId ? this.toStudentAssessment(a) : this.toAssessmentResponse(a));
  }

  async getAssessmentById(id: string, studentId?: string) {
    const assessment = await this.assessmentModel
      .findOne({ _id: id, active: true })
      .select('-questions.correctAnswer -questions.explanation')
      .lean()
      .exec();
    if (!assessment) throw new NotFoundException('Assessment not found');
    if (studentId && assessment.createdBy && !(assessment.assignedStudentIds ?? []).includes(studentId)) throw new NotFoundException('Assessment not found');
    if (studentId && assessment.createdBy && !['PUBLISHED', 'ACTIVE', 'SCHEDULED'].includes(assessment.status ?? '')) throw new NotFoundException('Assessment not found');
    if (studentId && assessment.publicationDate && new Date(assessment.publicationDate) > new Date()) throw new NotFoundException('Assessment not found');
    return studentId ? this.toStudentAssessment(assessment) : this.toAssessmentResponse(assessment);
  }

  async getStudentAttemptHistory(studentId: string) {
    const attempts = await this.attemptModel
      .find({ studentId })
      .sort({ createdAt: -1 })
      .populate('assessmentId', 'title type difficulty resultsPublished')
      .lean()
      .exec();
    return attempts.map((a) => this.toAttemptResponse(a));
  }

  private async scopedStudents(facultyId: string) {
    if (!this.assignmentModel) return [];
    const now = new Date();
    const assignments = await this.assignmentModel.find({
      facultyUserId: facultyId,
      status: 'ACTIVE',
      validFrom: { $lte: now },
      $or: [{ validTo: null }, { validTo: { $exists: false } }, { validTo: { $gt: now } }],
    }).select('studentId').lean().exec();
    const ids = [...new Set(assignments.map((item: any) => String(item.studentId)))];
    if (!ids.length) return [];
    const profiles = await this.profileModel.find({ userId: { $in: ids } })
      .select('userId registrationNumber department program batch graduationYear currentSemester')
      .lean().exec();
    const users = await this.userModel.find({ _id: { $in: ids }, isActive: true })
      .select('fullName email').lean().exec();
    const userById = new Map(users.map((user: any) => [String(user._id), user]));
    return profiles.filter((profile: any) => userById.has(String(profile.userId))).map((profile: any) => {
      const user: any = userById.get(String(profile.userId));
      return { id: String(profile.userId), name: user?.fullName ?? 'Student', email: user?.email ?? '', registrationNumber: profile.registrationNumber ?? '', department: profile.department ?? '', program: profile.program ?? '', batch: profile.batch ?? '', graduationYear: profile.graduationYear ?? null, semester: profile.currentSemester ?? null };
    });
  }

  async getFacultyAssessmentTargets(facultyId: string) {
    return this.scopedStudents(facultyId);
  }

  async listFacultyAssessments(facultyId: string) {
    const rows = await this.assessmentModel.find({ createdBy: facultyId }).sort({ updatedAt: -1 }).lean().exec();
    return rows.map((row: any) => this.toAssessmentResponse(row));
  }

  private normalizeQuestions(questions: any[] = []) {
    return questions.map((question, index) => ({
      ...question,
      id: question.id && Types.ObjectId.isValid(question.id) ? question.id : new Types.ObjectId().toString(),
      order: index,
      active: true,
      difficulty: question.difficultyLabel === 'HARD' ? 3 : question.difficultyLabel === 'MEDIUM' ? 2 : 1,
    }));
  }

  async saveFacultyDraft(facultyId: string, dto: FacultyAssessmentDraftDto, assessmentId?: string) {
    const faculty = await this.userModel.findById(facultyId).select('fullName').lean().exec();
    const questions = this.normalizeQuestions(dto.questions ?? []);
    const totalMarks = questions.reduce((sum: number, question: any) => sum + (Number(question.marks) || 0), 0);
    const values: any = {
      title: dto.title.trim(), description: dto.description?.trim(), instructions: dto.instructions?.trim(),
      subject: dto.subject?.trim(), category: dto.category.trim(), difficultyLabel: dto.difficultyLabel,
      topic: dto.topic?.trim(), aiGeneration: dto.aiGeneration,
      type: questions.some((q: any) => q.type === 'SUBJECTIVE') ? 'SUBJECTIVE' : 'MCQ',
      durationMinutes: dto.durationMinutes, passingMarks: dto.passingMarks, passingScore: totalMarks ? Math.round(dto.passingMarks / totalMarks * 100) : 0,
      totalMarks, maximumAttempts: dto.maximumAttempts ?? 1, negativeMarking: dto.negativeMarking ?? false,
      startDate: dto.startDate ? new Date(dto.startDate) : undefined, endDate: dto.endDate ? new Date(dto.endDate) : undefined,
      publicationDate: dto.publicationDate ? new Date(dto.publicationDate) : undefined,
      targetDepartments: [...new Set((dto.targetDepartments ?? []).map((value) => value.trim()).filter(Boolean))],
      targetGraduationYears: [...new Set(dto.targetGraduationYears ?? [])], targetPrograms: [...new Set((dto.targetPrograms ?? []).map((value) => value.trim()).filter(Boolean))],
      targetBatches: [...new Set((dto.targetBatches ?? []).map((value) => value.trim()).filter(Boolean))], targetSemesters: [...new Set(dto.targetSemesters ?? [])],
      targetStudentIds: [...new Set(dto.targetStudentIds ?? [])],
      questions, createdBy: facultyId, creatorName: (faculty as any)?.fullName ?? 'Faculty', status: 'DRAFT', active: false,
      assignedStudentIds: [], resultsPublished: false,
    };
    let result: any;
    if (assessmentId) {
      const existing = await this.assessmentModel.findOne({ _id: assessmentId, createdBy: facultyId }).exec();
      if (!existing) throw new NotFoundException('Assessment not found');
      if (existing.status !== 'DRAFT') throw new BadRequestException('Only draft assessments can be edited.');
      Object.assign(existing, values);
      result = await existing.save();
    } else {
      result = await this.assessmentModel.create(values);
    }
    await this.audit?.logAction({ actorId: facultyId, actorRole: UserRole.FACULTY, action: assessmentId ? 'ASSESSMENT_DRAFT_UPDATED' : 'ASSESSMENT_DRAFT_CREATED', resourceType: 'Assessment', resourceId: String(result._id) });
    return this.toAssessmentResponse(result.toObject());
  }

  private validateForPublish(assessment: any) {
    if (!assessment.questions?.length) throw new BadRequestException('Add at least one question before publishing.');
    const questionTexts = new Set<string>();
    for (const [index, question] of assessment.questions.entries()) {
      if (!question.questionText?.trim() || !(Number(question.marks) > 0)) throw new BadRequestException(`Question ${index + 1} needs text and positive marks.`);
      const normalizedText = question.questionText.toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
      if (questionTexts.has(normalizedText)) throw new BadRequestException(`Question ${index + 1} duplicates another question.`);
      questionTexts.add(normalizedText);
      if (['MCQ', 'MULTI_SELECT'].includes(question.type) && new Set((question.options ?? []).map((option: string) => option.trim().toLocaleLowerCase())).size !== question.options.length) throw new BadRequestException(`Question ${index + 1} has duplicate options.`);
      if (['MCQ', 'MULTI_SELECT'].includes(question.type) && (question.options?.length ?? 0) < 2) throw new BadRequestException(`Question ${index + 1} needs at least two options.`);
      if (question.type === 'MCQ' && (!question.correctAnswer || !question.options.includes(question.correctAnswer))) throw new BadRequestException(`Choose a valid correct answer for question ${index + 1}.`);
      if (question.type === 'MULTI_SELECT' && ((question.correctAnswers?.length ?? 0) < 2 || new Set(question.correctAnswers).size !== question.correctAnswers.length || question.correctAnswers.some((answer: string) => !question.options.includes(answer)))) throw new BadRequestException(`Choose at least two distinct valid correct answers for question ${index + 1}.`);
      if (question.type === 'TRUE_FALSE' && !['True', 'False'].includes(question.correctAnswer)) throw new BadRequestException(`Choose True or False for question ${index + 1}.`);
      if (question.type === 'SUBJECTIVE' && question.responseKind === 'DESCRIPTIVE' && (!question.expectedAnswer?.trim() || !question.rubric?.length)) throw new BadRequestException(`Descriptive question ${index + 1} needs an expected answer and evaluation rubric.`);
    }
    if (!(assessment.totalMarks > 0) || assessment.passingMarks < 0 || assessment.passingMarks > assessment.totalMarks) throw new BadRequestException('Passing marks must be between zero and the total marks.');
    if (!assessment.startDate || !assessment.endDate || new Date(assessment.endDate) <= new Date(assessment.startDate)) throw new BadRequestException('Set a valid assessment start and end date.');
  }

  private async audienceFor(facultyId: string, assessment: any, selectedStudentIds: string[] = []) {
    const scoped = await this.scopedStudents(facultyId);
    const scopedIds = new Set(scoped.map((student: any) => student.id));
    if (selectedStudentIds.some((id) => !scopedIds.has(id))) throw new ForbiddenException('Selected students must be actively assigned to you.');
    return scoped.filter((student: any) => {
      if (selectedStudentIds.length && !selectedStudentIds.includes(student.id)) return false;
      if (assessment.targetDepartments?.length && !assessment.targetDepartments.includes(student.department)) return false;
      if (assessment.targetGraduationYears?.length && !assessment.targetGraduationYears.includes(Number(student.graduationYear))) return false;
      if (assessment.targetPrograms?.length && !assessment.targetPrograms.includes(student.program)) return false;
      if (assessment.targetBatches?.length && !assessment.targetBatches.includes(student.batch)) return false;
      if (assessment.targetSemesters?.length && !assessment.targetSemesters.includes(Number(student.semester))) return false;
      return true;
    });
  }

  async publishFacultyAssessment(facultyId: string, assessmentId: string, selectedStudentIds: string[] = []) {
    const assessment = await this.assessmentModel.findOne({ _id: assessmentId, createdBy: facultyId }).exec();
    if (!assessment) throw new NotFoundException('Assessment not found');
    if (assessment.status !== 'DRAFT') return this.toAssessmentResponse(assessment.toObject());
    this.validateForPublish(assessment);
    const audience = await this.audienceFor(facultyId, assessment, selectedStudentIds.length ? selectedStudentIds : assessment.targetStudentIds ?? []);
    if (!audience.length) throw new BadRequestException('No students match your active teaching scope and target criteria.');
    const now = new Date();
    const publicationDate = assessment.publicationDate ? new Date(assessment.publicationDate) : now;
    assessment.assignedStudentIds = audience.map((student: any) => student.id);
    assessment.status = publicationDate > now ? 'SCHEDULED' : 'PUBLISHED';
    assessment.active = true;
    assessment.publicationDate = publicationDate.toISOString();
    assessment.publicationVersion = (assessment.publicationVersion ?? 0) + 1;
    await assessment.save();
    if (assessment.status === 'PUBLISHED') await this.notifyAssessmentPublished(assessment);
    await this.audit?.logAction({ actorId: facultyId, actorRole: UserRole.FACULTY, action: 'ASSESSMENT_PUBLISHED', resourceType: 'Assessment', resourceId: assessment.id, metadata: { assignedStudents: audience.length, status: assessment.status } });
    return { ...this.toAssessmentResponse(assessment.toObject()), assignedStudentCount: audience.length };
  }

  private async notifyAssessmentPublished(assessment: any) {
    const assessmentId = String(assessment._id ?? assessment.id);
    const recipients: string[] = Array.from(new Set<string>((assessment.assignedStudentIds ?? []).map((id: any) => String(id))));
    await this.notifications?.createForRecipients(recipients, {
      type: NotificationType.ASSESSMENT_PUBLISHED,
      title: 'New assessment added',
      message: `${assessment.title} is available${assessment.endDate ? ` until ${new Date(assessment.endDate).toLocaleDateString()}` : ''}. ${assessment.totalMarks} marks ? ${assessment.durationMinutes} minutes.`,
      actionUrl: `/student/assessments/${assessmentId}/attempt`, entityType: 'assessment', entityId: assessmentId,
      idempotencyKeyPrefix: `assessment:${assessmentId}:published:v${assessment.publicationVersion ?? 1}`,
    });
  }

  /** Promote due scheduled assessments atomically, then notify each assigned student once. */
  async publishDueScheduledAssessments() {
    const now = new Date();
    try {
      const due = await this.assessmentModel.find({ status: 'SCHEDULED', active: true, publicationDate: { $lte: now } }).select('_id').lean().exec();
      for (const { _id } of due) {
        const assessment = await this.assessmentModel.findOneAndUpdate(
          { _id, status: 'SCHEDULED', active: true, publicationDate: { $lte: now } },
          { $set: { status: 'PUBLISHED' } },
          { new: true },
        ).exec();
        if (assessment) await this.notifyAssessmentPublished(assessment);
      }
    } catch (error: any) {
      this.logger.warn(`Scheduled assessment publication sweep failed: ${error?.message ?? 'unknown error'}`);
    }
  }

  async getFacultyAssessment(facultyId: string, assessmentId: string) {
    const assessment = await this.assessmentModel.findOne({ _id: assessmentId, createdBy: facultyId }).lean().exec();
    if (!assessment) throw new NotFoundException('Assessment not found');
    return this.toAssessmentResponse(assessment);
  }

  async getFacultySubmissions(facultyId: string, assessmentId: string) {
    const assessment = await this.assessmentModel.findOne({ _id: assessmentId, createdBy: facultyId }).lean().exec();
    if (!assessment) throw new NotFoundException('Assessment not found');
    const [students, attempts] = await Promise.all([
      this.scopedStudents(facultyId),
      this.attemptModel.find({ assessmentId }).sort({ createdAt: -1 }).lean().exec(),
    ]);
    const assigned = new Set(assessment.assignedStudentIds ?? []);
    const latest = new Map<string, any>();
    for (const attempt of attempts) if (!latest.has(String(attempt.studentId))) latest.set(String(attempt.studentId), attempt);
    const items = students.filter((student: any) => assigned.has(student.id)).map((student: any) => {
      const attempt = latest.get(student.id);
      if (!attempt) return { student, attempt: null };
      const response: any = this.toAttemptResponse({ ...attempt, assessmentId: { _id: assessment._id, title: assessment.title, type: assessment.type, difficulty: assessment.difficulty, resultsPublished: assessment.resultsPublished } });
      response.answers = Object.entries(attempt.answers ?? {}).map(([questionId, answer]) => ({ questionId, answer, questionType: (assessment.questions as any[]).find((question: any) => String(question.id) === questionId)?.type }));
      return { student, attempt: response };
    });
    const submitted = items.filter((item: any) => ['SUBMITTED', 'EVALUATED'].includes(item.attempt?.status));
    const evaluated = submitted.filter((item: any) => item.attempt?.status === 'EVALUATED');
    const passed = evaluated.filter((item: any) => item.attempt?.passed);
    const scores = evaluated.map((item: any) => Number(item.attempt?.score ?? 0));
    return {
      summary: { assigned: items.length, started: items.filter((item: any) => item.attempt).length, submitted: submitted.length, pendingReview: submitted.filter((item: any) => item.attempt?.evaluationStatus === 'PENDING_REVIEW').length, notAttempted: items.filter((item: any) => !item.attempt).length, passed: passed.length, failed: evaluated.length - passed.length, averageScore: scores.length ? Number((scores.reduce((sum, n) => sum + n, 0) / scores.length).toFixed(2)) : 0 },
      items,
    };
  }

  async evaluateFacultyAttempt(facultyId: string, attemptId: string, payload: { subjectiveMarks?: Record<string, number> | { questionId: string; marks: number }[]; feedback?: string }) {
    const attempt = await this.attemptModel.findById(attemptId).exec();
    if (!attempt) throw new NotFoundException('Submission not found');
    const assessment = await this.assessmentModel.findOne({ _id: attempt.assessmentId, createdBy: facultyId }).exec();
    if (!assessment) throw new NotFoundException('Submission not found');
    if (attempt.evaluationStatus !== 'PENDING_REVIEW') throw new BadRequestException('This submission is not awaiting review.');
    const subjectiveMarks: Record<string, number> = Array.isArray(payload.subjectiveMarks)
      ? Object.fromEntries((payload.subjectiveMarks as any[]).map((entry) => [entry.questionId, entry.marks]))
      : payload.subjectiveMarks ?? {};
    let score = Number(attempt.score ?? 0);
    for (const question of assessment.questions as any[]) {
      if (question.type !== 'SUBJECTIVE') continue;
      const marks = Number(subjectiveMarks[question.id] ?? 0);
      if (marks < 0 || marks > Number(question.marks ?? 0)) throw new BadRequestException(`Marks for “${question.questionText}” are outside the allowed range.`);
      score += marks;
    }
    const totalMarks = Number(assessment.totalMarks ?? assessment.questions.length);
    attempt.score = score;
    attempt.percentage = totalMarks ? Math.round(score / totalMarks * 100) : 0;
    attempt.passed = score >= Number(assessment.passingMarks ?? (assessment.passingScore / 100) * totalMarks);
    attempt.status = AssessmentAttemptStatus.EVALUATED;
    attempt.evaluationStatus = 'REVIEWED';
    attempt.facultyFeedback = payload.feedback?.trim();
    await attempt.save();
    await this.audit?.logAction({ actorId: facultyId, actorRole: UserRole.FACULTY, action: 'ASSESSMENT_SUBMISSION_EVALUATED', resourceType: 'AssessmentAttempt', resourceId: attemptId, metadata: { assessmentId: assessment.id, score } });
    if (assessment.resultsPublished) this.eventEmitter?.emit('assessment.evaluated', { attempt });
    return this.toAttemptResponse({ ...attempt.toObject(), assessmentId: { _id: assessment._id, title: assessment.title, type: assessment.type, difficulty: assessment.difficulty, resultsPublished: assessment.resultsPublished } });
  }

  async publishFacultyResults(facultyId: string, assessmentId: string) {
    const assessment = await this.assessmentModel.findOne({ _id: assessmentId, createdBy: facultyId }).exec();
    if (!assessment) throw new NotFoundException('Assessment not found');
    const pendingReviews = await this.attemptModel.countDocuments({ assessmentId, status: AssessmentAttemptStatus.SUBMITTED, evaluationStatus: 'PENDING_REVIEW' }).exec();
    if (pendingReviews) throw new BadRequestException(`Review all ${pendingReviews} pending written submission(s) before publishing results.`);
    assessment.resultsPublished = true;
    await assessment.save();
    const attempts = await this.attemptModel.find({ assessmentId, status: AssessmentAttemptStatus.EVALUATED }).select('studentId').lean().exec();
    for (const attempt of attempts) this.eventEmitter?.emit('assessment.evaluated', { attempt: { ...attempt, assessmentId } });
    await this.notifications?.createForRecipients(assessment.assignedStudentIds ?? [], {
      type: NotificationType.ASSESSMENT_RESULTS_PUBLISHED, title: 'Assessment results published',
      message: `Results for ${assessment.title} are now available.`, actionUrl: `/student/assessments`, entityType: 'assessment', entityId: assessment.id,
      idempotencyKeyPrefix: `assessment:${assessment.id}:results:v${assessment.publicationVersion ?? 1}`,
    });
    await this.audit?.logAction({ actorId: facultyId, actorRole: UserRole.FACULTY, action: 'ASSESSMENT_RESULTS_PUBLISHED', resourceType: 'Assessment', resourceId: assessment.id });
    return { resultsPublished: true };
  }

  async getFacultyAssessmentAnalytics(facultyId: string) {
    const assessments = await this.assessmentModel.find({ createdBy: facultyId }).select('title status assignedStudentIds totalMarks questions aiGeneration').lean().exec();
    const ids = assessments.map((assessment: any) => assessment._id);
    const attempts = ids.length ? await this.attemptModel.find({ assessmentId: { $in: ids } }).select('assessmentId status score passed').lean().exec() : [];
    const completed = assessments.filter((item: any) => item.status === 'COMPLETED').length;
    const evaluated = attempts.filter((attempt: any) => attempt.status === AssessmentAttemptStatus.EVALUATED);
    const scores = evaluated.map((attempt: any) => Number(attempt.score ?? 0));
    const assigned = assessments.reduce((sum: number, item: any) => sum + (item.assignedStudentIds?.length ?? 0), 0);
    const aiQuestions = assessments.filter((item: any) => item.aiGeneration).flatMap((item: any) => item.questions ?? []);
    const difficultyDistribution = { EASY: 0, MEDIUM: 0, HARD: 0 };
    const typeDistribution: Record<string, number> = {};
    for (const question of aiQuestions) {
      const difficulty = question.difficultyLabel ?? 'MEDIUM';
      if (difficulty in difficultyDistribution) difficultyDistribution[difficulty as keyof typeof difficultyDistribution] += 1;
      const type = question.responseKind ?? question.type;
      typeDistribution[type] = (typeDistribution[type] ?? 0) + 1;
    }
    return { totalAssessments: assessments.length, publishedAssessments: assessments.filter((item: any) => ['PUBLISHED', 'ACTIVE', 'SCHEDULED'].includes(item.status)).length, completedAssessments: completed, totalAssignedStudents: assigned, submissions: attempts.filter((attempt: any) => ['SUBMITTED', 'EVALUATED'].includes(attempt.status)).length, submissionRate: assigned ? Math.round(attempts.filter((attempt: any) => ['SUBMITTED', 'EVALUATED'].includes(attempt.status)).length / assigned * 100) : 0, averageScore: scores.length ? Number((scores.reduce((sum, value) => sum + value, 0) / scores.length).toFixed(2)) : 0, highestScore: scores.length ? Math.max(...scores) : 0, lowestScore: scores.length ? Math.min(...scores) : 0, passPercentage: evaluated.length ? Math.round(evaluated.filter((attempt: any) => attempt.passed).length / evaluated.length * 100) : 0, aiGeneratedQuestionCount: aiQuestions.length, aiQuestionDifficultyDistribution: difficultyDistribution, aiQuestionTypeDistribution: typeDistribution };
  }

  /** Placement officers see evaluated attempt summaries only; answer payloads stay private. */
  async getPlacementResults(query: { search?: string; department?: string; status?: string; assessmentId?: string; from?: string; to?: string; page?: string; limit?: string }) {
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(query.limit) || 25));
    const filter: Record<string, any> = {};
    if (query.status) filter.status = query.status;
    if (query.assessmentId) filter.assessmentId = query.assessmentId;
    if (query.from || query.to) filter.createdAt = { ...(query.from ? { $gte: new Date(query.from) } : {}), ...(query.to ? { $lte: new Date(query.to) } : {}) };
    if (query.search || query.department) {
      const profiles = await this.profileModel.find(query.department ? { department: query.department } : {}).select('_id userId registrationNumber department').lean().exec();
      let allowedProfiles = profiles;
      if (query.search) {
        const term = query.search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const users = await this.userModel.find({ role: 'student', $or: [{ fullName: { $regex: term, $options: 'i' } }, { email: { $regex: term, $options: 'i' } }] }).select('_id').lean().exec();
        const userIds = new Set(users.map((user: any) => String(user._id)));
        allowedProfiles = allowedProfiles.filter((profile: any) => userIds.has(String(profile.userId)) || String(profile.registrationNumber ?? '').toLocaleLowerCase().includes(query.search!.trim().toLocaleLowerCase()));
      }
      filter.studentId = { $in: allowedProfiles.map((profile: any) => profile._id) };
    }
    const [attempts, total] = await Promise.all([
      this.attemptModel.find(filter).select('-answers').sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).populate('assessmentId', 'title type difficulty passingScore').lean().exec(),
      this.attemptModel.countDocuments(filter).exec(),
    ]);
    const studentProfiles = await this.profileModel.find({ _id: { $in: attempts.map((attempt: any) => attempt.studentId) } }).select('userId department registrationNumber graduationYear').lean().exec();
    const users = await this.userModel.find({ _id: { $in: studentProfiles.map((profile: any) => profile.userId) } }).select('fullName email').lean().exec();
    const profileById = new Map(studentProfiles.map((profile: any) => [String(profile._id), profile]));
    const userById = new Map(users.map((user: any) => [String(user._id), user]));
    const items = attempts.map((attempt: any) => {
      const profile = profileById.get(String(attempt.studentId));
      const user = profile ? userById.get(String(profile.userId)) : undefined;
      const assessment = attempt.assessmentId && typeof attempt.assessmentId === 'object' ? { id: String(attempt.assessmentId._id), title: attempt.assessmentId.title, type: attempt.assessmentId.type, difficulty: attempt.assessmentId.difficulty, passingScore: attempt.assessmentId.passingScore } : null;
      return { id: String(attempt._id), status: attempt.status, score: attempt.score ?? null, percentage: attempt.percentage ?? null, passed: attempt.passed ?? null, durationSeconds: attempt.durationSeconds ?? null, startedAt: attempt.startedAt, submittedAt: attempt.submittedAt, createdAt: attempt.createdAt, updatedAt: attempt.updatedAt, assessment, student: profile ? { id: String(profile.userId), name: user?.fullName ?? 'Unknown student', email: user?.email ?? '', department: profile.department ?? '', registrationNumber: profile.registrationNumber ?? '', graduationYear: profile.graduationYear ?? null } : null };
    });
    return { items, total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) };
  }

  async getAttemptById(attemptId: string, studentId: string) {
    const attempt = await this.attemptModel
      .findOne({ _id: attemptId, studentId })
      .populate('assessmentId', 'title type difficulty resultsPublished')
      .lean()
      .exec();
    if (!attempt) throw new NotFoundException('Assessment attempt not found');
    return this.toAttemptResponse(attempt);
  }

  async startAssessment(assessmentId: string, studentId: string) {
    const assessment = await this.assessmentModel
      .findOne({ _id: assessmentId, active: true })
      .exec();
    if (!assessment) throw new NotFoundException('Assessment not found');

    const now = new Date();
    if (assessment.createdBy) {
      if (!(assessment.assignedStudentIds ?? []).includes(studentId)) throw new NotFoundException('Assessment not found');
      const status = assessment.status ?? '';
      if (!['PUBLISHED', 'ACTIVE'].includes(status) && !(status === 'SCHEDULED' && assessment.publicationDate && new Date(assessment.publicationDate) <= now)) throw new BadRequestException('This assessment is not available yet.');
      if (assessment.publicationDate && new Date(assessment.publicationDate) > now) throw new BadRequestException('This assessment is not available yet.');
      if (assessment.startDate && new Date(assessment.startDate) > now) throw new BadRequestException('This assessment has not started yet.');
      if (assessment.endDate && new Date(assessment.endDate) < now) throw new BadRequestException('The deadline for this assessment has passed.');
    }

    // Check for an existing IN_PROGRESS attempt
    let activeAttempt = await this.attemptModel
      .findOne({
        assessmentId,
        studentId,
        status: AssessmentAttemptStatus.IN_PROGRESS,
      })
      .exec();

    if (activeAttempt) {
      return activeAttempt; // Resume
    }

    const attemptNumber = assessment.createdBy ? await this.attemptModel.countDocuments({ assessmentId, studentId }).exec() + 1 : 1;
    if (assessment.createdBy && attemptNumber > Number(assessment.maximumAttempts ?? 1)) throw new BadRequestException('You have used all allowed attempts.');

    // Create new attempt
    const newAttempt = new this.attemptModel({
      assessmentId,
      studentId,
      status: AssessmentAttemptStatus.IN_PROGRESS,
      startedAt: new Date().toISOString(),
      answers: {},
      attemptNumber,
    });

    return newAttempt.save();
  }

  async saveAttemptAnswers(attemptId: string, studentId: string, answers: Record<string, string>) {
    const attempt = await this.attemptModel.findOne({ _id: attemptId, studentId }).exec();
    if (!attempt) throw new NotFoundException('Assessment attempt not found');
    if (attempt.status !== AssessmentAttemptStatus.IN_PROGRESS) throw new BadRequestException('This attempt is already submitted.');
    const assessment = await this.assessmentModel.findById(attempt.assessmentId).exec();
    if (!assessment) throw new NotFoundException('Assessment not found');
    if (attempt.startedAt && Date.now() - new Date(attempt.startedAt).getTime() > Number(assessment.durationMinutes) * 60_000) throw new BadRequestException('The assessment timer has expired. Submit your saved answers.');
    const allowed = new Set((assessment.questions ?? []).map((question: any) => String(question.id)));
    attempt.answers = Object.fromEntries(Object.entries(answers ?? {}).filter(([key, value]) => allowed.has(key) && typeof value === 'string').map(([key, value]) => [key, value.slice(0, 10000)]));
    await attempt.save();
    return { saved: true, updatedAt: attempt.updatedAt };
  }

  async submitAssessment(
    attemptId: string,
    studentId: string,
    payload: { answers: Record<string, string> },
  ) {
    const attempt = await this.attemptModel
      .findOne({ _id: attemptId, studentId })
      .exec();
    if (!attempt) throw new NotFoundException('Assessment attempt not found');

    if (attempt.status !== AssessmentAttemptStatus.IN_PROGRESS) {
      throw new BadRequestException(
        `Cannot submit attempt in status: ${attempt.status}`,
      );
    }

    const assessment = await this.assessmentModel
      .findById(attempt.assessmentId)
      .exec();
    if (!assessment) throw new NotFoundException('Assessment not found');

    if (assessment.createdBy && attempt.startedAt && Date.now() - new Date(attempt.startedAt).getTime() > Number(assessment.durationMinutes) * 60_000 + 30_000) throw new BadRequestException('The assessment timer has expired.');
    const safeAnswers = Object.fromEntries(Object.entries(payload.answers ?? {}).filter(([key, value]) => (assessment.questions ?? []).some((question: any) => String(question.id) === key) && typeof value === 'string').map(([key, value]) => [key, value.slice(0, 10000)]));
    let score = 0;
    let hasSubjective = false;
    const totalMarks = Number(assessment.totalMarks ?? assessment.questions.length);
    for (const question of assessment.questions as any[]) {
      const answer = safeAnswers[question.id];
      const marks = Number(question.marks ?? 1);
      if (question.type === 'SUBJECTIVE') { hasSubjective = true; continue; }
      let correct = false;
      if (question.type === 'MULTI_SELECT') {
        const chosen = String(answer ?? '').split('|').filter(Boolean).sort();
        const expected = [...(question.correctAnswers ?? [])].sort();
        correct = chosen.length === expected.length && chosen.every((value: string, index: number) => value === expected[index]);
      } else correct = Boolean(answer) && answer === question.correctAnswer;
      if (correct) score += marks;
      else if (answer && assessment.negativeMarking) score -= Number(question.negativeMarks ?? 0);
    }
    score = Math.max(0, Math.min(totalMarks, score));
    const percentage = totalMarks > 0 ? Math.round((score / totalMarks) * 100) : 0;
    const passed = score >= Number(assessment.passingMarks ?? ((assessment.passingScore / 100) * totalMarks));

    const started = attempt.startedAt
      ? new Date(attempt.startedAt)
      : new Date();
    const durationSeconds = Math.floor((Date.now() - started.getTime()) / 1000);

    attempt.answers = safeAnswers;
    attempt.score = score;
    attempt.percentage = percentage;
    attempt.passed = passed;
    attempt.status = hasSubjective ? AssessmentAttemptStatus.SUBMITTED : AssessmentAttemptStatus.EVALUATED;
    attempt.evaluationStatus = hasSubjective ? 'PENDING_REVIEW' : 'AUTO_EVALUATED';
    attempt.submittedAt = new Date().toISOString();
    attempt.durationSeconds = durationSeconds;

    await attempt.save();
    if (!hasSubjective && (!assessment.createdBy || assessment.resultsPublished)) this.eventEmitter?.emit('assessment.evaluated', { attempt });

    return this.toAttemptResponse({
      ...(typeof attempt.toObject === 'function' ? attempt.toObject() : attempt),
      assessmentId: {
        _id: assessment._id,
        title: assessment.title,
        type: assessment.type,
        difficulty: assessment.difficulty,
        resultsPublished: assessment.createdBy ? assessment.resultsPublished : true,
      },
    });
  }
}
