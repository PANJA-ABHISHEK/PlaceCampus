import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { FacultyAssignment } from '../assignments/schemas/faculty-assignment.schema.js';
import { User } from '../users/schemas/user.schema.js';
import { UserRole, NotificationType } from '@placecampus/shared-types';
import { NotificationsService } from '../notifications/notifications.service.js';
import { AuditService } from '../audit/audit.service.js';
import type { PublishFacultyAnnouncementDto } from './dto/publish-faculty-announcement.dto.js';

@Injectable()
export class FacultyAnnouncementsService {
  constructor(
    @InjectModel(FacultyAssignment.name) private readonly assignments: Model<any>,
    @InjectModel(User.name) private readonly users: Model<any>,
    private readonly notifications: NotificationsService,
    private readonly audit: AuditService,
  ) {}

  async publish(facultyId: string, dto: PublishFacultyAnnouncementDto) {
    const faculty: any = await this.users.findOne({ _id: facultyId, $or: [{ role: UserRole.FACULTY }, { roles: UserRole.FACULTY }] }).select('fullName isActive').lean().exec();
    if (!faculty || !faculty.isActive) throw new NotFoundException('Faculty account not found.');
    const now = new Date();
    const assignments = await this.assignments.find({
      facultyUserId: facultyId,
      status: 'ACTIVE',
      validFrom: { $lte: now },
      $or: [{ validTo: null }, { validTo: { $exists: false } }, { validTo: { $gt: now } }],
    }).select('studentId').lean().exec();
    const assignedIds = [...new Set(assignments.map((assignment: any) => String(assignment.studentId)))];
    const activeStudents = await this.users.find({
      _id: { $in: assignedIds },
      isActive: true,
      $or: [{ role: UserRole.STUDENT }, { roles: UserRole.STUDENT }],
    }).select('_id').lean().exec();
    const activeAssignedIds = new Set(activeStudents.map((student: any) => String(student._id)));
    const requestedIds = [...new Set(dto.studentIds ?? [])];
    if (requestedIds.some((id) => !activeAssignedIds.has(id))) {
      throw new ForbiddenException('Announcements can only target your active assigned students.');
    }
    const recipients = requestedIds.length ? requestedIds : [...activeAssignedIds];
    if (!recipients.length) throw new BadRequestException('You do not have any active assigned students to notify.');

    const priority = dto.priority === 'NORMAL'
      ? ''
      : `${dto.priority[0]}${dto.priority.slice(1).toLowerCase()} `;
    const notificationsCreated = await this.notifications.createForRecipients(recipients, {
      type: NotificationType.FACULTY_ANNOUNCEMENT,
      title: `${priority}faculty announcement: ${dto.title}`,
      message: dto.body.trim().slice(0, 500),
      actionUrl: '/student/notifications',
      entityType: 'faculty-announcement',
      entityId: dto.announcementId,
      idempotencyKeyPrefix: `faculty-announcement:${facultyId}:${dto.announcementId}:v${dto.publicationVersion}`,
    });
    await this.audit.logAction({
      actorId: facultyId,
      actorRole: UserRole.FACULTY,
      action: 'FACULTY_ANNOUNCEMENT_PUBLISHED',
      resourceType: 'FacultyAnnouncement',
      reason: `Published to ${recipients.length} assigned student(s).`,
      metadata: { announcementId: dto.announcementId, priority: dto.priority, recipients: recipients.length, notificationsCreated },
    });
    return { recipientCount: recipients.length, notificationsCreated };
  }
}
