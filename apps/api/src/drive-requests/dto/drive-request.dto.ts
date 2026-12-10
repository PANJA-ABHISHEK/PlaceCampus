import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsEmail, IsEnum, IsInt, IsNumber, IsOptional, IsString, IsUrl, Max, MaxLength, Min, MinLength, ValidateNested } from 'class-validator';

export class DriveRequestJobRoleDto {
  @IsString() @MinLength(2) @MaxLength(160) jobTitle: string;
  @IsString() @MinLength(20) @MaxLength(10000) jobDescription: string;
  @Type(() => Number) @IsInt() @Min(1) @Max(100000) vacancies: number;
  @IsOptional() @IsArray() @ArrayMaxSize(50) @IsString({ each: true }) requiredSkills?: string[];
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) @Max(10) minimumCGPA?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(100) maximumBacklogs?: number;
  @IsOptional() @IsArray() @ArrayMaxSize(100) @IsString({ each: true }) eligibleDepartments?: string[];
  @IsOptional() @IsArray() @ArrayMaxSize(100) @IsString({ each: true }) eligiblePrograms?: string[];
  @IsOptional() @Type(() => Number) @IsInt() @Min(2000) @Max(2100) graduationYear?: number;
  @IsOptional() @IsString() @MaxLength(1000) experienceRequirements?: string;
  @IsOptional() @IsString() @MaxLength(100) package?: string;
  @IsOptional() @IsString() @MaxLength(100) stipend?: string;
  @IsOptional() @IsArray() @ArrayMaxSize(20) @IsString({ each: true }) selectionRounds?: string[];
}

export class CreateDriveRequestDto {
  @IsOptional() @IsArray() @ArrayMinSize(1) @ArrayMaxSize(20) @ValidateNested({ each: true }) @Type(() => DriveRequestJobRoleDto) roles?: DriveRequestJobRoleDto[];
  @IsString() @MinLength(2) @MaxLength(160) companyName: string;
  @IsOptional() @IsString() @MaxLength(3000) companyProfile?: string;
  @IsOptional() @IsString() @MaxLength(120) industry?: string;
  @IsOptional() @IsUrl({ require_protocol: true }) @MaxLength(300) website?: string;
  @IsString() @MinLength(2) @MaxLength(120) contactName: string;
  @IsEmail() @MaxLength(254) contactEmail: string;
  @IsOptional() @IsString() @MaxLength(40) contactPhone?: string;
  @IsOptional() @IsString() @MaxLength(160) companyLocation?: string;
  @IsString() @MinLength(2) @MaxLength(160) jobTitle: string;
  @IsString() @MinLength(20) @MaxLength(10000) jobDescription: string;
  @IsEnum(['FULL_TIME', 'INTERNSHIP', 'INTERNSHIP_PLUS_FULL_TIME']) jobType: 'FULL_TIME' | 'INTERNSHIP' | 'INTERNSHIP_PLUS_FULL_TIME';
  @IsOptional() @IsString() @MaxLength(160) jobLocation?: string;
  @IsOptional() @IsString() @MaxLength(80) workMode?: string;
  @Type(() => Number) @IsInt() @Min(1) @Max(100000) vacancies: number;
  @IsOptional() @IsString() @MaxLength(100) package?: string;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) minimumPackage?: number;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) maximumPackage?: number;
  @IsOptional() @IsString() @MaxLength(100) stipend?: string;
  @IsOptional() @IsArray() @ArrayMaxSize(50) @IsString({ each: true }) requiredSkills?: string[];
  @IsOptional() @IsString() @MaxLength(3000) requiredQualifications?: string;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) @Max(10) minimumCGPA?: number;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) @Max(100) minimumPercentage?: number;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) @Max(100) minimumTenthPercentage?: number;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) @Max(100) minimumTwelfthPercentage?: number;
  @IsOptional() @IsArray() @ArrayMaxSize(100) @IsString({ each: true }) eligibleDepartments?: string[];
  @IsOptional() @IsArray() @ArrayMaxSize(100) @IsString({ each: true }) eligiblePrograms?: string[];
  @IsOptional() @Type(() => Number) @IsInt() @Min(2000) @Max(2100) graduationYear?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(100) maximumBacklogs?: number;
  @IsOptional() @IsString() @MaxLength(1000) experienceRequirements?: string;
  @IsOptional() @IsString() applicationOpening?: string;
  @IsOptional() @IsString() applicationDeadline?: string;
  @IsOptional() @IsString() prePlacementTalkDate?: string;
  @IsOptional() @IsString() driveDate?: string;
  @IsOptional() @IsString() resultDate?: string;
  @IsOptional() @IsArray() @ArrayMaxSize(20) @IsString({ each: true }) selectionRounds?: string[];
  @IsOptional() @IsString() @MaxLength(200) assessmentType?: string;
  @IsOptional() @IsString() @MaxLength(80) interviewMode?: string;
}

export class DriveRequestMessageDto {
  @IsString() @MinLength(2) @MaxLength(2000) message: string;
}

export class DriveRequestReviewDto {
  @IsString() @MinLength(2) @MaxLength(2000) reason: string;
}

export class DriveRequestCommentDto {
  @IsString() @MinLength(2) @MaxLength(2000) comment: string;
}
