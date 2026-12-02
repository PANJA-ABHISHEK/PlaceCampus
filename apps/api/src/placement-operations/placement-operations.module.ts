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

@Module({
  imports: [
    AuditModule,
    NotificationsModule,
    EligibilityModule,
    MongooseModule.forFeature([
      { name: PlacementCompany.name, schema: PlacementCompanySchema },
      { name: PlacementDrive.name, schema: PlacementDriveSchema },
      { name: User.name, schema: UserSchema },
      { name: PlacementApplication.name, schema: ApplicationSchema },
      { name: PlacementInterview.name, schema: PlacementInterviewSchema },
      { name: PlacementOffer.name, schema: PlacementOfferSchema },
    ]),
  ],
  controllers: [PlacementCompaniesController, PlacementInterviewsController, PlacementOffersController, StudentOffersController, PlacementOverviewController],
  providers: [PlacementCompaniesService, PlacementInterviewsService, PlacementOffersService, PlacementOverviewService],
  exports: [MongooseModule],
})
export class PlacementOperationsModule {}
