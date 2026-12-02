import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';

export type PlacementOfferDocument = PlacementOffer & Document;

@Schema({ timestamps: true, collection: 'placement_offers' })
export class PlacementOffer {
  @Prop({ default: false, index: true }) isDemoData: boolean;
  @Prop({ type: String, index: true }) demoDatasetId?: string;

  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'PlacementApplication', required: true, index: true }) applicationId: string;
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'PlacementDrive', required: true, index: true }) driveId: string;
  @Prop({ type: String, required: true, index: true }) studentId: string;
  @Prop({ type: String, required: true, trim: true, maxlength: 160 }) companyName: string;
  @Prop({ type: String, required: true, trim: true, maxlength: 160 }) position: string;
  @Prop({ type: Number, required: true, min: 0 }) ctc: number;
  @Prop({ type: String, required: true, default: 'INR', enum: ['INR', 'USD', 'EUR', 'GBP'] }) currency: string;
  @Prop({ type: Date, required: true }) releasedAt: Date;
  @Prop({ type: Date }) joiningDate?: Date;
  @Prop({ type: Date }) acceptanceDeadline?: Date;
  @Prop({ type: Date }) respondedAt?: Date;
  @Prop({ type: Date }) joinedAt?: Date;
  @Prop({ type: String, trim: true, maxlength: 1000 }) declineReason?: string;
  @Prop({ type: String, required: true, enum: ['RELEASED', 'ACCEPTED', 'REJECTED', 'JOINED', 'NOT_JOINED'], default: 'RELEASED', index: true }) status: 'RELEASED' | 'ACCEPTED' | 'REJECTED' | 'JOINED' | 'NOT_JOINED';
  @Prop({ type: String, trim: true, maxlength: 2000 }) notes?: string;
  @Prop({ type: String, required: true }) createdBy: string;
}

export const PlacementOfferSchema = SchemaFactory.createForClass(PlacementOffer);
PlacementOfferSchema.index({ studentId: 1, createdAt: -1 });
