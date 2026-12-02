import { Controller, Get, Param, Patch, Req, UseGuards } from '@nestjs/common';
import { UserRole } from '@placecampus/shared-types';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { FacultyPortalService } from './faculty-portal.service.js';

@Controller('student/learning-assignments')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.STUDENT)
export class StudentLearningAssignmentsController {
  constructor(private readonly portal: FacultyPortalService) {}

  @Get()
  getMine(@Req() req: any) {
    return this.portal.getStudentLearningAssignments(req.user.id);
  }

  @Patch(':assignmentId/complete')
  complete(@Req() req: any, @Param('assignmentId') assignmentId: string) {
    return this.portal.completeStudentLearningAssignment(req.user.id, assignmentId);
  }
}
