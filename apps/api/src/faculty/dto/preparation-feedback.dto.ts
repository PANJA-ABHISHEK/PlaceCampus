import { IsIn, IsString, MaxLength, MinLength } from 'class-validator';

export class PreparationFeedbackDto {
  @IsIn(['FEEDBACK', 'RECOMMENDATION'])
  type: 'FEEDBACK' | 'RECOMMENDATION';

  @IsString()
  @MinLength(3)
  @MaxLength(2000)
  message: string;
}
