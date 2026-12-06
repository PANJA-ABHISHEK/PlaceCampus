import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { UserRole } from '@placecampus/shared-types';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { UpdatePreparationItemStatusDto } from './dto/update-preparation-item-status.dto.js';
import { LearningResourceQueryDto, UpdateLearningProgressDto } from './dto/learning-resource.dto.js';
import { LearningResourcesService } from './learning-resources.service.js';
import { PreparationService } from './preparation.service.js';

@Controller('preparation')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.STUDENT)
export class PreparationController {
  constructor(
    private readonly preparationService: PreparationService,
    private readonly learningResources: LearningResourcesService,
  ) {}

  @Get('resources')
  getLearningResources(@Req() req: any, @Query() query: LearningResourceQueryDto) {
    return this.learningResources.list(req.user.id, query);
  }

  @Get('resources/progress')
  getLearningProgress(@Req() req: any) {
    return this.learningResources.getProgress(req.user.id);
  }

  @Patch('resources/:slug/progress')
  updateLearningProgress(@Param('slug') slug: string, @Body() dto: UpdateLearningProgressDto, @Req() req: any) {
    return this.learningResources.updateProgress(req.user.id, slug, dto.status, dto.driveId);
  }

  @Post('plans/drive/:driveId')
  createForDrive(@Param('driveId') driveId: string, @Req() req: any) {
    return this.preparationService.createForDrive(driveId, req.user.id);
  }

  @Get('plans/me')
  getMine(@Req() req: any) {
    return this.preparationService.getMine(req.user.id);
  }

  @Get('plans/:id')
  getOne(@Param('id') id: string, @Req() req: any) {
    return this.preparationService.getOwnedPlan(id, req.user.id);
  }

  @Patch('plans/:id/items/:itemId/status')
  updateItemStatus(
    @Param('id') id: string,
    @Param('itemId') itemId: string,
    @Body() dto: UpdatePreparationItemStatusDto,
    @Req() req: any,
  ) {
    return this.preparationService.updateItemStatus(
      id,
      itemId,
      req.user.id,
      dto.status,
    );
  }

  @Post('plans/:id/regenerate')
  regenerate(@Param('id') id: string, @Req() req: any) {
    return this.preparationService.regenerate(id, req.user.id);
  }
}
