import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type DirectMessageDocument = HydratedDocument<DirectMessage>;

@Schema({ timestamps: true, collection: 'direct_messages' })
export class DirectMessage {
  @Prop({ type: Types.ObjectId, required: true, index: true })
  conversationId: Types.ObjectId;
  @Prop({ type: String, required: true, index: true }) senderId: string;
  @Prop({ type: String, required: true, index: true }) recipientId: string;
  @Prop({ type: String, required: true, trim: true, maxlength: 2000 })
  body: string;
  @Prop({ type: Date, default: null, index: true }) readAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export const DirectMessageSchema = SchemaFactory.createForClass(DirectMessage);
DirectMessageSchema.index({ conversationId: 1, createdAt: 1 });
DirectMessageSchema.index({ recipientId: 1, readAt: 1 });
