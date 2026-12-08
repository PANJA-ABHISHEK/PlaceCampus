import { Prop, Schema, SchemaFactory, raw } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export type AcademicSyncRunDocument = AcademicSyncRun & Document;

@Schema({ timestamps: true, collection: 'academic_sync_runs' })
export class AcademicSyncRun {
  @Prop({ required: true, enum: ['UNIVERSITY_CSV', 'ERP'] })
  source: 'UNIVERSITY_CSV' | 'ERP';

  @Prop({ required: true, enum: ['COMPLETED', 'PARTIAL', 'FAILED', 'NOT_CONFIGURED'] })
  status: 'COMPLETED' | 'PARTIAL' | 'FAILED' | 'NOT_CONFIGURED';

  @Prop({ type: String })
  fileName?: string;

  @Prop({ type: String })
  actorId?: string;

  @Prop({ type: String })
  actorRole?: string;

  @Prop(raw({ processed: Number, synced: Number, updated: Number, missing: Number, failed: Number, mismatches: Number }))
  summary: { processed: number; synced: number; updated: number; missing: number; failed: number; mismatches: number };

  @Prop({ type: [raw({ registrationNumber: String, code: String, message: String })], default: [] })
  issues: { registrationNumber?: string; code: string; message: string }[];

  @Prop({ type: String })
  message?: string;
}

export const AcademicSyncRunSchema = SchemaFactory.createForClass(AcademicSyncRun);
AcademicSyncRunSchema.index({ createdAt: -1 });
