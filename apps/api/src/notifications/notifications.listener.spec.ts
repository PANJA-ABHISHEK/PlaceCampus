import { NotificationType } from '@placecampus/shared-types';
import { NotificationsListener } from './notifications.listener.js';

describe('NotificationsListener', () => {
  it('creates recipient-scoped notifications with valid event destinations', async () => {
    const createFromEvent = vi.fn().mockResolvedValue({});
    const listener = new NotificationsListener({ createFromEvent } as any);

    await listener.evidenceDecision({ evidence: { _id: 'ev-1', studentId: 'student-1', title: 'Certificate', status: 'VERIFIED' } });
    await listener.applicationCreated({ application: { _id: 'app-1', studentId: 'student-1' } });
    await listener.applicationStatusChanged({ application: { _id: 'app-1', studentId: 'student-1', status: 'SHORTLISTED' }, previousStatus: 'UNDER_REVIEW' });
    await listener.assessmentEvaluated({ attempt: { _id: 'attempt-1', assessmentId: 'assessment-1', studentId: 'student-1', percentage: 80 } });
    await listener.interviewEvaluated({ interview: { _id: 'interview-1', studentId: 'student-1' } });
    await listener.preparationCreated({ plan: { _id: 'plan-1', studentId: 'student-1' } });
    await listener.preparationCompleted({ plan: { _id: 'plan-1', studentId: 'student-1' } });

    expect(createFromEvent).toHaveBeenCalledTimes(7);
    const events = createFromEvent.mock.calls.map(([event]) => event);
    expect(events.map((event) => event.recipientId)).toEqual(Array(7).fill('student-1'));
    expect(events.find((event) => event.type === NotificationType.ASSESSMENT_EVALUATED).actionUrl).toBe('/student/assessments/assessment-1/attempt');
    expect(events.find((event) => event.type === NotificationType.INTERVIEW_FEEDBACK).actionUrl).toBe('/student/interviews');
    for (const event of events) {
      expect(event.actionUrl).toMatch(/^\/student\//);
      expect(event).not.toHaveProperty('password');
      expect(event).not.toHaveProperty('token');
      expect(event).not.toHaveProperty('document');
      expect(event).not.toHaveProperty('reviewerComments');
    }
  });

  it('uses the assessment inbox route safely when an evaluated attempt lacks assessmentId', async () => {
    const createFromEvent = vi.fn().mockResolvedValue({});
    const listener = new NotificationsListener({ createFromEvent } as any);
    await listener.assessmentEvaluated({ attempt: { _id: 'attempt-1', studentId: 'student-1' } });
    expect(createFromEvent.mock.calls[0][0].actionUrl).toBe('/student/assessments');
  });

  it('does not invent a notification recipient when the event has no recipient ID', async () => {
    const createFromEvent = vi.fn().mockResolvedValue(null);
    const listener = new NotificationsListener({ createFromEvent } as any);
    await listener.applicationCreated({ application: { _id: 'app-1' } });
    expect(createFromEvent).toHaveBeenCalledWith(expect.objectContaining({ recipientId: undefined }));
  });

  it('uses stable assignment keys so duplicate event delivery does not create duplicate records', async () => {
    const createFromEvent = vi.fn().mockResolvedValue({});
    const listener = new NotificationsListener({ createFromEvent } as any);
    const event = { assignmentId: 'assignment-1', studentId: 'student-1', studentName: 'Sam Student', newFacultyId: 'faculty-1', newFacultyName: 'Pat Faculty', purposes: ['MENTOR'] };
    await listener.assignmentChanged(event);
    await listener.assignmentChanged(event);
    const keys = createFromEvent.mock.calls.map(([notice]) => notice.idempotencyKey);
    expect(keys).toEqual(['assignment:student:assignment-1', 'assignment:new:assignment-1', 'assignment:student:assignment-1', 'assignment:new:assignment-1']);
  });

  it('notifies eligible students after an officer publishes a drive', async () => {
    const createForRecipients = vi.fn().mockResolvedValue(1);
    const notifications = { createForRecipients };
    const users = { findActiveStudentIds: vi.fn().mockResolvedValue(['student-eligible', 'student-ineligible']) };
    const profiles = {
      find: vi.fn(() => ({ lean: () => ({ exec: async () => [
        { userId: 'student-eligible', cgpa: 8, backlogs: 0, graduationYear: 2027, department: 'CSE' },
        { userId: 'student-ineligible', cgpa: 6, backlogs: 0, graduationYear: 2027, department: 'CSE' },
      ] }) })),
    };
    const skills = { find: vi.fn(() => ({ lean: () => ({ exec: async () => [] }) })) };
    const listener = new NotificationsListener(notifications as any, users as any, profiles as any, {} as any, skills as any);

    await listener.drivePublished({ drive: {
      _id: 'drive-1', companyName: 'Example Company', roleTitle: 'Graduate Engineer',
      requirements: { minimumCGPA: 7, skills: [] },
    } });

    expect(createForRecipients).toHaveBeenCalledWith(['student-eligible'], expect.objectContaining({
      type: NotificationType.DRIVE_PUBLISHED,
      title: 'New placement drive: Example Company',
      actionUrl: '/student/drives/drive-1',
      idempotencyKeyPrefix: 'drive:drive-1:published',
    }));
  });
});
