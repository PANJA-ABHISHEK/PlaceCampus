import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class CompleteLearningAssignmentDto {
  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(4000)
  submissionText?: string;
}
