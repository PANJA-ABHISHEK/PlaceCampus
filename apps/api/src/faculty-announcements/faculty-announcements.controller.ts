import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import { UserRole } from '@placecampus/shared-types';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { PublishFacultyAnnouncementDto } from './dto/publish-faculty-announcement.dto.js';
import { FacultyAnnouncementsService } from './faculty-announcements.service.js';

@Controller('faculty/announcements')
@UseGuards(JwtAuthGuard, RolesGuard)
export class FacultyAnnouncementsController {
  constructor(private readonly announcements: FacultyAnnouncementsService) {}

  @Post('publish')
  @Roles(UserRole.FACULTY)
  publish(@CurrentUser() user: any, @Body() dto: PublishFacultyAnnouncementDto) {
    return this.announcements.publish(user.userId, dto);
  }
}
