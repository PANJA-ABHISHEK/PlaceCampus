import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AuditModule } from '../audit/audit.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { PlacementDrive, PlacementDriveSchema } from '../drives/schemas/placement-drive.schema.js';
import { PlacementApplication, ApplicationSchema } from '../applications/schemas/application.schema.js';
import { User, UserSchema } from '../users/schemas/user.schema.js';
import { PlacementCompaniesController } from './companies.controller.js';
import { PlacementCompaniesService } from './companies.service.js';
import { PlacementCompany, PlacementCompanySchema } from './schemas/company.schema.js';
import { PlacementInterview, PlacementInterviewSchema } from './schemas/placement-interview.schema.js';
import { PlacementOffer, PlacementOfferSchema } from './schemas/placement-offer.schema.js';
import { PlacementInterviewsController } from './interviews.controller.js';
import { PlacementInterviewsService } from './interviews.service.js';
import { PlacementOffersController, StudentOffersController } from './offers.controller.js';
import { PlacementOffersService } from './offers.service.js';
import { EligibilityModule } from '../eligibility/eligibility.module.js';
import { PlacementOverviewController } from './overview.controller.js';
import { PlacementOverviewService } from './overview.service.js';
import { DrivesModule } from '../drives/drives.module.js';
import { StudentProfile, StudentProfileSchema } from '../students/schemas/student-profile.schema.js';
import { StudentPlacementInterviewsController } from './interviews.controller.js';
import { AuthModule } from '../auth/auth.module.js';
import { RecruiterProfile, RecruiterProfileSchema } from '../recruiter/schemas/recruiter-profile.schema.js';
import { AuditLog, AuditLogSchema } from '../audit/schemas/audit-log.schema.js';

@Module({
  imports: [
    AuditModule,
    AuthModule,
    NotificationsModule,
    EligibilityModule,
    DrivesModule,
    MongooseModule.forFeature([
      { name: PlacementCompany.name, schema: PlacementCompanySchema },
      { name: PlacementDrive.name, schema: PlacementDriveSchema },
      { name: User.name, schema: UserSchema },
      { name: StudentProfile.name, schema: StudentProfileSchema },
      { name: PlacementApplication.name, schema: ApplicationSchema },
      { name: PlacementInterview.name, schema: PlacementInterviewSchema },
      { name: PlacementOffer.name, schema: PlacementOfferSchema },
      { name: RecruiterProfile.name, schema: RecruiterProfileSchema },
      { name: AuditLog.name, schema: AuditLogSchema },
    ]),
  ],
  controllers: [PlacementCompaniesController, PlacementInterviewsController, StudentPlacementInterviewsController, PlacementOffersController, StudentOffersController, PlacementOverviewController],
  providers: [PlacementCompaniesService, PlacementInterviewsService, PlacementOffersService, PlacementOverviewService],
  exports: [MongooseModule],
})
export class PlacementOperationsModule {}
