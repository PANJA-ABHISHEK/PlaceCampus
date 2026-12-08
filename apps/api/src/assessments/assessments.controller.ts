import {
  Controller,
  Get,
  Post,
  Put,
  Body,
  Param,
  UseGuards,
  Query,
  Req,
} from '@nestjs/common';
import { AssessmentsService } from './assessments.service.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { UserRole } from '@placecampus/shared-types';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { FacultyAssessmentDraftDto, EvaluateFacultyAttemptDto, PublishFacultyAssessmentDto } from './dto/faculty-assessment.dto.js';
import { AssessmentGenerationDto, RegenerateAssessmentQuestionDto } from './dto/assessment-generation.dto.js';
import { AssessmentGenerationService } from './assessment-generation.service.js';

@Controller()
@UseGuards(JwtAuthGuard, RolesGuard)
export class AssessmentsController {
  constructor(private readonly assessmentsService: AssessmentsService, private readonly assessmentGeneration: AssessmentGenerationService) {}

  @Post('faculty/assessments/generate-questions')
  @Roles(UserRole.FACULTY)
  generateQuestions(@CurrentUser() user: any, @Body() dto: AssessmentGenerationDto) {
    return this.assessmentGeneration.generate(dto, undefined, user.userId);
  }

  @Post('faculty/assessments/regenerate-question')
  @Roles(UserRole.FACULTY)
  regenerateQuestion(@CurrentUser() user: any, @Body() dto: RegenerateAssessmentQuestionDto) {
    return this.assessmentGeneration.regenerate(dto, user.userId);
  }

  @Get('placement/assessment-results')
  @Roles(UserRole.PLACEMENT_OFFICER)
  getPlacementResults(@Query() query: { search?: string; department?: string; status?: string; assessmentId?: string; from?: string; to?: string; page?: string; limit?: string }) {
    return this.assessmentsService.getPlacementResults(query);
  }

  @Get('assessments')
  @Roles(UserRole.STUDENT)
  async getActiveAssessments(@Req() req: any) {
    return this.assessmentsService.getActiveAssessments(req.user.userId);
  }

  @Get('assessments/:id')
  @Roles(UserRole.STUDENT)
  async getAssessmentById(@Param('id') id: string, @Req() req: any) {
    return this.assessmentsService.getAssessmentById(id, req.user.userId);
  }

  @Get('student/assessments')
  @Roles(UserRole.STUDENT)
  async getStudentAttemptHistory(@Req() req: any) {
    return this.assessmentsService.getStudentAttemptHistory(req.user.id);
  }

  @Get('faculty/assessments/targets')
  @Roles(UserRole.FACULTY)
  getFacultyAssessmentTargets(@CurrentUser() user: any) {
    return this.assessmentsService.getFacultyAssessmentTargets(user.userId);
  }

  @Get('faculty/assessments/analytics')
  @Roles(UserRole.FACULTY)
  getFacultyAssessmentAnalytics(@CurrentUser() user: any) {
    return this.assessmentsService.getFacultyAssessmentAnalytics(user.userId);
  }

  @Get('faculty/assessment-submissions')
  @Roles(UserRole.FACULTY)
  getAllFacultySubmissions(@CurrentUser() user: any, @Query() query: { search?: string; assessmentId?: string; course?: string; department?: string; semester?: string; status?: string; sort?: string; page?: string; limit?: string }) {
    return this.assessmentsService.listFacultySubmissions(user.userId, query);
  }

  @Get('faculty/assessments')
  @Roles(UserRole.FACULTY)
  listFacultyAssessments(@CurrentUser() user: any) {
    return this.assessmentsService.listFacultyAssessments(user.userId);
  }

  @Post('faculty/assessments')
  @Roles(UserRole.FACULTY)
  saveFacultyDraft(@CurrentUser() user: any, @Body() dto: FacultyAssessmentDraftDto) {
    return this.assessmentsService.saveFacultyDraft(user.userId, dto);
  }

  @Put('faculty/assessments/:id')
  @Roles(UserRole.FACULTY)
  updateFacultyDraft(@CurrentUser() user: any, @Param('id') id: string, @Body() dto: FacultyAssessmentDraftDto) {
    return this.assessmentsService.saveFacultyDraft(user.userId, dto, id);
  }

  @Get('faculty/assessments/:id')
  @Roles(UserRole.FACULTY)
  getFacultyAssessment(@CurrentUser() user: any, @Param('id') id: string) {
    return this.assessmentsService.getFacultyAssessment(user.userId, id);
  }

  @Post('faculty/assessments/:id/publish')
  @Roles(UserRole.FACULTY)
  publishFacultyAssessment(@CurrentUser() user: any, @Param('id') id: string, @Body() dto: PublishFacultyAssessmentDto) {
    return this.assessmentsService.publishFacultyAssessment(user.userId, id, dto.selectedStudentIds ?? []);
  }

  @Get('faculty/assessments/:id/submissions')
  @Roles(UserRole.FACULTY)
  getFacultySubmissions(@CurrentUser() user: any, @Param('id') id: string) {
    return this.assessmentsService.getFacultySubmissions(user.userId, id);
  }

  @Post('faculty/assessments/:id/results/publish')
  @Roles(UserRole.FACULTY)
  publishFacultyResults(@CurrentUser() user: any, @Param('id') id: string) {
    return this.assessmentsService.publishFacultyResults(user.userId, id);
  }

  @Post('faculty/assessments/attempts/:attemptId/evaluate')
  @Roles(UserRole.FACULTY)
  evaluateFacultyAttempt(@CurrentUser() user: any, @Param('attemptId') attemptId: string, @Body() dto: EvaluateFacultyAttemptDto) {
    return this.assessmentsService.evaluateFacultyAttempt(user.userId, attemptId, dto);
  }

  @Get('student/assessments/:attemptId')
  @Roles(UserRole.STUDENT)
  async getAttemptById(@Param('attemptId') attemptId: string, @Req() req: any) {
    return this.assessmentsService.getAttemptById(attemptId, req.user.id);
  }

  @Put('student/assessments/:attemptId/answers')
  @Roles(UserRole.STUDENT)
  saveAnswers(@Param('attemptId') attemptId: string, @Req() req: any, @Body() payload: { answers: Record<string, string> }) {
    return this.assessmentsService.saveAttemptAnswers(attemptId, req.user.userId, payload.answers);
  }

  @Post('assessments/:id/start')
  @Roles(UserRole.STUDENT)
  async startAssessment(@Param('id') id: string, @Req() req: any) {
    return this.assessmentsService.startAssessment(id, req.user.id);
  }

  @Post('student/assessments/:attemptId/submit')
  @Roles(UserRole.STUDENT)
  async submitAssessment(
    @Param('attemptId') attemptId: string,
    @Body() payload: { answers: Record<string, string> },
    @Req() req: any,
  ) {
    return this.assessmentsService.submitAssessment(
      attemptId,
      req.user.id,
      payload,
    );
  }
}
