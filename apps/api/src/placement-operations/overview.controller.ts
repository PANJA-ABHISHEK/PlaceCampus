import { Controller, Get, UseGuards } from '@nestjs/common';
import { UserRole } from '@placecampus/shared-types';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { PlacementOverviewService } from './overview.service.js';

@Controller('placement/overview')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.PLACEMENT_OFFICER)
export class PlacementOverviewController {
  constructor(private readonly overview: PlacementOverviewService) {}
  @Get() get() { return this.overview.get(); }
}
