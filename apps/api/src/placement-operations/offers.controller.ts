import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { UserRole } from '@placecampus/shared-types';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { ParseObjectIdPipe } from '../common/pipes/parse-object-id.pipe.js';
import { CreatePlacementOfferDto, UpdatePlacementOfferDto } from './dto/offer.dto.js';
import { PlacementOffersService } from './offers.service.js';

@Controller('placement/offers')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.PLACEMENT_OFFICER)
export class PlacementOffersController {
  constructor(private readonly offers: PlacementOffersService) {}
  @Get() list(@Query() query: { status?: string; driveId?: string; department?: string; search?: string; page?: string; limit?: string }) { return this.offers.list(query); }
  @Post() create(@Body() dto: CreatePlacementOfferDto, @CurrentUser() user: any) { return this.offers.create(dto, user.userId); }
  @Patch(':id') update(@Param('id', ParseObjectIdPipe) id: string, @Body() dto: UpdatePlacementOfferDto, @CurrentUser() user: any) { return this.offers.update(id, dto, user.userId); }
}
