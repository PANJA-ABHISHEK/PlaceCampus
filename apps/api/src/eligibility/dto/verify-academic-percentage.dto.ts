import { Type } from 'class-transformer';
import { IsNumber, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';

export class VerifyAcademicPercentageDto {
  @Type(() => Number) @IsNumber() @Min(0) @Max(100) academicPercentage: number;
  @IsString() @MinLength(3) @MaxLength(500) reason: string;
}
