import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AuditModule } from '../audit/audit.module.js';
import { DrivesModule } from '../drives/drives.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { User, UserSchema } from '../users/schemas/user.schema.js';
import { DriveRequestsService } from './drive-requests.service.js';
import { PlacementHeadDriveRequestsController, RecruiterDriveRequestsController } from './drive-requests.controller.js';
import { DriveRequest, DriveRequestSchema } from './schemas/drive-request.schema.js';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: DriveRequest.name, schema: DriveRequestSchema },
      { name: User.name, schema: UserSchema },
    ]),
    DrivesModule,
    NotificationsModule,
    AuditModule,
  ],
  controllers: [RecruiterDriveRequestsController, PlacementHeadDriveRequestsController],
  providers: [DriveRequestsService],
  exports: [DriveRequestsService],
})
export class DriveRequestsModule {}
