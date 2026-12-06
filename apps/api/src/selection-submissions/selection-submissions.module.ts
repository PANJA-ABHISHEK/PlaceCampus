import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { ApplicationsModule } from '../applications/applications.module.js';
import { PlacementApplication, ApplicationSchema } from '../applications/schemas/application.schema.js';
import { AuditModule } from '../audit/audit.module.js';
import { DrivesModule } from '../drives/drives.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { RecruiterAccessModule } from '../recruiter-access/recruiter-access.module.js';
import { RecruiterProfile, RecruiterProfileSchema } from '../recruiter/schemas/recruiter-profile.schema.js';
import { User, UserSchema } from '../users/schemas/user.schema.js';
import { SelectionSubmission, SelectionSubmissionSchema } from './schemas/selection-submission.schema.js';
import { SelectionSubmissionsController } from './selection-submissions.controller.js';
import { SelectionSubmissionsService } from './selection-submissions.service.js';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: SelectionSubmission.name, schema: SelectionSubmissionSchema },
      { name: PlacementApplication.name, schema: ApplicationSchema },
      { name: RecruiterProfile.name, schema: RecruiterProfileSchema },
      { name: User.name, schema: UserSchema },
    ]),
    ApplicationsModule,
    DrivesModule,
    RecruiterAccessModule,
    NotificationsModule,
    AuditModule,
  ],
  controllers: [SelectionSubmissionsController],
  providers: [SelectionSubmissionsService],
})
export class SelectionSubmissionsModule {}
