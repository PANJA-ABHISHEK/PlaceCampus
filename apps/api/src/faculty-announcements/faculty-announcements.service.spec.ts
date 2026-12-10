import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ForbiddenException } from '@nestjs/common';
import { UserRole } from '@placecampus/shared-types';
import { FacultyAnnouncementsService } from './faculty-announcements.service.js';

const chain = (value: any) => ({ select: () => ({ lean: () => ({ exec: async () => value }) }) });

describe('FacultyAnnouncementsService', () => {
  let service: FacultyAnnouncementsService;
  let notifications: any;
  let audit: any;

  beforeEach(() => {
    const assignmentModel = { find: vi.fn(() => chain([{ studentId: 'student-1' }, { studentId: 'student-2' }])) };
    const userModel = {
      findOne: vi.fn(() => chain({ fullName: 'Dr. Rao', isActive: true })),
      find: vi.fn(() => chain([{ _id: 'student-1' }, { _id: 'student-2' }])),
    };
    notifications = { createForRecipients: vi.fn().mockResolvedValue(1) };
    audit = { logAction: vi.fn().mockResolvedValue(undefined) };
    service = new FacultyAnnouncementsService(assignmentModel as any, userModel as any, notifications, audit);
  });

  it('notifies the selected assigned students and records the publication', async () => {
    const result = await service.publish('faculty-1', {
      announcementId: 'announcement-1', title: 'Readiness week', body: 'The workshop starts next Monday.',
      priority: 'IMPORTANT', publicationVersion: 1, studentIds: ['student-1'],
    });

    expect(result).toEqual({ recipientCount: 1, notificationsCreated: 1 });
    expect(notifications.createForRecipients).toHaveBeenCalledWith(['student-1'], expect.objectContaining({
      title: 'Important faculty announcement: Readiness week',
      actionUrl: '/student/notifications',
      entityType: 'faculty-announcement',
      idempotencyKeyPrefix: 'faculty-announcement:faculty-1:announcement-1:v1',
    }));
    expect(audit.logAction).toHaveBeenCalledWith(expect.objectContaining({ action: 'FACULTY_ANNOUNCEMENT_PUBLISHED' }));
  });

  it('rejects students outside the faculty assignment scope', async () => {
    await expect(service.publish('faculty-1', {
      announcementId: 'announcement-2', title: 'Update', body: 'Here is the detailed update.',
      priority: 'NORMAL', publicationVersion: 1, studentIds: ['student-outside-scope'],
    })).rejects.toBeInstanceOf(ForbiddenException);
    expect(notifications.createForRecipients).not.toHaveBeenCalled();
  });

  it('uses the active assigned students when no specific recipients are supplied', async () => {
    await service.publish('faculty-1', {
      announcementId: 'announcement-3', title: 'General update', body: 'This message is for the whole cohort.',
      priority: 'NORMAL', publicationVersion: 1,
    });
    expect(notifications.createForRecipients).toHaveBeenCalledWith(['student-1', 'student-2'], expect.any(Object));
  });
});
