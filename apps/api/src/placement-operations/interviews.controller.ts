import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { UserRole } from '@placecampus/shared-types';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { ParseObjectIdPipe } from '../common/pipes/parse-object-id.pipe.js';
import { CancelPlacementInterviewDto, ReschedulePlacementInterviewDto, SchedulePlacementInterviewDto } from './dto/interview.dto.js';
import { PlacementInterviewsService } from './interviews.service.js';

@Controller('placement/interviews')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.PLACEMENT_OFFICER)
export class PlacementInterviewsController {
  constructor(private readonly interviews: PlacementInterviewsService) {}
  @Get('summary') summary() { return this.interviews.summary(); }
  @Get() list(@Query() query: { status?: string; driveId?: string; round?: string; search?: string; date?: string; from?: string; to?: string; page?: string; limit?: string }) { return this.interviews.list(query); }
  @Post() schedule(@Body() dto: SchedulePlacementInterviewDto, @CurrentUser() user: any) { return this.interviews.schedule(dto, user.userId); }
  @Patch(':id/reschedule') reschedule(@Param('id', ParseObjectIdPipe) id: string, @Body() dto: ReschedulePlacementInterviewDto, @CurrentUser() user: any) { return this.interviews.reschedule(id, dto, user.userId); }
  @Patch(':id/cancel') cancel(@Param('id', ParseObjectIdPipe) id: string, @Body() dto: CancelPlacementInterviewDto, @CurrentUser() user: any) { return this.interviews.cancel(id, dto, user.userId); }
}

@Controller('student/placement-interviews')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.STUDENT)
export class StudentPlacementInterviewsController {
  constructor(private readonly interviews: PlacementInterviewsService) {}
  @Get() list(@CurrentUser() user: any) { return this.interviews.forStudent(user.userId); }
}
