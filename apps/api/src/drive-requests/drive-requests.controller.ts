import { BadRequestException, Body, Controller, Get, Param, Post, Query, Res, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { DriveRequestStatus, UserRole } from '@placecampus/shared-types';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { CreateDriveRequestDto, DriveRequestCommentDto, DriveRequestMessageDto, DriveRequestReviewDto } from './dto/drive-request.dto.js';
import { DriveRequestsService } from './drive-requests.service.js';

@ApiTags('Recruiter Drive Requests')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('recruiter/drive-requests')
@Roles(UserRole.RECRUITER)
export class RecruiterDriveRequestsController {
  constructor(private readonly requests: DriveRequestsService) {}

  @Post()
  create(@Body() dto: CreateDriveRequestDto, @CurrentUser() user: any) { return this.requests.create(dto, user.userId); }

  @Get()
  list(@CurrentUser() user: any) { return this.requests.listForRecruiter(user.userId); }

  @Get(':id')
  get(@Param('id') id: string, @CurrentUser() user: any) { return this.requests.getForRecruiter(id, user.userId); }

  @Post(':id/clarifications')
  reply(@Param('id') id: string, @Body() dto: DriveRequestMessageDto, @CurrentUser() user: any) { return this.requests.replyToClarification(id, user.userId, dto.message); }

  @Post(':id/resubmit')
  resubmit(@Param('id') id: string, @Body() dto: CreateDriveRequestDto, @CurrentUser() user: any) { return this.requests.resubmit(id, user.userId, dto); }

  @Post(':id/documents')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('file', {
    limits: { fileSize: 10 * 1024 * 1024, files: 1 },
    fileFilter: (_req, file, cb) => {
      const allowed = new Map([
        ['.pdf', 'application/pdf'],
        ['.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
        ['.doc', 'application/msword'],
      ]);
      const extension = file.originalname.slice(file.originalname.lastIndexOf('.')).toLowerCase();
      if (allowed.get(extension) !== file.mimetype) return cb(new BadRequestException('Upload a PDF, DOC, or DOCX document.'), false);
      cb(null, true);
    },
  }))
  upload(@Param('id') id: string, @UploadedFile() file: any, @CurrentUser() user: any) { return this.requests.uploadDocument(id, user.userId, file); }

  @Get(':id/documents/:fileId')
  async download(@Param('id') id: string, @Param('fileId') fileId: string, @CurrentUser() user: any, @Res() response: Response) {
    const { file, buffer } = await this.requests.downloadDocument(id, fileId, user.userId, false);
    response.setHeader('Content-Type', file.mimeType);
    response.setHeader('Content-Length', String(buffer.length));
    response.setHeader('Content-Disposition', `attachment; filename="${file.originalName.replace(/["\\\r\n]/g, '_')}"`);
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.send(buffer);
  }
}

@ApiTags('Placement Head Drive Requests')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('placement-head/requests')
@Roles(UserRole.PLACEMENT_HEAD)
export class PlacementHeadDriveRequestsController {
  constructor(private readonly requests: DriveRequestsService) {}

  @Get()
  list(@Query('status') status?: string) {
    if (status && !Object.values(DriveRequestStatus).includes(status as DriveRequestStatus)) throw new BadRequestException('Invalid request status');
    return this.requests.listForHead(status as DriveRequestStatus | undefined);
  }

  @Get(':id')
  get(@Param('id') id: string) { return this.requests.getForHead(id); }

  @Get(':id/documents/:fileId')
  async download(@Param('id') id: string, @Param('fileId') fileId: string, @CurrentUser() user: any, @Res() response: Response) {
    const { file, buffer } = await this.requests.downloadDocument(id, fileId, user.userId, true);
    response.setHeader('Content-Type', file.mimeType);
    response.setHeader('Content-Length', String(buffer.length));
    response.setHeader('Content-Disposition', `attachment; filename="${file.originalName.replace(/["\\\r\n]/g, '_')}"`);
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.send(buffer);
  }

  @Post(':id/clarifications')
  clarify(@Param('id') id: string, @Body() dto: DriveRequestMessageDto, @CurrentUser() user: any) { return this.requests.requestClarification(id, user.userId, dto.message); }

  @Post(':id/comments')
  comment(@Param('id') id: string, @Body() dto: DriveRequestCommentDto, @CurrentUser() user: any) { return this.requests.addInternalComment(id, user.userId, dto.comment); }

  @Post(':id/approve')
  approve(@Param('id') id: string, @CurrentUser() user: any) { return this.requests.approve(id, user.userId); }

  @Post(':id/reject')
  reject(@Param('id') id: string, @Body() dto: DriveRequestReviewDto, @CurrentUser() user: any) { return this.requests.reject(id, user.userId, dto.reason); }
}

@ApiTags('Placement Officer Drive Corrections')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('placement/officer/drive-requests')
@Roles(UserRole.PLACEMENT_OFFICER)
export class PlacementOfficerDriveRequestsController {
  constructor(private readonly requests: DriveRequestsService) {}

  @Get()
  list() { return this.requests.listForPlacementOfficer(); }

  @Post(':id/request-correction')
  requestCorrection(@Param('id') id: string, @Body() dto: DriveRequestMessageDto, @CurrentUser() user: any) {
    return this.requests.requestCorrectionFromOfficer(id, user.userId, dto.message);
  }
}
