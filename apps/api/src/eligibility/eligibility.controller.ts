import { BadRequestException, Body, Controller, Get, Param, Patch, Post, Res, UploadedFile, UseGuards, Request, Query, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { EligibilityService } from './eligibility.service.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { UserRole } from '@placecampus/shared-types';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { AcademicRecordsService } from './academic-records/academic-records.service.js';
import { AcademicCorrectionDto } from './academic-records/dto/academic-correction.dto.js';
import { AcademicCorrectionStatusDto } from './academic-records/dto/academic-correction-status.dto.js';
import { ParseObjectIdPipe } from '../common/pipes/parse-object-id.pipe.js';
import type { Response } from 'express';

function validateCorrectionEvidence(file: any) {
  if (!file) return;
  const extensions: Record<string, string> = { '.pdf': 'application/pdf', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png' };
  const extension = String(file.originalname ?? '').slice(String(file.originalname ?? '').lastIndexOf('.')).toLocaleLowerCase();
  if (file.size > 5 * 1024 * 1024 || extensions[extension] !== file.mimetype) throw new BadRequestException('Supporting files must be a PDF, JPG, or PNG of 5 MB or smaller.');
  const bytes: Buffer = file.buffer;
  const valid = file.mimetype === 'application/pdf'
    ? bytes.subarray(0, 5).toString('ascii') === '%PDF-'
    : file.mimetype === 'image/jpeg'
      ? bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff
      : bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  if (!valid) throw new BadRequestException('The supporting file content does not match its file type.');
}

@Controller()
@UseGuards(JwtAuthGuard, RolesGuard)
export class EligibilityController {
  constructor(
    private readonly eligibilityService: EligibilityService,
    private readonly academicRecords: AcademicRecordsService,
  ) {}

  @Get('student/drives/:id/eligibility')
  @Roles(UserRole.STUDENT)
  getEligibility(@Param('id') id: string, @Request() req: any) {
    // We derive student identity securely from the JWT token
    return this.eligibilityService.calculateForStudent(id, req.user.id);
  }

  @Post('students/me/academic-corrections')
  @Roles(UserRole.STUDENT)
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 5 * 1024 * 1024, files: 1 } }))
  studentCorrectionRequest(@Body() dto: AcademicCorrectionDto, @UploadedFile() file: any, @CurrentUser() user: any) {
    const studentId = user.userId ?? user.id;
    validateCorrectionEvidence(file);
    return this.academicRecords.requestCorrection(studentId, studentId, user.role, dto.message, file);
  }

  @Get('placement/academic-records/corrections/:id/evidence')
  @Roles(UserRole.PLACEMENT_HEAD, UserRole.ADMIN)
  async correctionEvidence(@Param('id', ParseObjectIdPipe) id: string, @Res() response: Response) {
    const { evidence, buffer } = await this.academicRecords.correctionEvidence(id);
    const filename = String(evidence.originalName || 'academic-support-document').replace(/[\r\n"\\]/g, '_');
    response.setHeader('Content-Type', evidence.mimeType);
    response.setHeader('Content-Length', String(buffer.length));
    response.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('Cache-Control', 'private, no-store');
    response.send(buffer);
  }

  @Get('placement/drives/:id/eligible-students')
  @Roles(UserRole.PLACEMENT_OFFICER, UserRole.PLACEMENT_HEAD, UserRole.ADMIN)
  getEligibleStudents(@Param('id') id: string, @Query('search') search?: string, @Request() req?: any) {
    return this.eligibilityService.listForPlacement(id, search, req?.user?.role);
  }

  @Get('placement/students')
  @Roles(UserRole.PLACEMENT_OFFICER, UserRole.PLACEMENT_HEAD, UserRole.ADMIN)
  listPlacementStudents(@Query() query: any) {
    return this.academicRecords.listStudents(query);
  }

  @Get('placement/academic-records/summary')
  @Roles(UserRole.PLACEMENT_OFFICER, UserRole.PLACEMENT_HEAD, UserRole.ADMIN)
  academicSummary() {
    return this.academicRecords.summary();
  }

  @Get('placement/academic-records/source')
  @Roles(UserRole.PLACEMENT_OFFICER, UserRole.PLACEMENT_HEAD, UserRole.ADMIN)
  academicSourceStatus() {
    return this.academicRecords.sourceStatus();
  }

  @Get('placement/academic-records/history')
  @Roles(UserRole.PLACEMENT_HEAD, UserRole.ADMIN)
  academicSyncHistory() {
    return this.academicRecords.history();
  }

  @Post('placement/academic-records/sync')
  @Roles(UserRole.PLACEMENT_HEAD, UserRole.ADMIN)
  syncAcademicRecords(@CurrentUser() user: any) {
    return this.academicRecords.syncFromErp(user.userId, user.role);
  }

  @Post('placement/academic-records/import')
  @Roles(UserRole.PLACEMENT_HEAD, UserRole.ADMIN)
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 10 * 1024 * 1024, files: 1 } }))
  importAcademicRecords(@UploadedFile() file: any, @CurrentUser() user: any) {
    if (file && !['text/csv', 'application/vnd.ms-excel', 'application/csv', 'text/plain'].includes(file.mimetype)) {
      throw new BadRequestException('Upload a CSV file exported from the university academic system.');
    }
    return this.academicRecords.importOfficialCsv(file, user.userId, user.role);
  }

  @Get('placement/academic-records/corrections')
  @Roles(UserRole.PLACEMENT_HEAD, UserRole.ADMIN)
  academicCorrections() {
    return this.academicRecords.listCorrections();
  }

  @Patch('placement/academic-records/corrections/:id')
  @Roles(UserRole.PLACEMENT_HEAD, UserRole.ADMIN)
  updateAcademicCorrection(@Param('id', ParseObjectIdPipe) id: string, @Body() dto: AcademicCorrectionStatusDto) {
    return this.academicRecords.updateCorrectionStatus(id, dto.status);
  }

  @Get('placement/students/:studentId/academic-profile')
  @Roles(UserRole.PLACEMENT_OFFICER, UserRole.PLACEMENT_HEAD, UserRole.ADMIN)
  studentAcademicProfile(@Param('studentId') studentId: string) {
    return this.academicRecords.academicProfile(studentId);
  }

  @Post('placement/students/:studentId/academic-corrections')
  @Roles(UserRole.STUDENT, UserRole.PLACEMENT_HEAD, UserRole.ADMIN)
  requestAcademicCorrection(@Param('studentId') studentId: string, @Body() dto: AcademicCorrectionDto, @CurrentUser() user: any) {
    if (user.role === UserRole.STUDENT && user.userId !== studentId) throw new BadRequestException('Students can only request a correction for their own academic profile.');
    return this.academicRecords.requestCorrection(studentId, user.userId, user.role, dto.message);
  }
}
