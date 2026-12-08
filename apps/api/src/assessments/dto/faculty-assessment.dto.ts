import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsInt,
  IsObject,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';

export const FacultyQuestionTypes = ['MCQ', 'MULTI_SELECT', 'TRUE_FALSE', 'SUBJECTIVE'] as const;
export type FacultyQuestionType = (typeof FacultyQuestionTypes)[number];

export class FacultyAssessmentAiMetadataDto {
  @IsString() @MaxLength(40) provider: string;
  @IsString() @MaxLength(120) model: string;
  @IsDateString() generatedAt: string;
  @IsEnum(['NEEDS_REVIEW', 'REVIEWED']) status: 'NEEDS_REVIEW' | 'REVIEWED';
  @IsOptional() @IsObject() configuration?: Record<string, unknown>;
}

export class FacultyAssessmentQuestionDto {
  @IsString() @MinLength(1) @MaxLength(5000) questionText: string;
  @IsEnum(FacultyQuestionTypes) type: FacultyQuestionType;
  @IsOptional() @IsArray() @ArrayMaxSize(20) @IsString({ each: true }) options?: string[];
  @IsOptional() @IsString() correctAnswer?: string;
  @IsOptional() @IsArray() @IsString({ each: true }) correctAnswers?: string[];
  @Type(() => Number) @IsNumber() @Min(0) marks: number;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) negativeMarks?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) order?: number;
  @IsOptional() @IsString() @MaxLength(80) category?: string;
  @IsOptional() @IsEnum(['EASY', 'MEDIUM', 'HARD']) difficultyLabel?: 'EASY' | 'MEDIUM' | 'HARD';
  @IsOptional() @IsString() explanation?: string;
  @IsOptional() @IsEnum(['SHORT_ANSWER', 'DESCRIPTIVE']) responseKind?: 'SHORT_ANSWER' | 'DESCRIPTIVE';
  @IsOptional() @IsString() @MaxLength(5000) expectedAnswer?: string;
  @IsOptional() @IsArray() @ArrayMaxSize(12) @IsString({ each: true }) rubric?: string[];
  @IsOptional() @IsArray() @ArrayMaxSize(8) @IsString({ each: true }) tags?: string[];
}

export class FacultyAssessmentDraftDto {
  @IsString() @MinLength(1) @MaxLength(160) title: string;
  @IsOptional() @IsString() @MaxLength(3000) description?: string;
  @IsOptional() @IsString() @MaxLength(10000) instructions?: string;
  @IsOptional() @IsString() @MaxLength(120) subject?: string;
  @IsOptional() @IsString() @MaxLength(160) courseTitle?: string;
  @IsOptional() @IsString() @MaxLength(160) topic?: string;
  @IsString() @MinLength(1) @MaxLength(120) category: string;
  @IsEnum(['EASY', 'MEDIUM', 'HARD']) difficultyLabel: 'EASY' | 'MEDIUM' | 'HARD';
  @Type(() => Number) @IsInt() @Min(1) @Max(600) durationMinutes: number;
  @Type(() => Number) @IsNumber() @Min(0) passingMarks: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(20) maximumAttempts?: number;
  @IsOptional() @IsBoolean() negativeMarking?: boolean;
  @IsOptional() @Transform(({ value }) => value === '' ? undefined : value) @IsDateString() startDate?: string;
  @IsOptional() @Transform(({ value }) => value === '' ? undefined : value) @IsDateString() endDate?: string;
  @IsOptional() @Transform(({ value }) => value === '' ? undefined : value) @IsDateString() publicationDate?: string;
  @IsOptional() @IsArray() @ArrayMaxSize(100) @IsString({ each: true }) targetDepartments?: string[];
  @IsOptional() @IsArray() @ArrayMaxSize(20) @Type(() => Number) @IsInt({ each: true }) targetGraduationYears?: number[];
  @IsOptional() @IsArray() @ArrayMaxSize(100) @IsString({ each: true }) targetPrograms?: string[];
  @IsOptional() @IsArray() @ArrayMaxSize(100) @IsString({ each: true }) targetBatches?: string[];
  @IsOptional() @IsArray() @ArrayMaxSize(12) @Type(() => Number) @IsInt({ each: true }) @Min(1, { each: true }) @Max(12, { each: true }) targetSemesters?: number[];
  @IsOptional() @ValidateNested() @Type(() => FacultyAssessmentAiMetadataDto) aiGeneration?: FacultyAssessmentAiMetadataDto;
  @IsOptional() @IsArray() @ArrayMaxSize(1000) @IsString({ each: true }) targetStudentIds?: string[];
  @IsOptional() @IsArray() @ArrayMaxSize(1000) @IsString({ each: true }) selectedStudentIds?: string[];
  @IsOptional() @IsArray() @ArrayMaxSize(200) @ValidateNested({ each: true }) @Type(() => FacultyAssessmentQuestionDto) questions?: FacultyAssessmentQuestionDto[];
}

export class SubjectiveMarkDto {
  @IsString() questionId: string;
  @Type(() => Number) @IsNumber() @Min(0) marks: number;
}

export class EvaluateFacultyAttemptDto {
  @IsOptional() @IsArray() @ValidateNested({ each: true }) @Type(() => SubjectiveMarkDto) subjectiveMarks?: SubjectiveMarkDto[];
  @IsOptional() @IsObject() questionFeedback?: Record<string, string>;
  @IsOptional() @IsString() @MaxLength(4000) feedback?: string;
}

export class PublishFacultyAssessmentDto {
  @IsOptional() @IsArray() @ArrayMaxSize(1000) @IsString({ each: true }) selectedStudentIds?: string[];
}
