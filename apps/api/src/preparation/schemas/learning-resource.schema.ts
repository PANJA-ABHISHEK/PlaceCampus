import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export const LEARNING_CATEGORIES = [
  'TUTORIALS_COURSES',
  'DSA_PRACTICE',
  'SYSTEM_DESIGN',
  'CORE_CS',
  'APTITUDE',
  'PRACTICAL_DEVELOPMENT',
  'COMPANY_SPECIFIC',
] as const;
export type LearningCategory = (typeof LEARNING_CATEGORIES)[number];
export type LearningDifficulty = 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED';

export type LearningResourceDocument = LearningResource & Document;

@Schema({ timestamps: true })
export class LearningResource {
  @Prop({ required: true, unique: true, trim: true, lowercase: true }) slug: string;
  @Prop({ required: true, trim: true, maxlength: 160 }) title: string;
  @Prop({ required: true, type: String, enum: LEARNING_CATEGORIES, index: true }) category: LearningCategory;
  @Prop({ required: true, trim: true }) skill: string;
  @Prop({ required: true, type: String, enum: ['BEGINNER', 'INTERMEDIATE', 'ADVANCED'], index: true }) difficulty: LearningDifficulty;
  @Prop({ required: true, min: 1, max: 1000 }) estimatedMinutes: number;
  @Prop({ required: true, trim: true }) provider: string;
  @Prop({ required: true, trim: true, maxlength: 600 }) description: string;
  @Prop({ required: true, trim: true, maxlength: 240 }) url: string;
  @Prop({ type: [String], default: [], index: true }) skillKeywords: string[];
  @Prop({ default: true, index: true }) active: boolean;
  @Prop({ default: false }) managedByStaff: boolean;
}

export const LearningResourceSchema = SchemaFactory.createForClass(LearningResource);
LearningResourceSchema.index({ active: 1, category: 1, difficulty: 1, title: 1 });
LearningResourceSchema.set('toJSON', {
  transform: (_doc, ret: any) => { ret.id = String(ret._id); delete ret._id; delete ret.__v; },
});
