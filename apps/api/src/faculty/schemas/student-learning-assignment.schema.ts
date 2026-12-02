import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type StudentLearningAssignmentDocument =
  HydratedDocument<StudentLearningAssignment>;

@Schema({ timestamps: true, collection: 'student_learning_assignments' })
export class StudentLearningAssignment {
  @Prop({ type: String, required: true, index: true })
  facultyUserId: string;

  @Prop({ type: String, required: true, index: true })
  studentId: string;

  @Prop({ type: String, required: true, trim: true, maxlength: 160 })
  title: string;

  @Prop({ type: String, required: true, trim: true, maxlength: 3000 })
  instructions: string;

  @Prop({ type: Date })
  dueDate?: Date;

  @Prop({
    type: String,
    enum: ['OPEN', 'COMPLETED'],
    default: 'OPEN',
    index: true,
  })
  status: 'OPEN' | 'COMPLETED';

  @Prop({ type: String, maxlength: 4000 })
  submissionText?: string;

  @Prop({ type: Date })
  completedAt?: Date;

  createdAt: Date;
  updatedAt: Date;
}

export const StudentLearningAssignmentSchema = SchemaFactory.createForClass(
  StudentLearningAssignment,
);
StudentLearningAssignmentSchema.index({
  facultyUserId: 1,
  studentId: 1,
  createdAt: -1,
});
StudentLearningAssignmentSchema.set('toJSON', {
  transform: (_doc, ret: any) => {
    ret.id = ret._id.toString();
    delete ret._id;
    delete ret.__v;
  },
});
