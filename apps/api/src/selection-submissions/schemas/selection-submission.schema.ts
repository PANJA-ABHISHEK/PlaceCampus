import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';
import { RecruiterDecision } from '../dto/selection-submission.dto.js';

export type SelectionSubmissionDocument = SelectionSubmission & Document;

@Schema({ _id: false })
export class SelectionSubmissionDecision {
  @Prop({ required: true, type: MongooseSchema.Types.ObjectId, ref: 'PlacementApplication' }) applicationId: string;
  @Prop({ type: String, required: true, enum: Object.values(RecruiterDecision) }) decision: RecruiterDecision;
  @Prop({ min: 0, max: 100 }) score?: number;
  @Prop({ trim: true, maxlength: 2000 }) note?: string;
}
const SelectionSubmissionDecisionSchema = SchemaFactory.createForClass(SelectionSubmissionDecision);

@Schema({ timestamps: true, collection: 'selection_submissions' })
export class SelectionSubmission {
  @Prop({ required: true, type: MongooseSchema.Types.ObjectId, ref: 'PlacementDrive', index: true }) driveId: string;
  @Prop({ required: true, type: MongooseSchema.Types.ObjectId, ref: 'PlacementCompany', index: true }) companyId: string;
  @Prop({ required: true, type: MongooseSchema.Types.ObjectId, ref: 'User', index: true }) recruiterId: string;
  @Prop({ required: true, trim: true, maxlength: 120 }) roundName: string;
  @Prop({ required: true, enum: ['PENDING_HEAD_REVIEW', 'RETURNED_TO_RECRUITER', 'APPROVED_BY_HEAD', 'RELEASED'], default: 'PENDING_HEAD_REVIEW', index: true }) status: string;
  @Prop({ type: [SelectionSubmissionDecisionSchema], required: true, validate: [(items: unknown[]) => items.length > 0, 'At least one candidate decision is required'] }) decisions: SelectionSubmissionDecision[];
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'User' }) reviewedBy?: string;
  @Prop() reviewedAt?: Date;
  @Prop({ trim: true, maxlength: 2000 }) reviewReason?: string;
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'User' }) releasedBy?: string;
  @Prop() releasedAt?: Date;
}

export const SelectionSubmissionSchema = SchemaFactory.createForClass(SelectionSubmission);
SelectionSubmissionSchema.index({ companyId: 1, recruiterId: 1, createdAt: -1 });
SelectionSubmissionSchema.index({ status: 1, createdAt: -1 });
SelectionSubmissionSchema.index({ driveId: 1, 'decisions.applicationId': 1 });
