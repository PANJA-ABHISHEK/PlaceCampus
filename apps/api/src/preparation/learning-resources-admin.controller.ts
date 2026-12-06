import { Body, Controller, Delete, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { UserRole } from '@placecampus/shared-types';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { LearningResourcesService } from './learning-resources.service.js';
import { UpdateLearningResourceDto, UpsertLearningResourceDto } from './dto/learning-resource.dto.js';

@Controller('placement/preparation/resources')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN, UserRole.PLACEMENT_OFFICER, UserRole.PLACEMENT_HEAD)
export class LearningResourcesAdminController {
  constructor(private readonly resources: LearningResourcesService) {}

  @Get()
  list() { return this.resources.adminList(); }

  @Get('progress')
  progress(@Query('page') page = '1', @Query('pageSize') pageSize = '25') {
    const parsedPage = Number(page);
    const parsedSize = Number(pageSize);
    return this.resources.adminProgress(Number.isInteger(parsedPage) && parsedPage > 0 ? parsedPage : 1, Number.isInteger(parsedSize) && parsedSize > 0 ? Math.min(parsedSize, 100) : 25);
  }

  @Get('analytics')
  analytics() { return this.resources.adminUsage(); }

  @Post()
  create(@Body() dto: UpsertLearningResourceDto) { return this.resources.create(dto); }

  @Patch(':slug')
  update(@Param('slug') slug: string, @Body() dto: UpdateLearningResourceDto) { return this.resources.update(slug, dto); }

  @Delete(':slug')
  archive(@Param('slug') slug: string) { return this.resources.archive(slug); }
}
