import { Prop, Schema, SchemaFactory, raw } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export type AcademicCorrectionDocument = AcademicCorrection & Document;

@Schema({ timestamps: true, collection: 'academic_corrections' })
export class AcademicCorrection {
  @Prop({ required: true, index: true })
  studentId: string;

  @Prop({ required: true })
  registrationNumber: string;

  @Prop({ required: true, maxlength: 1000 })
  message: string;

  @Prop({ required: true })
  requestedBy: string;

  @Prop({ required: true })
  requestedByRole: string;

  @Prop({ type: String, enum: ['OPEN', 'IN_REVIEW', 'RESOLVED', 'DISMISSED'], default: 'OPEN', index: true })
  status: 'OPEN' | 'IN_REVIEW' | 'RESOLVED' | 'DISMISSED';

  @Prop(raw({ id: String, originalName: String, mimeType: String, size: Number, key: String }))
  evidence?: { id: string; originalName: string; mimeType: string; size: number; key: string };
}

export const AcademicCorrectionSchema = SchemaFactory.createForClass(AcademicCorrection);
AcademicCorrectionSchema.index({ studentId: 1, createdAt: -1 });
