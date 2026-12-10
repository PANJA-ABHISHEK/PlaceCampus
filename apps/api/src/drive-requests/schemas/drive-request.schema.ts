import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';
import { DriveRequestStatus } from '@placecampus/shared-types';

export type DriveRequestDocument = DriveRequest & Document;

@Schema({ _id: false })
export class DriveRequestFile {
  @Prop({ required: true }) id: string;
  @Prop({ required: true }) originalName: string;
  @Prop({ required: true }) mimeType: string;
  @Prop({ required: true }) size: number;
  @Prop({ required: true }) key: string;
  @Prop({ required: true }) url: string;
  @Prop({ required: true, default: Date.now }) uploadedAt: Date;
}
const DriveRequestFileSchema = SchemaFactory.createForClass(DriveRequestFile);

@Schema({ _id: false })
export class DriveRequestMessage {
  @Prop({ required: true }) messageId: string;
  @Prop({ required: true, type: MongooseSchema.Types.ObjectId, ref: 'User' }) authorId: string;
  @Prop({ required: true, enum: ['RECRUITER', 'PLACEMENT_HEAD', 'PLACEMENT_OFFICER', 'ADMIN'] }) authorRole: string;
  @Prop({ required: true, maxlength: 2000 }) message: string;
  @Prop({ required: true, default: Date.now }) createdAt: Date;
}
const DriveRequestMessageSchema = SchemaFactory.createForClass(DriveRequestMessage);

@Schema({ _id: false })
export class DriveRequestInternalComment {
  @Prop({ required: true, type: MongooseSchema.Types.ObjectId, ref: 'User' }) authorId: string;
  @Prop({ required: true, maxlength: 2000 }) comment: string;
  @Prop({ required: true, default: Date.now }) createdAt: Date;
}
const DriveRequestInternalCommentSchema = SchemaFactory.createForClass(DriveRequestInternalComment);

@Schema({ _id: false })
export class DriveRequestJobRole {
  @Prop({ required: true, trim: true, maxlength: 160 }) jobTitle: string;
  @Prop({ required: true, trim: true, maxlength: 10000 }) jobDescription: string;
  @Prop({ required: true, min: 1, max: 100000 }) vacancies: number;
  @Prop({ type: [String], default: [] }) requiredSkills: string[];
  @Prop({ min: 0, max: 10 }) minimumCGPA?: number;
  @Prop({ min: 0, max: 100 }) maximumBacklogs?: number;
  @Prop({ type: [String], default: [] }) eligibleDepartments: string[];
  @Prop({ type: [String], default: [] }) eligiblePrograms: string[];
  @Prop({ min: 2000, max: 2100 }) graduationYear?: number;
  @Prop({ trim: true, maxlength: 1000 }) experienceRequirements?: string;
  @Prop({ trim: true, maxlength: 100 }) package?: string;
  @Prop({ trim: true, maxlength: 100 }) stipend?: string;
  @Prop({ type: [String], default: [] }) selectionRounds: string[];
}
const DriveRequestJobRoleSchema = SchemaFactory.createForClass(DriveRequestJobRole);

@Schema({ timestamps: true, collection: 'drive_requests' })
export class DriveRequest {
  @Prop({ default: false, index: true }) isDemoData: boolean;
  @Prop({ type: String, index: true }) demoDatasetId?: string;

  @Prop({ required: true, unique: true, index: true }) requestCode: string;
  @Prop({ required: true, type: MongooseSchema.Types.ObjectId, ref: 'User', index: true }) recruiterId: string;
  @Prop({ required: true, type: MongooseSchema.Types.ObjectId, ref: 'PlacementCompany', index: true }) companyId: string;
  @Prop({ type: String, required: true, enum: Object.values(DriveRequestStatus), default: DriveRequestStatus.PENDING_REVIEW, index: true }) status: DriveRequestStatus;

  @Prop({ required: true, trim: true, maxlength: 160 }) companyName: string;
  @Prop({ trim: true, maxlength: 3000 }) companyProfile?: string;
  @Prop({ trim: true, maxlength: 120 }) industry?: string;
  @Prop({ trim: true, maxlength: 300 }) website?: string;
  @Prop({ required: true, trim: true, maxlength: 120 }) contactName: string;
  @Prop({ required: true, trim: true, lowercase: true, maxlength: 254 }) contactEmail: string;
  @Prop({ trim: true, maxlength: 40 }) contactPhone?: string;
  @Prop({ trim: true, maxlength: 160 }) companyLocation?: string;

  @Prop({ required: true, trim: true, maxlength: 160 }) jobTitle: string;
  @Prop({ type: [DriveRequestJobRoleSchema], default: [] }) roles: DriveRequestJobRole[];
  @Prop({ required: true, trim: true, maxlength: 10000 }) jobDescription: string;
  @Prop({ required: true, enum: ['FULL_TIME', 'INTERNSHIP', 'INTERNSHIP_PLUS_FULL_TIME'] }) jobType: string;
  @Prop({ trim: true, maxlength: 160 }) jobLocation?: string;
  @Prop({ trim: true, maxlength: 80 }) workMode?: string;
  @Prop({ required: true, min: 1, max: 100000 }) vacancies: number;
  @Prop({ trim: true, maxlength: 100 }) package?: string;
  @Prop({ min: 0 }) minimumPackage?: number;
  @Prop({ min: 0 }) maximumPackage?: number;
  @Prop({ trim: true, maxlength: 100 }) stipend?: string;
  @Prop({ type: [String], default: [] }) requiredSkills: string[];
  @Prop({ trim: true, maxlength: 3000 }) requiredQualifications?: string;
  @Prop({ min: 0, max: 10 }) minimumCGPA?: number;
  @Prop({ min: 0, max: 100 }) minimumPercentage?: number;
  @Prop({ min: 0, max: 100 }) minimumTenthPercentage?: number;
  @Prop({ min: 0, max: 100 }) minimumTwelfthPercentage?: number;
  @Prop({ type: [String], default: [] }) eligibleDepartments: string[];
  @Prop({ type: [String], default: [] }) eligiblePrograms: string[];
  @Prop({ min: 2000, max: 2100 }) graduationYear?: number;
  @Prop({ min: 0, max: 100 }) maximumBacklogs?: number;
  @Prop({ trim: true, maxlength: 1000 }) experienceRequirements?: string;
  @Prop() applicationOpening?: string;
  @Prop() applicationDeadline?: string;
  @Prop() prePlacementTalkDate?: string;
  @Prop() driveDate?: string;
  @Prop() resultDate?: string;
  @Prop({ type: [String], default: [] }) selectionRounds: string[];
  @Prop({ trim: true, maxlength: 200 }) assessmentType?: string;
  @Prop({ trim: true, maxlength: 80 }) interviewMode?: string;

  @Prop({ type: [DriveRequestFileSchema], default: [] }) documents: DriveRequestFile[];
  @Prop({ type: [DriveRequestMessageSchema], default: [] }) messages: DriveRequestMessage[];
  @Prop({ type: [DriveRequestInternalCommentSchema], default: [] }) internalComments: DriveRequestInternalComment[];
  @Prop({ type: [MongooseSchema.Types.Mixed], default: [] }) revisionHistory: Array<Record<string, unknown>>;
  @Prop({ trim: true, maxlength: 2000 }) reviewReason?: string;
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'User' }) reviewedBy?: string;
  @Prop({ type: Date }) reviewedAt?: Date;
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'User' }) approvedBy?: string;
  @Prop({ type: Date }) approvedAt?: Date;
  @Prop({ type: String, select: false }) approvalClaimId?: string;
  @Prop({ type: Date, select: false, index: true }) approvalClaimExpiresAt?: Date;
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'PlacementDrive' }) placementDriveId?: string;
  @Prop({ type: [MongooseSchema.Types.ObjectId], ref: 'PlacementDrive', default: [] }) placementDriveIds: string[];
}

export const DriveRequestSchema = SchemaFactory.createForClass(DriveRequest);
DriveRequestSchema.index({ recruiterId: 1, createdAt: -1 });
DriveRequestSchema.index({ status: 1, createdAt: -1 });
DriveRequestSchema.index({ companyId: 1, status: 1, createdAt: -1 });
