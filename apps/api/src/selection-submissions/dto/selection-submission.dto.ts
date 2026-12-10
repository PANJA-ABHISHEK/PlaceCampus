import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsEnum, IsMongoId, IsNumber, IsOptional, IsString, Max, MaxLength, Min, MinLength, ValidateNested } from 'class-validator';

export const RecruiterDecision = {
  ADVANCE: 'ADVANCE',
  WAITLIST: 'WAITLIST',
  NOT_SELECTED: 'NOT_SELECTED',
  FINAL_SELECTED: 'FINAL_SELECTED',
} as const;
export type RecruiterDecision = (typeof RecruiterDecision)[keyof typeof RecruiterDecision];

export class SelectionDecisionDto {
  @IsMongoId() applicationId: string;
  @IsEnum(RecruiterDecision) decision: RecruiterDecision;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) @Max(100) score?: number;
  @IsOptional() @IsString() @MaxLength(2000) note?: string;
}

export class CreateSelectionSubmissionDto {
  @IsMongoId() driveId: string;
  @IsString() @MinLength(2) @MaxLength(120) roundName: string;
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(200) @ValidateNested({ each: true }) @Type(() => SelectionDecisionDto)
  decisions: SelectionDecisionDto[];
}

export class ReviewSelectionSubmissionDto {
  @IsEnum(['APPROVE', 'RETURN']) action: 'APPROVE' | 'RETURN';
  @IsOptional() @IsString() @MaxLength(2000) reason?: string;
}
