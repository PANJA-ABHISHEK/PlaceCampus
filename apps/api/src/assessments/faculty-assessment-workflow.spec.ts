import { afterEach, describe, expect, it, vi } from 'vitest';
import { NotificationType } from '@placecampus/shared-types';
import { AssessmentsService } from './assessments.service.js';

function query(result: any) {
  const chain: any = {};
  chain.select = vi.fn(() => chain);
  chain.sort = vi.fn(() => chain);
  chain.lean = vi.fn(() => ({ exec: vi.fn().mockResolvedValue(result) }));
  return chain;
}

function makeDraft(publicationDate?: Date) {
  const assessment: any = {
    _id: 'assessment-1', id: 'assessment-1', createdBy: 'faculty-1', status: 'DRAFT', active: false,
    title: 'Java fundamentals', category: 'Technical', difficultyLabel: 'MEDIUM', durationMinutes: 30,
    passingMarks: 5, totalMarks: 10, maximumAttempts: 1, questions: [
      { id: 'question-1', questionText: 'Which keyword declares a class?', type: 'MCQ', options: ['class', 'function'], correctAnswer: 'class', marks: 10 },
    ],
    startDate: new Date(Date.now() - 60_000), endDate: new Date(Date.now() + 86_400_000),
    publicationDate, targetDepartments: [], targetPrograms: [], targetGraduationYears: [], targetStudentIds: [],
    assignedStudentIds: [], publicationVersion: 0,
    save: vi.fn(async function (this: any) { return this; }),
    toObject() { return { ...this, save: undefined, toObject: undefined }; },
  };
  return assessment;
}

function makeService(assessment: any) {
  const assigned = [{ id: 'student-1', department: 'CSE', program: 'B.Tech', graduationYear: 2027 }, { id: 'student-2', department: 'CSE', program: 'B.Tech', graduationYear: 2027 }];
  const assessmentModel: any = {
    create: vi.fn(async (values: any) => Object.assign(assessment, values)),
    findOne: vi.fn(() => ({ exec: vi.fn().mockResolvedValue(assessment) })),
    find: vi.fn(() => query([assessment])),
    findOneAndUpdate: vi.fn(() => ({ exec: vi.fn(async () => { assessment.status = 'PUBLISHED'; return assessment; }) })),
  };
  const attemptModel: any = {};
  const profileModel: any = { find: vi.fn(() => query(assigned.map(({ id, ...profile }) => ({ userId: id, ...profile })))) };
  const userModel: any = {
    find: vi.fn(() => query(assigned.map(({ id }) => ({ _id: id, fullName: id, email: `${id}@demo.placecampus.local` })))),
    findById: vi.fn(() => ({ select: vi.fn(() => query({ fullName: 'Dr. Kavita Rao' })) })),
  };
  const assignmentModel: any = { find: vi.fn(() => query(assigned.map(({ id }) => ({ studentId: id })))) };
  const notifications = { createForRecipients: vi.fn().mockResolvedValue(assigned.length) };
  const audit = { logAction: vi.fn().mockResolvedValue(undefined) };
  const service = new AssessmentsService(assessmentModel, attemptModel, profileModel, userModel, assignmentModel, notifications as any, audit as any);
  return { service, assessment, assessmentModel, userModel, notifications, audit };
}

describe('faculty assessment publication workflow', () => {
  afterEach(() => vi.restoreAllMocks());

  it('saves a new assessment as a faculty-owned draft that appears in management', async () => {
    const { service, assessment, assessmentModel, notifications } = makeService(makeDraft());

    const saved = await service.saveFacultyDraft('faculty-1', {
      title: 'Java fundamentals', category: 'Technical', difficultyLabel: 'MEDIUM',
      durationMinutes: 30, passingMarks: 5, maximumAttempts: 1, questions: assessment.questions,
    } as any);

    expect(saved.id).toBe('assessment-1');
    expect(assessmentModel.create).toHaveBeenCalledWith(expect.objectContaining({
      createdBy: 'faculty-1', status: 'DRAFT', active: false, assignedStudentIds: [],
    }));
    expect((await service.listFacultyAssessments('faculty-1'))[0].title).toBe('Java fundamentals');
    expect(notifications.createForRecipients).not.toHaveBeenCalled();
  });

  it('publishes to assigned students, keeps it in the faculty list, and creates student notifications', async () => {
    const { service, assessment, assessmentModel, notifications } = makeService(makeDraft());

    const published = await service.publishFacultyAssessment('faculty-1', 'assessment-1');

    expect(assessment.status).toBe('PUBLISHED');
    expect(assessment.active).toBe(true);
    expect(assessment.assignedStudentIds).toEqual(['student-1', 'student-2']);
    expect(published.assignedStudentCount).toBe(2);
    expect((await service.listFacultyAssessments('faculty-1'))[0].id).toBe('assessment-1');
    expect(assessmentModel.find).toHaveBeenCalledWith({ createdBy: 'faculty-1' });
    const studentAssessments = await service.getActiveAssessments('student-1');
    expect(studentAssessments[0].id).toBe('assessment-1');
    expect(studentAssessments[0]).not.toHaveProperty('assignedStudentIds');
    expect(notifications.createForRecipients).toHaveBeenCalledWith(['student-1', 'student-2'], expect.objectContaining({
      type: NotificationType.ASSESSMENT_PUBLISHED,
      title: 'New assessment added',
      actionUrl: '/student/assessments/assessment-1/attempt',
      idempotencyKeyPrefix: 'assessment:assessment-1:published:v1',
    }));
  });

  it('holds a future publication and notifies students only when its date arrives', async () => {
    const assessment = makeDraft(new Date(Date.now() + 60_000));
    const { service, notifications } = makeService(assessment);

    await service.publishFacultyAssessment('faculty-1', 'assessment-1');
    expect(assessment.status).toBe('SCHEDULED');
    expect(notifications.createForRecipients).not.toHaveBeenCalled();

    assessment.publicationDate = new Date(Date.now() - 1_000);
    await service.publishDueScheduledAssessments();

    expect(assessment.status).toBe('PUBLISHED');
    expect(notifications.createForRecipients).toHaveBeenCalledOnce();
  });

  it('shows a saved student submission to its assigned faculty with answer keys and per-question marks', async () => {
    const assessment: any = makeDraft();
    assessment.status = 'PUBLISHED'; assessment.active = true; assessment.assignedStudentIds = ['student-1'];
    const attempt: any = {
      _id: 'attempt-1', assessmentId: 'assessment-1', studentId: 'student-1', attemptNumber: 1,
      status: 'SUBMITTED', evaluationStatus: 'PENDING_REVIEW', submittedAt: new Date().toISOString(), score: 0,
      answers: { 'question-1': 'function' }, questionResults: [{ questionId: 'question-1', marksAwarded: 0, correct: false, evaluationStatus: 'AUTO_EVALUATED' }],
    };
    const model: any = {
      findOne: () => ({ lean: () => ({ exec: vi.fn().mockResolvedValue(assessment) }) }),
      find: () => query([assessment]),
    };
    const attemptModel: any = { find: () => query([attempt]) };
    const profileModel: any = { find: () => query([{ userId: 'student-1', registrationNumber: 'PC-01', department: 'CSE', program: 'B.Tech', batch: '2027', graduationYear: 2027, currentSemester: 6 }]) };
    const userModel: any = { find: () => query([{ _id: 'student-1', fullName: 'Asha Student', email: 'asha@example.edu' }]) };
    const assignmentModel: any = { find: () => query([{ studentId: 'student-1' }]) };
    const service = new AssessmentsService(model, attemptModel, profileModel, userModel, assignmentModel);

    const result = await service.getFacultySubmissions('faculty-1', 'assessment-1');

    expect(result.items).toHaveLength(1);
    expect(result.items[0].student).toMatchObject({ name: 'Asha Student', registrationNumber: 'PC-01', semester: 6 });
    expect(result.items[0].attempt.questions[0]).toMatchObject({ questionText: 'Which keyword declares a class?', answer: 'function', correctAnswer: 'class', marksAwarded: 0, correct: false });
    expect(result.summary.pendingReview).toBe(1);
  });
});
