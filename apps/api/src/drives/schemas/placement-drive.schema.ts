import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';
import { DriveStatus } from '@placecampus/shared-types';

export type PlacementDriveDocument = PlacementDrive & Document;

@Schema({ _id: false })
export class DriveSkillRequirement {
  @Prop({ required: true })
  skillId: string;

  @Prop()
  skillName?: string;

  @Prop({ required: true, min: 1, max: 5 })
  minimumLevel: number;

  @Prop({ required: true, default: false })
  isOptional: boolean;
}
export const DriveSkillRequirementSchema = SchemaFactory.createForClass(
  DriveSkillRequirement,
);

@Schema({ _id: false })
export class DriveRequirement {
  @Prop({ min: 0, max: 10 })
  minimumCGPA?: number;

  @Prop({ min: 0, max: 100 })
  minimumPercentage?: number;

  @Prop({ min: 0, max: 100 })
  minimumTenthPercentage?: number;

  @Prop({ min: 0, max: 100 })
  minimumTwelfthPercentage?: number;

  @Prop({ min: 0 })
  maximumBacklogs?: number;

  @Prop()
  graduationYear?: number;

  @Prop({ type: [String] })
  allowedDepartments?: string[];

  @Prop({ type: [String] })
  allowedPrograms?: string[];

  @Prop({ type: String, enum: ['Software Development', 'Data', 'Software Testing'] })
  skillRoleTemplate?: 'Software Development' | 'Data' | 'Software Testing';

  @Prop({ type: [DriveSkillRequirementSchema], default: [] })
  skills: DriveSkillRequirement[];
}
export const DriveRequirementSchema =
  SchemaFactory.createForClass(DriveRequirement);

@Schema({ timestamps: true })
export class PlacementDrive {
  /** True for explicitly seeded fictional demonstration records. */
  @Prop({ default: false, index: true })
  isDemoData: boolean;

  @Prop({ type: String, index: true })
  demoDatasetId?: string;

  /** Source approval record when this drive originated from a recruiter request. */
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'DriveRequest', index: true })
  driveRequestId?: string;
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'PlacementCompany', index: true })
  companyId?: string;

  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'User', index: true }) approvedBy?: string;
  @Prop({ type: Date, index: true }) approvedAt?: Date;

  @Prop({ type: String })
  companyLogo?: string;

  @Prop({ type: String })
  companyIndustry?: string;

  @Prop({ type: String })
  companyDescription?: string;

  @Prop({ type: String })
  employmentType?: string;

  @Prop({ type: String })
  demoLifecycleStatus?: 'ACTIVE' | 'UPCOMING' | 'COMPLETED' | 'EXPIRED';

  @Prop({ required: true })
  companyName: string;

  @Prop({ required: true })
  roleTitle: string;

  @Prop({ required: true })
  description: string;

  @Prop()
  location?: string;

  @Prop()
  workMode?: string;

  @Prop()
  package?: string;

  @Prop({ min: 1, max: 100000 })
  vacancies?: number;

  @Prop({ min: 0 }) minimumPackage?: number;
  @Prop({ min: 0 }) maximumPackage?: number;
  @Prop({ type: String }) stipend?: string;
  @Prop({ type: String }) requiredQualifications?: string;
  @Prop({ type: String }) experienceRequirements?: string;

  @Prop()
  applicationStart?: string;

  @Prop()
  applicationDeadline?: string;

  @Prop()
  driveDate?: string;

  @Prop() prePlacementTalkDate?: string;
  @Prop() resultDate?: string;
  @Prop({ type: [String], default: [] }) selectionRounds?: string[];
  @Prop({ type: String, maxlength: 2000 }) publicationInstructions?: string;
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'User' }) publishedBy?: string;
  @Prop({ type: Date }) publishedAt?: Date;
  @Prop({ type: Date, index: true }) scheduledPublishAt?: Date;
  @Prop() assessmentType?: string;
  @Prop() interviewMode?: string;

  @Prop({
    type: String,
    required: true,
    enum: Object.values(DriveStatus),
    default: DriveStatus.DRAFT,
  })
  status: DriveStatus;

  @Prop({
    type: DriveRequirementSchema,
    required: true,
    default: () => ({ skills: [] }),
  })
  requirements: DriveRequirement;

  @Prop({ required: true, type: MongooseSchema.Types.ObjectId, ref: 'User' })
  createdBy: string;
}

export const PlacementDriveSchema =
  SchemaFactory.createForClass(PlacementDrive);

PlacementDriveSchema.set('toJSON', {
  virtuals: true,
  transform: (doc, ret: any) => {
    ret.id = ret._id.toString();
    delete ret._id;
    delete ret.__v;
  },
});
