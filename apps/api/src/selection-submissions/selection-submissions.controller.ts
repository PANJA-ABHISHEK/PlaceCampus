import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { UserRole } from '@placecampus/shared-types';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { CreateSelectionSubmissionDto, ReviewSelectionSubmissionDto } from './dto/selection-submission.dto.js';
import { SelectionSubmissionsService } from './selection-submissions.service.js';

@Controller()
@UseGuards(JwtAuthGuard, RolesGuard)
export class SelectionSubmissionsController {
  constructor(private readonly submissions: SelectionSubmissionsService) {}

  @Post('recruiter/selections')
  @Roles(UserRole.RECRUITER)
  submit(@Body() dto: CreateSelectionSubmissionDto, @CurrentUser() user: any) {
    return this.submissions.create(dto, user.userId);
  }

  @Get('recruiter/selections')
  @Roles(UserRole.RECRUITER)
  listRecruiter(@CurrentUser() user: any) {
    return this.submissions.listForRecruiter(user.userId);
  }

  @Get('placement-head/selections')
  @Roles(UserRole.PLACEMENT_HEAD)
  listForHead() {
    return this.submissions.listForHead();
  }

  @Get('placement-head/selections/:id')
  @Roles(UserRole.PLACEMENT_HEAD)
  getForHead(@Param('id') id: string) {
    return this.submissions.getForHead(id);
  }

  @Post('placement-head/selections/:id/review')
  @Roles(UserRole.PLACEMENT_HEAD)
  review(@Param('id') id: string, @Body() dto: ReviewSelectionSubmissionDto, @CurrentUser() user: any) {
    return this.submissions.review(id, dto, user.userId);
  }

  @Get('placement/selections')
  @Roles(UserRole.PLACEMENT_OFFICER)
  listForPlacementOfficer() {
    return this.submissions.listForPlacementOfficer();
  }

  @Post('placement/selections/:id/release')
  @Roles(UserRole.PLACEMENT_OFFICER)
  release(@Param('id') id: string, @CurrentUser() user: any) {
    return this.submissions.release(id, user.userId);
  }
}
