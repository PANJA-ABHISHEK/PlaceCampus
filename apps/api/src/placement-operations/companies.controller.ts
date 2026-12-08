import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { UserRole } from '@placecampus/shared-types';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { ParseObjectIdPipe } from '../common/pipes/parse-object-id.pipe.js';
import { CreatePlacementCompanyDto, UpdatePlacementCompanyDto } from './dto/company.dto.js';
import { PlacementCompaniesService } from './companies.service.js';

@Controller('placement/companies')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.PLACEMENT_OFFICER)
export class PlacementCompaniesController {
  constructor(private readonly companies: PlacementCompaniesService) {}

  @Get()
  list(@Query() query: { search?: string; status?: string; industry?: string; sort?: string; page?: string; limit?: string }) { return this.companies.list(query); }

  @Get(':id')
  findOne(@Param('id', ParseObjectIdPipe) id: string): Promise<any> { return this.companies.findOne(id); }

  @Post()
  create(@Body() dto: CreatePlacementCompanyDto, @CurrentUser() user: any) { return this.companies.create(dto, user.userId); }

  @Patch(':id')
  update(@Param('id', ParseObjectIdPipe) id: string, @Body() dto: UpdatePlacementCompanyDto, @CurrentUser() user: any) { return this.companies.update(id, dto, user.userId); }
}
