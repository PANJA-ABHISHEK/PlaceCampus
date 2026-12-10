import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AssessmentsModule } from '../assessments/assessments.module.js';
import { MatchingModule } from '../matching/matching.module.js';
import { DrivesModule } from '../drives/drives.module.js';
import { SkillsModule } from '../skills/skills.module.js';
import { PreparationController } from './preparation.controller.js';
import { PreparationService } from './preparation.service.js';
import { LearningResourcesService } from './learning-resources.service.js';
import { LearningResourcesAdminController } from './learning-resources-admin.controller.js';
import {
  PreparationPlan,
  PreparationPlanSchema,
} from './schemas/preparation-plan.schema.js';
import { LearningResource, LearningResourceSchema } from './schemas/learning-resource.schema.js';
import { LearningProgress, LearningProgressSchema } from './schemas/learning-progress.schema.js';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: PreparationPlan.name, schema: PreparationPlanSchema },
      { name: LearningResource.name, schema: LearningResourceSchema },
      { name: LearningProgress.name, schema: LearningProgressSchema },
    ]),
    MatchingModule,
    DrivesModule,
    AssessmentsModule,
    SkillsModule,
  ],
  controllers: [PreparationController, LearningResourcesAdminController],
  providers: [PreparationService, LearningResourcesService],
  exports: [PreparationService],
})
export class PreparationModule {}
