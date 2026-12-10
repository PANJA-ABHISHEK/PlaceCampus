import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Types } from 'mongoose';
import {
  Assessment as IAssessment,
  AssessmentType,
  AssessmentQuestion,
} from '@placecampus/shared-types';

export type AssessmentDocument = Assessment & Document;

@Schema({ _id: false })
class AssessmentQuestionSchemaClass implements Omit<AssessmentQuestion, 'id'> {
  @Prop({ type: String, default: () => new Types.ObjectId().toString() })
  id: string; // Add explicit string id for questions within the assessment document

  @Prop({ required: true })
  questionText: string;

  @Prop({ type: String, required: true, enum: ['MCQ', 'MULTI_SELECT', 'TRUE_FALSE', 'CODING', 'SUBJECTIVE'] })
  type: AssessmentType;

  @Prop({ type: [String] })
  options?: string[];

  @Prop({ type: [String], default: undefined })
  correctAnswers?: string[];

  @Prop({ type: Number, min: 0, default: 1 })
  marks?: number;

  @Prop({ type: Number, min: 0, default: 0 })
  negativeMarks?: number;

  @Prop({ type: Number, default: 0 })
  order?: number;

  @Prop({ type: String, trim: true, maxlength: 80 })
  category?: string;

  @Prop({ type: String, enum: ['SHORT_ANSWER', 'DESCRIPTIVE'] })
  responseKind?: 'SHORT_ANSWER' | 'DESCRIPTIVE';

  @Prop({ type: String, maxlength: 5000 })
  expectedAnswer?: string;

  @Prop({ type: [String], default: undefined })
  rubric?: string[];

  @Prop({ type: [String], default: undefined })
  tags?: string[];

  @Prop({ type: String, enum: ['EASY', 'MEDIUM', 'HARD'] })
  difficultyLabel?: 'EASY' | 'MEDIUM' | 'HARD';

  @Prop()
  correctAnswer?: string;

  @Prop({ required: true, default: 1 })
  difficulty: number;

  @Prop({ type: Types.ObjectId, ref: 'Skill' })
  skillId?: string;

  @Prop()
  explanation?: string;

  @Prop({ default: true })
  active: boolean;
}

const AssessmentQuestionSchema = SchemaFactory.createForClass(
  AssessmentQuestionSchemaClass,
);

@Schema({ timestamps: true })
export class Assessment implements Omit<IAssessment, 'id'> {
  @Prop({ required: true })
  title: string;

  @Prop()
  description?: string;

  @Prop({ type: String, trim: true, maxlength: 10000 })
  instructions?: string;

  @Prop({ type: String, trim: true, maxlength: 120 })
  subject?: string;

  @Prop({ type: String, trim: true, maxlength: 160 })
  courseTitle?: string;

  @Prop({ type: String, trim: true, maxlength: 160 })
  topic?: string;

  @Prop({ type: String, trim: true, maxlength: 120 })
  category?: string;

  @Prop({ type: String, enum: ['EASY', 'MEDIUM', 'HARD'] })
  difficultyLabel?: 'EASY' | 'MEDIUM' | 'HARD';

  @Prop({ type: String, ref: 'User', index: true })
  createdBy?: string;

  @Prop({ type: String, trim: true })
  creatorName?: string;

  @Prop({ type: String, required: true, enum: ['MCQ', 'MULTI_SELECT', 'TRUE_FALSE', 'CODING', 'SUBJECTIVE'] })
  type: AssessmentType;

  @Prop({ type: Types.ObjectId, ref: 'Skill' })
  targetSkillId?: string;

  @Prop({ required: true, default: 30 })
  durationMinutes: number;

  @Prop({ required: true, default: 60 })
  passingScore: number;

  @Prop({ type: Number, min: 0 })
  totalMarks?: number;

  @Prop({ type: Number, min: 0 })
  passingMarks?: number;

  @Prop({ type: Number, min: 1, max: 20, default: 1 })
  maximumAttempts?: number;

  @Prop({ default: false })
  negativeMarking?: boolean;

  @Prop({ type: Date })
  startDate?: string;

  @Prop({ type: Date })
  endDate?: string;

  @Prop({ type: Date })
  publicationDate?: string;

  @Prop({ type: String, enum: ['DRAFT', 'SCHEDULED', 'PUBLISHED', 'ACTIVE', 'COMPLETED', 'ARCHIVED'], index: true })
  status?: 'DRAFT' | 'SCHEDULED' | 'PUBLISHED' | 'ACTIVE' | 'COMPLETED' | 'ARCHIVED';

  @Prop({ type: [String], default: [] })
  targetDepartments?: string[];

  @Prop({ type: [Number], default: [] })
  targetGraduationYears?: number[];

  @Prop({ type: [String], default: [] })
  targetPrograms?: string[];

  @Prop({ type: [String], default: [] })
  targetBatches?: string[];

  @Prop({ type: [Number], default: [] })
  targetSemesters?: number[];

  @Prop({ type: Object })
  aiGeneration?: { provider: string; model: string; generatedAt: string; status: 'NEEDS_REVIEW' | 'REVIEWED'; configuration?: Record<string, unknown> };

  @Prop({ type: [String], default: [] })
  targetStudentIds?: string[];

  @Prop({ type: [String], default: [] })
  assignedStudentIds?: string[];

  @Prop({ default: false })
  resultsPublished?: boolean;

  @Prop({ type: Number, default: 0 })
  publicationVersion?: number;

  @Prop({ required: true, default: 1 })
  difficulty: number;

  @Prop({ default: true })
  active: boolean;

  @Prop({ type: [AssessmentQuestionSchema], default: [] })
  questions: AssessmentQuestionSchemaClass[];

  @Prop({ default: false, index: true })
  isDemoData: boolean;

  @Prop({ type: String, index: true })
  demoDatasetId?: string;

  createdAt: string;
  updatedAt: string;
}

export const AssessmentSchema = SchemaFactory.createForClass(Assessment);

AssessmentSchema.index({ assignedStudentIds: 1, active: 1, status: 1, publicationDate: 1 });

AssessmentSchema.set('toJSON', {
  virtuals: true,
  versionKey: false,
  transform: function (doc, ret) {
    const r = ret as any;
    r.id = r._id.toString();
    delete (ret as any)._id;
    // Don't leak correct answers in standard JSON response!
    if (ret.questions) {
      ret.questions.forEach((q: any) => {
        delete q.correctAnswer;
        delete q.explanation;
      });
    }
  },
});
