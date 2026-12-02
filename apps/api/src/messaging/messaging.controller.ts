import {
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Body,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { MessagingService } from './messaging.service.js';
import { SendMessageDto } from './dto/send-message.dto.js';

@ApiTags('Messages')
@ApiBearerAuth()
@Controller('messages')
@UseGuards(JwtAuthGuard)
export class MessagingController {
  constructor(private readonly messaging: MessagingService) {}
  @Get('conversations') list(@CurrentUser() user: any) {
    return this.messaging.list(user.userId, user.role);
  }
  @Get('unread-count') unreadCount(@CurrentUser() user: any) {
    return this.messaging.unreadCount(user.userId, user.role);
  }
  @Get('conversations/:id/messages') history(
    @Param('id') id: string,
    @CurrentUser() user: any,
  ) {
    return this.messaging.history(id, user.userId, user.role);
  }
  @Post('conversations/:id/messages') send(
    @Param('id') id: string,
    @CurrentUser() user: any,
    @Body() dto: SendMessageDto,
  ) {
    return this.messaging.send(id, user.userId, user.role, dto.body);
  }
  @Patch('conversations/:id/read') markRead(
    @Param('id') id: string,
    @CurrentUser() user: any,
  ) {
    return this.messaging.markRead(id, user.userId, user.role);
  }
}
