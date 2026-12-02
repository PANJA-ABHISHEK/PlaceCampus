import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export type PlacementCompanyDocument = PlacementCompany & Document;

@Schema({ timestamps: true, collection: 'placement_companies' })
export class PlacementCompany {
  @Prop({ default: false, index: true })
  isDemoData: boolean;

  @Prop({ type: String, index: true })
  demoDatasetId?: string;

  @Prop({ required: true, trim: true, maxlength: 160, unique: true })
  name: string;

  @Prop({ trim: true, maxlength: 120 })
  industry?: string;

  @Prop({ trim: true, maxlength: 160 })
  location?: string;

  @Prop({ trim: true, maxlength: 300 })
  website?: string;

  @Prop({ trim: true, maxlength: 160 })
  contactName?: string;

  @Prop({ trim: true, lowercase: true, maxlength: 254 })
  contactEmail?: string;

  @Prop({ trim: true, maxlength: 40 })
  contactPhone?: string;

  @Prop({ trim: true, maxlength: 2000 })
  description?: string;

  @Prop({ type: String, enum: ['ACTIVE', 'INACTIVE'], default: 'ACTIVE', index: true })
  status: 'ACTIVE' | 'INACTIVE';
}

export const PlacementCompanySchema = SchemaFactory.createForClass(PlacementCompany);
