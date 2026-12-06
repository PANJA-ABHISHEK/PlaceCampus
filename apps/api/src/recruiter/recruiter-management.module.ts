import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AuditModule } from '../audit/audit.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { RefreshSession, RefreshSessionSchema } from '../auth/schemas/refresh-session.schema.js';
import { User, UserSchema } from '../users/schemas/user.schema.js';
import { PlacementCompany, PlacementCompanySchema } from '../placement-operations/schemas/company.schema.js';
import { RecruiterProfile, RecruiterProfileSchema } from './schemas/recruiter-profile.schema.js';
import { RecruiterManagementController } from './recruiter-management.controller.js';
import { RecruiterManagementService } from './recruiter-management.service.js';

@Module({
  imports: [AuditModule, NotificationsModule, MongooseModule.forFeature([
    { name: RecruiterProfile.name, schema: RecruiterProfileSchema },
    { name: User.name, schema: UserSchema },
    { name: PlacementCompany.name, schema: PlacementCompanySchema },
    { name: RefreshSession.name, schema: RefreshSessionSchema },
  ])],
  controllers: [RecruiterManagementController],
  providers: [RecruiterManagementService],
})
export class RecruiterManagementModule {}
