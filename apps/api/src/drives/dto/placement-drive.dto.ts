import {
  IsString,
  IsNotEmpty,
  IsOptional,
  IsEnum,
  IsNumber,
  Min,
  Max,
  IsBoolean,
  ValidateNested,
  IsArray,
  ArrayMaxSize,
  IsInt,
  MaxLength,
  IsIn,
  IsDateString,
} from 'class-validator';
import { Type } from 'class-transformer';
import { DriveStatus } from '@placecampus/shared-types';
import { TAXONOMY_ROLES } from '../../skills/skill-normalization.js';

export class DriveSkillRequirementDto {
  @IsString()
  @IsNotEmpty()
  skillId: string;

  @IsString()
  @IsOptional()
  skillName?: string;

  @IsNumber()
  @Min(1)
  @Max(5)
  minimumLevel: number;

  @IsBoolean()
  @IsOptional()
  isOptional?: boolean;
}

export class DriveRequirementDto {
  @IsNumber()
  @IsOptional()
  @Min(0)
  @Max(10)
  minimumCGPA?: number;

  @IsNumber()
  @IsOptional()
  @Min(0)
  @Max(100)
  minimumPercentage?: number;

  @IsNumber()
  @IsOptional()
  @Min(0)
  @Max(100)
  minimumTenthPercentage?: number;

  @IsNumber()
  @IsOptional()
  @Min(0)
  @Max(100)
  minimumTwelfthPercentage?: number;

  @IsNumber()
  @IsOptional()
  @Min(0)
  maximumBacklogs?: number;

  @IsNumber()
  @IsOptional()
  graduationYear?: number;

  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  allowedDepartments?: string[];

  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  allowedPrograms?: string[];

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => DriveSkillRequirementDto)
  @IsOptional()
  skills?: DriveSkillRequirementDto[];

  @IsIn(TAXONOMY_ROLES)
  @IsOptional()
  skillRoleTemplate?: string;
}

export class CreatePlacementDriveDto {
  @IsString()
  @IsNotEmpty()
  companyName: string;

  @IsString()
  @IsNotEmpty()
  roleTitle: string;

  @IsString()
  @IsNotEmpty()
  description: string;

  @IsString()
  @IsOptional()
  location?: string;

  @IsString()
  @IsOptional()
  workMode?: string;

  @IsString()
  @IsOptional()
  package?: string;

  @Type(() => Number) @IsInt() @IsOptional() @Min(1) @Max(100000)
  vacancies?: number;

  @Type(() => Number) @IsNumber() @IsOptional() @Min(0)
  minimumPackage?: number;

  @Type(() => Number) @IsNumber() @IsOptional() @Min(0)
  maximumPackage?: number;

  @IsString() @IsOptional() @MaxLength(100)
  stipend?: string;

  @IsString() @IsOptional() @MaxLength(3000)
  requiredQualifications?: string;

  @IsString() @IsOptional() @MaxLength(1000)
  experienceRequirements?: string;

  @IsString() @IsOptional() @MaxLength(100)
  employmentType?: string;

  @IsString()
  @IsOptional()
  applicationStart?: string;

  @IsString()
  @IsOptional()
  applicationDeadline?: string;

  @IsString()
  @IsOptional()
  driveDate?: string;

  @IsString() @IsOptional()
  prePlacementTalkDate?: string;

  @IsString() @IsOptional()
  resultDate?: string;

  @IsArray() @ArrayMaxSize(20) @IsString({ each: true }) @IsOptional()
  selectionRounds?: string[];

  @IsString() @IsOptional() @MaxLength(200)
  assessmentType?: string;

  @IsString() @IsOptional() @MaxLength(80)
  interviewMode?: string;

  @IsString() @IsOptional() @MaxLength(2000)
  publicationInstructions?: string;

  @ValidateNested()
  @Type(() => DriveRequirementDto)
  @IsOptional()
  requirements?: DriveRequirementDto;
}

export class UpdatePlacementDriveDto extends CreatePlacementDriveDto {}

export class SchedulePlacementDriveDto {
  @IsDateString()
  scheduledPublishAt: string;
}
