import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';

export type RecruiterProfileDocument = RecruiterProfile & Document;

@Schema({ _id: false })
export class RecruiterApprovalEvent {
  @Prop({ required: true, enum: ['REGISTERED', 'APPROVED', 'REJECTED', 'SUSPENDED'] }) action: string;
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'User' }) actorId?: string;
  @Prop({ trim: true, maxlength: 2000 }) reason?: string;
  @Prop({ required: true, default: Date.now }) occurredAt: Date;
}
const RecruiterApprovalEventSchema = SchemaFactory.createForClass(RecruiterApprovalEvent);

@Schema({ timestamps: true, collection: 'recruiter_profiles' })
export class RecruiterProfile {
  @Prop({ default: false, index: true }) isDemoData?: boolean;
  @Prop({ type: String, index: true }) demoDatasetId?: string;
  @Prop({ required: true, unique: true, type: MongooseSchema.Types.ObjectId, ref: 'User', index: true }) recruiterId: string;
  @Prop({ required: true, type: MongooseSchema.Types.ObjectId, ref: 'PlacementCompany', index: true }) companyId: string;
  @Prop({ required: true, trim: true, maxlength: 160 }) companyName: string;
  @Prop({ required: true, trim: true, maxlength: 160 }) fullName: string;
  @Prop({ required: true, trim: true, lowercase: true, maxlength: 254, index: true }) workEmail: string;
  @Prop({ required: true, trim: true, maxlength: 40 }) contactPhone: string;
  @Prop({ required: true, trim: true, maxlength: 160 }) designation: string;
  @Prop({ trim: true, maxlength: 300 }) companyWebsite?: string;
  @Prop({ trim: true, maxlength: 1000 }) companyAddress?: string;
  @Prop({ trim: true, maxlength: 2000 }) verificationDetails?: string;
  @Prop({ type: String, enum: ['PENDING_APPROVAL', 'APPROVED', 'REJECTED', 'SUSPENDED'], default: 'PENDING_APPROVAL', index: true }) status: 'PENDING_APPROVAL' | 'APPROVED' | 'REJECTED' | 'SUSPENDED';
  @Prop({ trim: true, maxlength: 2000 }) rejectionReason?: string;
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'User' }) reviewedBy?: string;
  @Prop() reviewedAt?: Date;
  @Prop({ type: [RecruiterApprovalEventSchema], default: [] }) approvalHistory: RecruiterApprovalEvent[];
}

export const RecruiterProfileSchema = SchemaFactory.createForClass(RecruiterProfile);
RecruiterProfileSchema.index({ status: 1, createdAt: -1 });
RecruiterProfileSchema.index({ companyId: 1, status: 1 });
