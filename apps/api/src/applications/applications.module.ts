import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { ApplicationsService } from './applications.service.js';
import { ApplicationsController } from './applications.controller.js';
import {
  PlacementApplication,
  ApplicationSchema,
} from './schemas/application.schema.js';
import { DrivesModule } from '../drives/drives.module.js';
import { EligibilityModule } from '../eligibility/eligibility.module.js';
import { MatchingModule } from '../matching/matching.module.js';
import { ReadinessModule } from '../readiness/readiness.module.js';
import { AuditModule } from '../audit/audit.module.js';
import { RecruiterAccessModule } from '../recruiter-access/recruiter-access.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { UsersModule } from '../users/users.module.js';
import { RecruiterProfile, RecruiterProfileSchema } from '../recruiter/schemas/recruiter-profile.schema.js';
import { User, UserSchema } from '../users/schemas/user.schema.js';
import { DriveRequest, DriveRequestSchema } from '../drive-requests/schemas/drive-request.schema.js';
import { CandidateForwardingService } from './candidate-forwarding.service.js';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: PlacementApplication.name, schema: ApplicationSchema },
    ]),
    DrivesModule,
    EligibilityModule,
    MatchingModule,
    ReadinessModule,
    AuditModule,
    RecruiterAccessModule,
    NotificationsModule,
    UsersModule,
    MongooseModule.forFeature([
      { name: RecruiterProfile.name, schema: RecruiterProfileSchema },
      { name: User.name, schema: UserSchema },
      { name: DriveRequest.name, schema: DriveRequestSchema },
    ]),
  ],
  controllers: [ApplicationsController],
  providers: [ApplicationsService, CandidateForwardingService],
  exports: [ApplicationsService],
})
export class ApplicationsModule {}
