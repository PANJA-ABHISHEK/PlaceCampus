import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { FacultyAssignment, FacultyAssignmentSchema } from '../assignments/schemas/faculty-assignment.schema.js';
import { User, UserSchema } from '../users/schemas/user.schema.js';
import { AssignmentsModule } from '../assignments/assignments.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { AuditModule } from '../audit/audit.module.js';
import { FacultyAnnouncementsController } from './faculty-announcements.controller.js';
import { FacultyAnnouncementsService } from './faculty-announcements.service.js';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: FacultyAssignment.name, schema: FacultyAssignmentSchema },
      { name: User.name, schema: UserSchema },
    ]),
    AssignmentsModule,
    NotificationsModule,
    AuditModule,
  ],
  controllers: [FacultyAnnouncementsController],
  providers: [FacultyAnnouncementsService],
})
export class FacultyAnnouncementsModule {}
