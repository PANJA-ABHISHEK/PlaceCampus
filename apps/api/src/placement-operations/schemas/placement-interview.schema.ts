import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';

export type PlacementInterviewDocument = PlacementInterview & Document;

@Schema({ timestamps: true, collection: 'placement_interviews' })
export class PlacementInterview {
  @Prop({ default: false, index: true }) isDemoData: boolean;
  @Prop({ type: String, index: true }) demoDatasetId?: string;

  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'PlacementDrive', required: true, index: true }) driveId: string;
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'PlacementApplication', required: true, index: true }) applicationId: string;
  @Prop({ type: String, required: true, index: true }) studentId: string;
  @Prop({ type: Date, required: true, index: true }) startsAt: Date;
  @Prop({ type: Number, required: true, min: 15, max: 480, default: 60 }) durationMinutes: number;
  @Prop({ type: String, required: true, trim: true, maxlength: 80 }) round: string;
  @Prop({ type: String, required: true, enum: ['ONLINE', 'OFFLINE'] }) mode: 'ONLINE' | 'OFFLINE';
  @Prop({ type: String, trim: true, maxlength: 500 }) meetingUrl?: string;
  @Prop({ type: String, trim: true, maxlength: 300 }) venue?: string;
  @Prop({ type: String, trim: true, maxlength: 120 }) building?: string;
  @Prop({ type: String, trim: true, maxlength: 80 }) roomNumber?: string;
  @Prop({ type: String, trim: true, maxlength: 160 }) interviewerName?: string;
  @Prop({ type: String, trim: true, lowercase: true, maxlength: 254 }) interviewerEmail?: string;
  @Prop({ type: String, trim: true, maxlength: 2000 }) instructions?: string;
  @Prop({ type: String, required: true, enum: ['SCHEDULED', 'RESCHEDULED', 'COMPLETED', 'CANCELLED'], default: 'SCHEDULED', index: true }) status: 'SCHEDULED' | 'RESCHEDULED' | 'COMPLETED' | 'CANCELLED';
  @Prop({ type: String, trim: true, maxlength: 2000 }) feedback?: string;
  @Prop({ type: String, enum: ['ADVANCE', 'HOLD', 'DO_NOT_ADVANCE'] }) recommendation?: 'ADVANCE' | 'HOLD' | 'DO_NOT_ADVANCE';
  @Prop({ type: String, trim: true, maxlength: 500 }) cancellationReason?: string;
  @Prop({ type: String, required: true }) createdBy: string;
  @Prop({ type: String, required: true }) updatedBy: string;
  @Prop({ type: [Object], default: [] }) rescheduleHistory: Array<{ startsAt: Date; durationMinutes?: number; mode?: 'ONLINE' | 'OFFLINE'; meetingUrl?: string; venue?: string; building?: string; roomNumber?: string; reason: string; updatedBy: string; updatedAt: Date }>;
}

export const PlacementInterviewSchema = SchemaFactory.createForClass(PlacementInterview);
PlacementInterviewSchema.index({ applicationId: 1, startsAt: 1 });
PlacementInterviewSchema.index({ studentId: 1, status: 1, startsAt: 1 });
