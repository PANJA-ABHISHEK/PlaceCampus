import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Patch,
  Post,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiConsumes,
} from '@nestjs/swagger';
import type { Response } from 'express';
import { StudentsService } from './students.service.js';
import { UpdateStudentProfileDto } from './dto/update-student-profile.dto.js';
import { UpdateStudentPreferencesDto } from './dto/update-student-preferences.dto.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { UserRole } from '@placecampus/shared-types';
import type { UserReference } from '@placecampus/shared-types';

@ApiTags('Students')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.STUDENT)
@Controller('students')
export class StudentsController {
  constructor(private readonly studentsService: StudentsService) {}

  @Get('me/profile')
  @ApiOperation({ summary: 'Get the current student profile' })
  @ApiResponse({
    status: 200,
    description: 'Student profile retrieved successfully',
  })
  async getMyProfile(@CurrentUser() user: UserReference) {
    const profile = await this.studentsService.getProfileByUserId(user.id);
    return { success: true, data: profile };
  }

  @Patch('me/profile')
  @ApiOperation({ summary: 'Update the current student profile' })
  @ApiResponse({
    status: 200,
    description: 'Student profile updated successfully',
  })
  async updateMyProfile(
    @CurrentUser() user: UserReference,
    @Body() updateDto: UpdateStudentProfileDto,
  ) {
    const profile = await this.studentsService.updateProfile(
      user.id,
      updateDto,
    );
    return { success: true, data: profile };
  }

  @Post('me/profile/photo')
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Upload or replace the current student profile picture' })
  @UseInterceptors(FileInterceptor('file', {
    limits: { fileSize: 5 * 1024 * 1024, files: 1 },
    fileFilter: (_request, file, callback) => {
      const extension = file.originalname.slice(file.originalname.lastIndexOf('.')).toLowerCase();
      const allowed: Record<string, string> = {
        '.jpg': 'image/jpeg',
        '.jpeg': 'image/jpeg',
        '.png': 'image/png',
        '.webp': 'image/webp',
      };
      if (allowed[extension] !== file.mimetype) {
        callback(new BadRequestException('Use a JPG, PNG, or WebP image with a matching file extension.'), false);
        return;
      }
      callback(null, true);
    },
  }))
  async uploadProfilePicture(
    @CurrentUser() user: UserReference,
    @UploadedFile() file: any,
  ) {
    const profile = await this.studentsService.saveProfilePicture(user.id, file);
    return { success: true, data: profile };
  }

  @Get('me/profile/photo')
  @ApiOperation({ summary: 'Read the current student profile picture' })
  async getProfilePicture(
    @CurrentUser() user: UserReference,
    @Res() response: Response,
  ) {
    const picture = await this.studentsService.getProfilePicture(user.id);
    response.setHeader('Content-Type', picture.mimeType);
    response.setHeader('Content-Length', String(picture.buffer.length));
    response.setHeader('Content-Disposition', 'inline; filename="profile-picture"');
    response.setHeader('Cache-Control', 'private, no-store');
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.send(picture.buffer);
  }

  @Delete('me/profile/photo')
  @ApiOperation({ summary: 'Remove the current student profile picture' })
  async removeProfilePicture(@CurrentUser() user: UserReference) {
    const profile = await this.studentsService.removeProfilePicture(user.id);
    return { success: true, data: profile };
  }

  @Get('me/settings')
  @ApiOperation({ summary: 'Get account details and preferences for the current student' })
  getMySettings(@CurrentUser() user: UserReference) {
    return this.studentsService.getSettings(user.id);
  }

  @Patch('me/preferences')
  @ApiOperation({ summary: 'Update notification, privacy and appearance preferences' })
  updateMyPreferences(
    @CurrentUser() user: UserReference,
    @Body() dto: UpdateStudentPreferencesDto,
  ) {
    return this.studentsService.updatePreferences(user.id, dto);
  }
}
