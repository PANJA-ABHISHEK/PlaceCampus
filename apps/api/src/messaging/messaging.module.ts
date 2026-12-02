import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import {
  FacultyAssignment,
  FacultyAssignmentSchema,
} from '../assignments/schemas/faculty-assignment.schema.js';
import { User, UserSchema } from '../users/schemas/user.schema.js';
import { MessagingController } from './messaging.controller.js';
import { MessagingService } from './messaging.service.js';
import {
  DirectMessage,
  DirectMessageSchema,
} from './schemas/direct-message.schema.js';
import {
  MessageConversation,
  MessageConversationSchema,
} from './schemas/message-conversation.schema.js';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: MessageConversation.name, schema: MessageConversationSchema },
      { name: DirectMessage.name, schema: DirectMessageSchema },
      { name: FacultyAssignment.name, schema: FacultyAssignmentSchema },
      { name: User.name, schema: UserSchema },
    ]),
  ],
  controllers: [MessagingController],
  providers: [MessagingService],
})
export class MessagingModule {}
