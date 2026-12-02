import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import {
  Evidence,
  EvidenceSchema,
} from '../evidence/schemas/evidence.schema.js';
import {
  VerificationRecord,
  VerificationRecordSchema,
} from '../verification/schemas/verification-record.schema.js';
import {
  EvidenceExtraction,
  EvidenceExtractionSchema,
} from '../verification/schemas/evidence-extraction.schema.js';
import { AiAnalysis, AiAnalysisSchema } from '../verification/schemas/ai-analysis.schema.js';
import {
  ReadinessSnapshot,
  ReadinessSnapshotSchema,
} from '../readiness/schemas/readiness-snapshot.schema.js';
import {
  StudentSkillProfile,
  StudentSkillProfileSchema,
} from '../skills/schemas/student-skill-profile.schema.js';
import {
  MockInterview,
  MockInterviewSchema,
} from '../interviews/schemas/mock-interview.schema.js';
import { FacultyController, ReviewCoordinatorController } from './faculty.controller.js';
import { FacultyService } from './faculty.service.js';
import { FacultyPortalController } from './faculty-portal.controller.js';
import { FacultyPortalService } from './faculty-portal.service.js';
import { StorageModule } from '../storage/storage.module.js';
import { AssignmentsModule } from '../assignments/assignments.module.js';
import { AuditModule } from '../audit/audit.module.js';
import { VerificationModule } from '../verification/verification.module.js';
import { PreparationPlan, PreparationPlanSchema } from '../preparation/schemas/preparation-plan.schema.js';
import { StudentLearningAssignment, StudentLearningAssignmentSchema } from './schemas/student-learning-assignment.schema.js';
import { StudentLearningAssignmentsController } from './student-learning-assignments.controller.js';
import { PlacementDrive, PlacementDriveSchema } from '../drives/schemas/placement-drive.schema.js';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Evidence.name, schema: EvidenceSchema },
      { name: VerificationRecord.name, schema: VerificationRecordSchema },
      { name: EvidenceExtraction.name, schema: EvidenceExtractionSchema },
      { name: AiAnalysis.name, schema: AiAnalysisSchema },
      { name: ReadinessSnapshot.name, schema: ReadinessSnapshotSchema },
      { name: StudentSkillProfile.name, schema: StudentSkillProfileSchema },
      { name: MockInterview.name, schema: MockInterviewSchema },
      { name: PreparationPlan.name, schema: PreparationPlanSchema },
      { name: StudentLearningAssignment.name, schema: StudentLearningAssignmentSchema },
      { name: PlacementDrive.name, schema: PlacementDriveSchema },
    ]),
    StorageModule,
    // Also provides the User, StudentProfile and FacultyAssignment models.
    AssignmentsModule,
    AuditModule,
    VerificationModule,
  ],
  controllers: [FacultyPortalController, StudentLearningAssignmentsController, FacultyController, ReviewCoordinatorController],
  providers: [FacultyService, FacultyPortalService],
  exports: [FacultyService],
})
export class FacultyModule {}
