import { Test, TestingModule } from '@nestjs/testing';
import { AssessmentsService } from './assessments.service.js';
import { getModelToken } from '@nestjs/mongoose';
import { Assessment } from './schemas/assessment.schema.js';
import { AssessmentAttempt } from './schemas/assessment-attempt.schema.js';
import { Types } from 'mongoose';
import { AssessmentAttemptStatus } from '@placecampus/shared-types';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { StudentProfile } from '../students/schemas/student-profile.schema.js';
import { User } from '../users/schemas/user.schema.js';
import { vi } from 'vitest';

describe('AssessmentsService', () => {
  let service: AssessmentsService;

  const mockAssessmentModel = {
    find: vi.fn(),
    findOne: vi.fn(),
    findById: vi.fn(),
  };
  const mockAttemptModel = { find: vi.fn(), findOne: vi.fn() };
  const mockProfileModel = { find: vi.fn(), countDocuments: vi.fn() };
  const mockUserModel = { find: vi.fn() };
  const mockEventEmitter = { emit: vi.fn() };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AssessmentsService,
        {
          provide: getModelToken(Assessment.name),
          useValue: mockAssessmentModel,
        },
        {
          provide: getModelToken(AssessmentAttempt.name),
          useValue: mockAttemptModel,
        },
        { provide: getModelToken(StudentProfile.name), useValue: mockProfileModel },
        { provide: getModelToken(User.name), useValue: mockUserModel },
        { provide: EventEmitter2, useValue: mockEventEmitter },
      ],
    }).compile();

    service = module.get<AssessmentsService>(AssessmentsService);
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it('should list active assessments', async () => {
    mockAssessmentModel.find.mockReturnValue({
      select: vi
        .fn()
        .mockReturnValue({
          lean: vi
            .fn()
            .mockReturnValue({ exec: vi.fn().mockResolvedValue([]) }),
        }),
    });
    await service.getActiveAssessments();
    expect(mockAssessmentModel.find).toHaveBeenCalledWith({ active: true });
  });

  it('returns assessments with a string id (lean docs only carry _id)', async () => {
    const _id = new Types.ObjectId();
    mockAssessmentModel.find.mockReturnValue({
      select: vi.fn().mockReturnValue({
        lean: vi.fn().mockReturnValue({
          exec: vi.fn().mockResolvedValue([{ _id, __v: 0, title: 'SQL Basics' }]),
        }),
      }),
    });

    const [assessment] = await service.getActiveAssessments();

    expect(assessment).toEqual({ id: _id.toString(), title: 'SQL Basics' });
  });

  it('returns attempt history with string ids and the populated assessment summary', async () => {
    const attemptId = new Types.ObjectId();
    const assessmentId = new Types.ObjectId();
    mockAttemptModel.find.mockReturnValue({
      sort: vi.fn().mockReturnValue({
        populate: vi.fn().mockReturnValue({
          lean: vi.fn().mockReturnValue({
            exec: vi.fn().mockResolvedValue([
              {
                _id: attemptId,
                status: AssessmentAttemptStatus.EVALUATED,
                percentage: 80,
                assessmentId: {
                  _id: assessmentId,
                  title: 'SQL Basics',
                  type: 'MCQ',
                  difficulty: 2,
                },
              },
            ]),
          }),
        }),
      }),
    });

    const [attempt] = await service.getStudentAttemptHistory('student-1');

    expect(attempt.id).toBe(attemptId.toString());
    expect(attempt.assessmentId).toBe(assessmentId.toString());
    expect(attempt.assessment).toEqual({
      id: assessmentId.toString(),
      title: 'SQL Basics',
      type: 'MCQ',
      difficulty: 2,
    });
    expect(attempt.percentage).toBe(80);
  });

  it('should start an assessment idempotently', async () => {
    const studentId = new Types.ObjectId().toString();
    const assessmentId = new Types.ObjectId().toString();

    mockAssessmentModel.findOne.mockReturnValue({
      exec: vi.fn().mockResolvedValue({ _id: assessmentId }),
    });

    // Existing attempt
    const existingAttempt = {
      _id: 'attempt1',
      status: AssessmentAttemptStatus.IN_PROGRESS,
    };
    mockAttemptModel.findOne.mockReturnValue({
      exec: vi.fn().mockResolvedValue(existingAttempt),
    });

    const result = await service.startAssessment(assessmentId, studentId);
    expect(result).toBe(existingAttempt);
  });

  it('should submit an assessment and calculate score server-side', async () => {
    const studentId = new Types.ObjectId().toString();
    const assessmentId = new Types.ObjectId().toString();
    const attemptId = new Types.ObjectId().toString();

    const attempt = {
      _id: attemptId,
      studentId,
      assessmentId,
      status: AssessmentAttemptStatus.IN_PROGRESS,
      startedAt: new Date(Date.now() - 60000).toISOString(),
      save: vi.fn().mockResolvedValue(true),
    };
    mockAttemptModel.findOne.mockReturnValue({
      exec: vi.fn().mockResolvedValue(attempt),
    });

    const assessment = {
      _id: assessmentId,
      passingScore: 60,
      questions: [
        { id: 'q1', type: 'MCQ', correctAnswer: 'A' },
        { id: 'q2', type: 'MCQ', correctAnswer: 'C' },
      ],
    };
    mockAssessmentModel.findById.mockReturnValue({
      exec: vi.fn().mockResolvedValue(assessment),
    });

    const payload = {
      answers: {
        q1: 'A', // correct
        q2: 'B', // incorrect
      },
    };

    const result = await service.submitAssessment(
      attemptId,
      studentId,
      payload,
    );

    expect(result.score).toBe(1);
    expect(result.percentage).toBe(50);
    expect(result.passed).toBe(false);
    expect(result.status).toBe(AssessmentAttemptStatus.EVALUATED);
    expect(attempt.save).toHaveBeenCalled();
    expect(mockEventEmitter.emit).toHaveBeenCalledWith('assessment.evaluated', { attempt });
  });
});

describe('AssessmentsService faculty assessment attempt scoring', () => {
  it('scores multi-select answers and leaves written answers pending review', async () => {
    const assessment: any = {
      _id: 'assessment-1', createdBy: 'faculty-1', title: 'Core skills', type: 'MCQ', difficulty: 2,
      durationMinutes: 30, totalMarks: 5, passingMarks: 2, negativeMarking: true, resultsPublished: false,
      questions: [
        { id: 'multi', type: 'MULTI_SELECT', questionText: 'Select both', correctAnswers: ['A', 'B'], marks: 3, negativeMarks: 1 },
        { id: 'written', type: 'SUBJECTIVE', questionText: 'Explain', marks: 2 },
      ],
    };
    const attempt: any = {
      _id: 'attempt-1', assessmentId: 'assessment-1', studentId: 'student-1', status: AssessmentAttemptStatus.IN_PROGRESS,
      answers: {}, startedAt: new Date().toISOString(), save: vi.fn(async function (this: any) { return this; }),
    };
    const assessmentModel: any = { findById: () => ({ exec: async () => assessment }) };
    const attemptModel: any = { findOne: () => ({ exec: async () => attempt }) };
    const eventEmitter: any = { emit: vi.fn() };
    const service = new AssessmentsService(assessmentModel, attemptModel, {} as any, {} as any, undefined, undefined, undefined, eventEmitter);

    const result = await service.submitAssessment('attempt-1', 'student-1', {
      answers: { multi: 'B|A', written: 'Written response', unknown: 'ignored' },
    });

    expect(result.status).toBe(AssessmentAttemptStatus.SUBMITTED);
    expect(result.evaluationStatus).toBe('PENDING_REVIEW');
    expect(result.score).toBeUndefined();
    expect(result.percentage).toBeUndefined();
    expect(result.assessment.resultsPublished).toBe(false);
    expect(result.answers).toEqual({ multi: 'B|A', written: 'Written response' });
    expect(eventEmitter.emit).not.toHaveBeenCalled();
  });

  it('stores partial per-question written evaluation and marks the submission partially evaluated', async () => {
    const assessment: any = {
      _id: 'assessment-1', createdBy: 'faculty-1', totalMarks: 6, passingMarks: 3, questions: [
        { id: 'objective', type: 'MCQ', questionText: 'Pick one', options: ['A', 'B'], correctAnswer: 'A', marks: 2 },
        { id: 'written-1', type: 'SUBJECTIVE', questionText: 'Explain one', marks: 2 },
        { id: 'written-2', type: 'SUBJECTIVE', questionText: 'Explain two', marks: 2 },
      ],
    };
    const attempt: any = {
      _id: 'attempt-1', assessmentId: 'assessment-1', studentId: 'student-1', status: AssessmentAttemptStatus.SUBMITTED,
      evaluationStatus: 'PENDING_REVIEW', score: 2, answers: { objective: 'A', 'written-1': 'One', 'written-2': 'Two' },
      questionResults: [
        { questionId: 'objective', correct: true, marksAwarded: 2, evaluationStatus: 'AUTO_EVALUATED' },
        { questionId: 'written-1', evaluationStatus: 'PENDING_REVIEW' },
        { questionId: 'written-2', evaluationStatus: 'PENDING_REVIEW' },
      ],
      save: vi.fn(async function (this: any) { return this; }),
      toObject() { return { ...this }; },
    };
    const attemptModel: any = { findById: () => ({ exec: async () => attempt }) };
    const assessmentModel: any = { findOne: () => ({ exec: async () => assessment }) };
    const service = new AssessmentsService(assessmentModel, attemptModel, {} as any, {} as any);

    await service.evaluateFacultyAttempt('faculty-1', 'attempt-1', { subjectiveMarks: [{ questionId: 'written-1', marks: 1.5 }], questionFeedback: { 'written-1': 'Good start' } });

    expect(attempt.evaluationStatus).toBe('PARTIALLY_EVALUATED');
    expect(attempt.status).toBe(AssessmentAttemptStatus.SUBMITTED);
    expect(attempt.score).toBe(3.5);
    expect(attempt.questionResults.find((result: any) => result.questionId === 'written-1')).toMatchObject({ marksAwarded: 1.5, feedback: 'Good start', evaluationStatus: 'REVIEWED' });
  });
});
