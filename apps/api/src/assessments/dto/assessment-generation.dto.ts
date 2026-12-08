import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsEnum, IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength, ValidateNested } from 'class-validator';

export const MAX_ASSESSMENT_GENERATION_QUESTIONS = Math.max(1, Math.min(1000, Number(process.env.ASSESSMENT_GENERATION_MAX_QUESTIONS) || 200));

export const GenerationQuestionTypes = ['MCQ', 'MULTI_SELECT', 'TRUE_FALSE', 'SHORT_ANSWER', 'DESCRIPTIVE'] as const;
export type GenerationQuestionType = (typeof GenerationQuestionTypes)[number];

export class AssessmentGenerationCountsDto {
  @Type(() => Number) @IsInt() @Min(0) @Max(MAX_ASSESSMENT_GENERATION_QUESTIONS) easy: number;
  @Type(() => Number) @IsInt() @Min(0) @Max(MAX_ASSESSMENT_GENERATION_QUESTIONS) medium: number;
  @Type(() => Number) @IsInt() @Min(0) @Max(MAX_ASSESSMENT_GENERATION_QUESTIONS) hard: number;
}

export class AssessmentGenerationTypeCountDto {
  @IsEnum(GenerationQuestionTypes) type: GenerationQuestionType;
  @Type(() => Number) @IsInt() @Min(0) @Max(MAX_ASSESSMENT_GENERATION_QUESTIONS) count: number;
}

export class AssessmentGenerationDto {
  @IsString() @MinLength(2) @MaxLength(160) title: string;
  @IsOptional() @IsString() @MaxLength(160) courseTitle?: string;
  @IsString() @MinLength(2) @MaxLength(120) subject: string;
  @IsString() @MinLength(2) @MaxLength(160) topic: string;
  @IsOptional() @IsString() @MaxLength(3000) description?: string;
  @IsOptional() @IsString() @MaxLength(120) department?: string;
  @IsOptional() @IsString() @MaxLength(120) targetBatch?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(2000) @Max(2200) targetYear?: number;
  @IsOptional() @IsString() @MaxLength(80) semester?: string;
  @IsOptional() @IsString() @MaxLength(120) studentGroup?: string;
  @Type(() => Number) @IsInt() @Min(1) @Max(MAX_ASSESSMENT_GENERATION_QUESTIONS) questionCount: number;
  @Type(() => Number) @IsInt() @Min(1) @Max(100) marksPerQuestion: number;
  @Type(() => Number) @IsInt() @Min(1) @Max(600) durationMinutes: number;
  @IsOptional() @IsBoolean() negativeMarking?: boolean;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(100) negativeMarksPerQuestion?: number;
  @IsOptional() @IsString() @MaxLength(1000) learningObjectives?: string;
  @ValidateNested() @Type(() => AssessmentGenerationCountsDto) difficulty: AssessmentGenerationCountsDto;
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(5) @ValidateNested({ each: true }) @Type(() => AssessmentGenerationTypeCountDto) questionTypes: AssessmentGenerationTypeCountDto[];
}

export class RegenerateAssessmentQuestionDto {
  @ValidateNested() @Type(() => AssessmentGenerationDto) configuration: AssessmentGenerationDto;
  @IsEnum(['MCQ', 'MULTI_SELECT', 'TRUE_FALSE', 'SUBJECTIVE']) type: 'MCQ' | 'MULTI_SELECT' | 'TRUE_FALSE' | 'SUBJECTIVE';
  @IsOptional() @IsEnum(['SHORT_ANSWER', 'DESCRIPTIVE']) responseKind?: 'SHORT_ANSWER' | 'DESCRIPTIVE';
  @IsEnum(['EASY', 'MEDIUM', 'HARD']) difficulty: 'EASY' | 'MEDIUM' | 'HARD';
  @Type(() => Number) @IsInt() @Min(1) @Max(100) marks: number;
  @IsOptional() @IsString() @MaxLength(5000) excludeQuestionText?: string;
}
