import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';

export type LearningProgressDocument = LearningProgress & Document;

@Schema({ timestamps: true })
export class LearningProgress {
  @Prop({ required: true, index: true }) studentId: string;
  @Prop({ required: true, type: MongooseSchema.Types.ObjectId, ref: 'LearningResource', index: true }) resourceId: string;
  @Prop({ required: true, type: String, enum: ['SAVED', 'IN_PROGRESS', 'COMPLETED'], default: 'SAVED' }) status: 'SAVED' | 'IN_PROGRESS' | 'COMPLETED';
  @Prop({ type: String }) driveId?: string;
  @Prop() startedAt?: Date;
  @Prop() completedAt?: Date;
}

export const LearningProgressSchema = SchemaFactory.createForClass(LearningProgress);
LearningProgressSchema.index({ studentId: 1, resourceId: 1 }, { unique: true });
LearningProgressSchema.index({ studentId: 1, updatedAt: -1 });
LearningProgressSchema.set('toJSON', {
  transform: (_doc, ret: any) => { ret.id = String(ret._id); delete ret._id; delete ret.__v; },
});
