import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AssessmentsService } from './assessments.service.js';
import { AssessmentsController } from './assessments.controller.js';
import { Assessment, AssessmentSchema } from './schemas/assessment.schema.js';
import {
  AssessmentAttempt,
  AssessmentAttemptSchema,
} from './schemas/assessment-attempt.schema.js';
import { StudentProfile, StudentProfileSchema } from '../students/schemas/student-profile.schema.js';
import { User, UserSchema } from '../users/schemas/user.schema.js';
import { FacultyAssignment, FacultyAssignmentSchema } from '../assignments/schemas/faculty-assignment.schema.js';
import { AssignmentsModule } from '../assignments/assignments.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { AuditModule } from '../audit/audit.module.js';
import { AssessmentGenerationService } from './assessment-generation.service.js';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Assessment.name, schema: AssessmentSchema },
      { name: AssessmentAttempt.name, schema: AssessmentAttemptSchema },
      { name: StudentProfile.name, schema: StudentProfileSchema },
      { name: User.name, schema: UserSchema },
      { name: FacultyAssignment.name, schema: FacultyAssignmentSchema },
    ]),
    AssignmentsModule,
    NotificationsModule,
    AuditModule,
  ],
  controllers: [AssessmentsController],
  providers: [AssessmentsService, AssessmentGenerationService],
  exports: [AssessmentsService],
})
export class AssessmentsModule {}
