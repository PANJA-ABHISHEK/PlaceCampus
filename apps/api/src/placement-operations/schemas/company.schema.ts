import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export type PlacementCompanyDocument = PlacementCompany & Document;

@Schema({ _id: false })
export class PlacementCompanyContact {
  @Prop({ required: true, trim: true, maxlength: 160 }) name: string;
  @Prop({ required: true, trim: true, lowercase: true, maxlength: 254 }) email: string;
  @Prop({ trim: true, maxlength: 40 }) phone?: string;
  @Prop({ trim: true, maxlength: 120 }) title?: string;
}
const PlacementCompanyContactSchema = SchemaFactory.createForClass(PlacementCompanyContact);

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

  @Prop({ type: String, lowercase: true, trim: true })
  websiteDomain?: string;

  @Prop({ trim: true, maxlength: 500 })
  logoUrl?: string;

  @Prop({ trim: true, maxlength: 100 })
  size?: string;

  @Prop({ type: [PlacementCompanyContactSchema], default: [] })
  hrContacts: PlacementCompanyContact[];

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
PlacementCompanySchema.index({ websiteDomain: 1 }, { unique: true, partialFilterExpression: { websiteDomain: { $type: 'string' } } });
