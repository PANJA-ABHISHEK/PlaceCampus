import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AuditModule } from '../audit/audit.module.js';
import { DrivesModule } from '../drives/drives.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { User, UserSchema } from '../users/schemas/user.schema.js';
import { DriveRequestsService } from './drive-requests.service.js';
import { PlacementHeadDriveRequestsController, PlacementOfficerDriveRequestsController, RecruiterDriveRequestsController } from './drive-requests.controller.js';
import { DriveRequest, DriveRequestSchema } from './schemas/drive-request.schema.js';
import { RecruiterProfile, RecruiterProfileSchema } from '../recruiter/schemas/recruiter-profile.schema.js';
import { PlacementCompany, PlacementCompanySchema } from '../placement-operations/schemas/company.schema.js';
import { Skill, SkillSchema } from '../skills/schemas/skill.schema.js';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: DriveRequest.name, schema: DriveRequestSchema },
      { name: User.name, schema: UserSchema },
      { name: RecruiterProfile.name, schema: RecruiterProfileSchema },
      { name: PlacementCompany.name, schema: PlacementCompanySchema },
      { name: Skill.name, schema: SkillSchema },
    ]),
    DrivesModule,
    NotificationsModule,
    AuditModule,
  ],
  controllers: [RecruiterDriveRequestsController, PlacementHeadDriveRequestsController, PlacementOfficerDriveRequestsController],
  providers: [DriveRequestsService],
  exports: [DriveRequestsService],
})
export class DriveRequestsModule {}
