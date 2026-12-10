import { Controller, Get, UseGuards } from '@nestjs/common';
import { UserRole } from '@placecampus/shared-types';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { RecruiterCompanyService } from './recruiter-company.service.js';

@Controller('recruiter/company')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.RECRUITER)
export class RecruiterCompanyController {
  constructor(private readonly company: RecruiterCompanyService) {}
  @Get('profile') profile(@CurrentUser() user: any): Promise<any> { return this.company.profile(user.userId); }
  @Get('drives') drives(@CurrentUser() user: any): Promise<any> { return this.company.drives(user.userId); }
}
