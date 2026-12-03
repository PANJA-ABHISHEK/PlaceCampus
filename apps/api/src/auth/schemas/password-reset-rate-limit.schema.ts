import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export type PasswordResetRateLimitDocument = PasswordResetRateLimit & Document;

@Schema({ collection: 'password_reset_rate_limits', timestamps: false })
export class PasswordResetRateLimit {
  /** HMAC of normalized email and requester IP; raw identifiers are never stored. */
  @Prop({ type: String, required: true })
  _id: string;

  @Prop({ required: true, default: 0 })
  requests: number;

  @Prop({ required: true })
  windowEndsAt: Date;
}

export const PasswordResetRateLimitSchema = SchemaFactory.createForClass(PasswordResetRateLimit);
PasswordResetRateLimitSchema.index({ windowEndsAt: 1 }, { expireAfterSeconds: 0 });
