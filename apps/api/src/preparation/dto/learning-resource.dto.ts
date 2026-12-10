import { Type } from 'class-transformer';
import { IsArray, IsBoolean, IsEnum, IsInt, IsOptional, IsString, IsUrl, Max, MaxLength, Min, MinLength } from 'class-validator';
import { LEARNING_CATEGORIES } from '../schemas/learning-resource.schema.js';
import type { LearningCategory, LearningDifficulty } from '../schemas/learning-resource.schema.js';

export class LearningResourceQueryDto {
  @IsOptional() @IsString() @MaxLength(100) q?: string;
  @IsOptional() @IsString() @MaxLength(100) topic?: string;
  @IsOptional() @IsEnum(LEARNING_CATEGORIES) category?: LearningCategory;
  @IsOptional() @IsEnum(['BEGINNER', 'INTERMEDIATE', 'ADVANCED']) difficulty?: LearningDifficulty;
  @IsOptional() @IsString() driveId?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) page = 1;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(50) pageSize = 12;
}

export class UpdateLearningProgressDto {
  @IsEnum(['SAVED', 'IN_PROGRESS', 'COMPLETED']) status: 'SAVED' | 'IN_PROGRESS' | 'COMPLETED';
  @IsOptional() @IsString() driveId?: string;
}

export class UpsertLearningResourceDto {
  @IsString() @MinLength(2) @MaxLength(160) title: string;
  @IsEnum(LEARNING_CATEGORIES) category: LearningCategory;
  @IsString() @MinLength(2) @MaxLength(100) skill: string;
  @IsEnum(['BEGINNER', 'INTERMEDIATE', 'ADVANCED']) difficulty: LearningDifficulty;
  @Type(() => Number) @IsInt() @Min(1) @Max(1000) estimatedMinutes: number;
  @IsString() @MinLength(2) @MaxLength(100) provider: string;
  @IsString() @MinLength(10) @MaxLength(600) description: string;
  @IsUrl({ protocols: ['https'], require_protocol: true }) @MaxLength(240) url: string;
  @IsOptional() @IsArray() @IsString({ each: true }) skillKeywords?: string[];
  @IsOptional() @IsBoolean() active?: boolean;
}

export class UpdateLearningResourceDto {
  @IsOptional() @IsString() @MinLength(2) @MaxLength(160) title?: string;
  @IsOptional() @IsEnum(LEARNING_CATEGORIES) category?: LearningCategory;
  @IsOptional() @IsString() @MinLength(2) @MaxLength(100) skill?: string;
  @IsOptional() @IsEnum(['BEGINNER', 'INTERMEDIATE', 'ADVANCED']) difficulty?: LearningDifficulty;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(1000) estimatedMinutes?: number;
  @IsOptional() @IsString() @MinLength(2) @MaxLength(100) provider?: string;
  @IsOptional() @IsString() @MinLength(10) @MaxLength(600) description?: string;
  @IsOptional() @IsUrl({ protocols: ['https'], require_protocol: true }) @MaxLength(240) url?: string;
  @IsOptional() @IsArray() @IsString({ each: true }) skillKeywords?: string[];
  @IsOptional() @IsBoolean() active?: boolean;
}
