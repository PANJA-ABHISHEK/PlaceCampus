import { IsISO8601, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class CreateLearningAssignmentDto {
  @IsString()
  @MinLength(3)
  @MaxLength(160)
  title: string;

  @IsString()
  @MinLength(5)
  @MaxLength(3000)
  instructions: string;

  @IsOptional()
  @IsISO8601()
  dueDate?: string;
}
