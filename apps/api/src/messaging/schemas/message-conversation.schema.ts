import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type MessageConversationDocument = HydratedDocument<MessageConversation>;

@Schema({ timestamps: true, collection: 'message_conversations' })
export class MessageConversation {
  @Prop({ type: String, required: true, index: true }) studentId: string;
  @Prop({ type: String, required: true, index: true }) facultyUserId: string;
  @Prop({ type: Date }) lastMessageAt?: Date;
  @Prop({ type: String, maxlength: 180 }) lastMessagePreview?: string;
  createdAt: Date;
  updatedAt: Date;
}

export const MessageConversationSchema =
  SchemaFactory.createForClass(MessageConversation);
MessageConversationSchema.index(
  { studentId: 1, facultyUserId: 1 },
  { unique: true },
);
