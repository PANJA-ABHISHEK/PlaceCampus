import {
  Injectable,
  NotFoundException,
  BadRequestException,
  Logger,
  Optional,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Assessment, AssessmentDocument } from './schemas/assessment.schema.js';
import {
  AssessmentAttempt,
  AssessmentAttemptDocument,
} from './schemas/assessment-attempt.schema.js';
import { AssessmentAttemptStatus } from '@placecampus/shared-types';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { StudentProfile } from '../students/schemas/student-profile.schema.js';
import { User } from '../users/schemas/user.schema.js';

@Injectable()
export class AssessmentsService {
  private readonly logger = new Logger(AssessmentsService.name);

  constructor(
    @InjectModel(Assessment.name)
    private assessmentModel: Model<AssessmentDocument>,
    @InjectModel(AssessmentAttempt.name)
    private attemptModel: Model<AssessmentAttemptDocument>,
    @InjectModel(StudentProfile.name) private profileModel: Model<any>,
    @InjectModel(User.name) private userModel: Model<any>,
    @Optional() private eventEmitter?: EventEmitter2,
  ) {}

  /**
   * Lean documents skip the schema's toJSON transform, so map `_id` to the
   * `id` the shared types promise.
   */
  private toAssessmentResponse(doc: any) {
    const { _id, __v, ...rest } = doc;
    return { ...rest, id: _id.toString() };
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
          }
        : null,
    };
  }

  async getActiveAssessments() {
    const assessments = await this.assessmentModel
      .find({ active: true })
      .select('-questions.correctAnswer -questions.explanation')
      .lean()
      .exec();
    return assessments.map((a) => this.toAssessmentResponse(a));
  }

  async getAssessmentById(id: string) {
    const assessment = await this.assessmentModel
      .findOne({ _id: id, active: true })
      .select('-questions.correctAnswer -questions.explanation')
      .lean()
      .exec();
    if (!assessment) throw new NotFoundException('Assessment not found');
    return this.toAssessmentResponse(assessment);
  }

  async getStudentAttemptHistory(studentId: string) {
    const attempts = await this.attemptModel
      .find({ studentId })
      .sort({ createdAt: -1 })
      .populate('assessmentId', 'title type difficulty')
      .lean()
      .exec();
    return attempts.map((a) => this.toAttemptResponse(a));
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
      .populate('assessmentId', 'title type difficulty')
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

    // Create new attempt
    const newAttempt = new this.attemptModel({
      assessmentId,
      studentId,
      status: AssessmentAttemptStatus.IN_PROGRESS,
      startedAt: new Date().toISOString(),
      answers: {},
    });

    return newAttempt.save();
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

    // Calculate score server-side
    let correctCount = 0;
    const totalQuestions = assessment.questions.length;

    for (const question of assessment.questions) {
      const submittedAnswer = payload.answers[question.id as string];
      if (
        question.type === 'MCQ' &&
        submittedAnswer &&
        question.correctAnswer
      ) {
        if (submittedAnswer === question.correctAnswer) {
          correctCount++;
        }
      }
    }

    const percentage =
      totalQuestions > 0
        ? Math.round((correctCount / totalQuestions) * 100)
        : 0;
    const passed = percentage >= assessment.passingScore;

    const started = attempt.startedAt
      ? new Date(attempt.startedAt)
      : new Date();
    const durationSeconds = Math.floor((Date.now() - started.getTime()) / 1000);

    attempt.answers = payload.answers;
    attempt.score = correctCount;
    attempt.percentage = percentage;
    attempt.passed = passed;
    attempt.status = AssessmentAttemptStatus.EVALUATED; // Auto-evaluate MCQ
    attempt.submittedAt = new Date().toISOString();
    attempt.durationSeconds = durationSeconds;

    await attempt.save();
    this.eventEmitter?.emit('assessment.evaluated', { attempt });

    return attempt;
  }
}
