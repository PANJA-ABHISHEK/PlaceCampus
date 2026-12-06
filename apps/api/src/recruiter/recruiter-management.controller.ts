import { Body, Controller, Get, Param, Patch, Query, UseGuards } from '@nestjs/common';
import { UserRole } from '@placecampus/shared-types';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { RecruiterReviewDto } from './dto/recruiter-review.dto.js';
import { RecruiterManagementService } from './recruiter-management.service.js';

@Controller('placement-head/recruiters')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.PLACEMENT_HEAD, UserRole.ADMIN)
export class RecruiterManagementController {
  constructor(private service: RecruiterManagementService) {}
  @Get() list(@Query('status') status?: string) { return this.service.list(status); }
  @Get(':id') get(@Param('id') id: string) { return this.service.get(id); }
  @Patch(':id/approve') approve(@Param('id') id: string, @CurrentUser() user: any) { return this.service.approve(id, user.userId); }
  @Patch(':id/reject') reject(@Param('id') id: string, @Body() dto: RecruiterReviewDto, @CurrentUser() user: any) { return this.service.reject(id, user.userId, dto.reason); }
  @Patch(':id/suspend') suspend(@Param('id') id: string, @Body() dto: RecruiterReviewDto, @CurrentUser() user: any) { return this.service.suspend(id, user.userId, dto.reason); }
}
