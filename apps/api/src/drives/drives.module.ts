import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { DrivesService } from './drives.service.js';
import { DrivesController } from './drives.controller.js';
import {
  PlacementDrive,
  PlacementDriveSchema,
} from './schemas/placement-drive.schema.js';
import { DriveRequest, DriveRequestSchema } from '../drive-requests/schemas/drive-request.schema.js';
import { StudentProfile, StudentProfileSchema } from '../students/schemas/student-profile.schema.js';
import { StudentSkillProfile, StudentSkillProfileSchema } from '../skills/schemas/student-skill-profile.schema.js';
import { AuditModule } from '../audit/audit.module.js';
import { PlacementCompany, PlacementCompanySchema } from '../placement-operations/schemas/company.schema.js';

@Module({
  imports: [
    AuditModule,
    MongooseModule.forFeature([
      { name: PlacementDrive.name, schema: PlacementDriveSchema },
      { name: DriveRequest.name, schema: DriveRequestSchema },
      { name: StudentProfile.name, schema: StudentProfileSchema },
      { name: StudentSkillProfile.name, schema: StudentSkillProfileSchema },
      { name: PlacementCompany.name, schema: PlacementCompanySchema },
    ]),
  ],
  controllers: [DrivesController],
  providers: [DrivesService],
  exports: [DrivesService, MongooseModule],
})
export class DrivesModule {}
