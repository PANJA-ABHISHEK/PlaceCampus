import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';
import {
  AssessmentAttempt as IAssessmentAttempt,
  AssessmentAttemptStatus,
} from '@placecampus/shared-types';

export type AssessmentAttemptDocument = AssessmentAttempt & Document;

@Schema({ timestamps: true })
export class AssessmentAttempt implements Omit<IAssessmentAttempt, 'id'> {
  @Prop({ type: Types.ObjectId, required: true, ref: 'Assessment' })
  assessmentId: string;

  @Prop({ type: Types.ObjectId, required: true, ref: 'StudentProfile' })
  studentId: string;

  @Prop({
    type: String,
    required: true,
    enum: ['NOT_STARTED', 'IN_PROGRESS', 'SUBMITTED', 'EVALUATED'],
    default: 'NOT_STARTED',
  })
  status: AssessmentAttemptStatus;

  @Prop()
  startedAt?: string;

  @Prop()
  submittedAt?: string;

  @Prop({ type: Object, default: {} })
  answers: Record<string, string>; // questionId -> selected answer

  @Prop({ type: [Object], default: [] })
  questionResults: { questionId: string; marksAwarded?: number; feedback?: string; correct?: boolean; evaluationStatus: 'AUTO_EVALUATED' | 'PENDING_REVIEW' | 'REVIEWED' }[];

  @Prop()
  score?: number;

  @Prop()
  percentage?: number;

  @Prop()
  passed?: boolean;

  @Prop()
  durationSeconds?: number;

  @Prop({ type: Number, min: 1, default: 1 })
  attemptNumber?: number;

  @Prop({ type: String, trim: true, maxlength: 4000 })
  facultyFeedback?: string;

  @Prop({ type: String, enum: ['AUTO_EVALUATED', 'PENDING_REVIEW', 'PARTIALLY_EVALUATED', 'REVIEWED'] })
  evaluationStatus?: 'AUTO_EVALUATED' | 'PENDING_REVIEW' | 'PARTIALLY_EVALUATED' | 'REVIEWED';

  @Prop({ default: false, index: true })
  isDemoData: boolean;

  @Prop({ type: String, index: true })
  demoDatasetId?: string;

  createdAt: string;
  updatedAt: string;
}

export const AssessmentAttemptSchema =
  SchemaFactory.createForClass(AssessmentAttempt);

AssessmentAttemptSchema.set('toJSON', {
  virtuals: true,
  versionKey: false,
  transform: function (doc, ret) {
    const r = ret as any;
    r.id = r._id.toString();
    delete (ret as any)._id;
  },
});

AssessmentAttemptSchema.index({ assessmentId: 1, studentId: 1, attemptNumber: 1 });
AssessmentAttemptSchema.index({ assessmentId: 1, studentId: 1, status: 1 });
AssessmentAttemptSchema.index({ assessmentId: 1, submittedAt: -1 });
