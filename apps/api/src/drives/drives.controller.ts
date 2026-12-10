import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  UseGuards,
  Request,
} from '@nestjs/common';
import { ForbiddenException } from '@nestjs/common';
import { DrivesService } from './drives.service.js';
import { SchedulePlacementDriveDto, UpdatePlacementDriveDto } from './dto/placement-drive.dto.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { UserRole } from '@placecampus/shared-types';

@Controller()
@UseGuards(JwtAuthGuard, RolesGuard)
export class DrivesController {
  constructor(private readonly drivesService: DrivesService) {}

  // ==========================================
  // PLACEMENT OFFICER ROUTES
  // ==========================================

  @Post('placement/drives')
  @Roles(UserRole.PLACEMENT_OFFICER)
  create() {
    throw new ForbiddenException('Placement Officers cannot create placement drives. Recruiters must submit requests for Placement Head approval.');
  }

  @Get('placement/drives')
  @Roles(
    UserRole.PLACEMENT_OFFICER,
    UserRole.PLACEMENT_HEAD,
    UserRole.ADMIN,
  )
  findAllForPlacement(@Request() req: any) {
    return req.user.role === UserRole.PLACEMENT_OFFICER
      ? this.drivesService.findAllForPlacementOfficer()
      : this.drivesService.findAllForPlacement();
  }

  @Get('placement/drives/:id')
  @Roles(
    UserRole.PLACEMENT_OFFICER,
    UserRole.PLACEMENT_HEAD,
    UserRole.ADMIN,
  )
  findOneForPlacement(@Param('id') id: string, @Request() req: any) {
    return req.user.role === UserRole.PLACEMENT_OFFICER
      ? this.drivesService.findOneForPlacementOfficer(id)
      : this.drivesService.findOne(id);
  }

  @Patch('placement/drives/:id')
  @Roles(UserRole.PLACEMENT_OFFICER)
  update(@Param('id') id: string, @Body() updateDto: UpdatePlacementDriveDto, @Request() req: any) {
    return this.drivesService.update(id, updateDto, req.user.id ?? req.user.userId);
  }

  @Patch('placement/drives/:id/publish')
  @Roles(UserRole.PLACEMENT_OFFICER)
  publish(@Param('id') id: string, @Request() req: any) {
    return this.drivesService.publish(id, req.user.id ?? req.user.userId);
  }

  @Get('placement/drives/:id/publication-checklist')
  @Roles(UserRole.PLACEMENT_OFFICER)
  publicationChecklist(@Param('id') id: string) {
    return this.drivesService.publicationChecklist(id);
  }

  @Patch('placement/drives/:id/schedule')
  @Roles(UserRole.PLACEMENT_OFFICER)
  schedule(@Param('id') id: string, @Body() dto: SchedulePlacementDriveDto, @Request() req: any) {
    return this.drivesService.schedule(id, dto.scheduledPublishAt, req.user.id ?? req.user.userId);
  }

  @Patch('placement/drives/:id/close')
  @Roles(UserRole.PLACEMENT_OFFICER)
  close(@Param('id') id: string, @Request() req: any) {
    return this.drivesService.close(id, req.user.id ?? req.user.userId);
  }

  // ==========================================
  // STUDENT ROUTES
  // ==========================================

  @Get('student/drives')
  @Roles(UserRole.STUDENT)
  findAllForStudent(@Request() req: any) {
    return this.drivesService.findAllForStudent(req.user.id ?? req.user.userId);
  }

  @Get('student/drives/:id')
  @Roles(UserRole.STUDENT)
  findOneForStudent(@Param('id') id: string, @Request() req: any) {
    return this.drivesService.findOnePublished(id, req.user.id ?? req.user.userId);
  }
}
