import { IsDateString, IsIn, IsMongoId, IsNumber, IsOptional, IsString, Max, MaxLength, Min, MinLength, ValidateIf } from 'class-validator';
import { Type } from 'class-transformer';

export class CreatePlacementOfferDto {
  @IsMongoId() applicationId: string;
  @IsString() @MinLength(2) @MaxLength(160) position: string;
  @Type(() => Number) @IsNumber() @Min(0) @Max(1000000000) ctc: number;
  @IsOptional() @IsIn(['INR', 'USD', 'EUR', 'GBP']) currency?: string;
  @IsDateString() releasedAt: string;
  @IsOptional() @IsDateString() joiningDate?: string;
  @IsOptional() @IsDateString() acceptanceDeadline?: string;
  @IsOptional() @IsString() @MaxLength(2000) notes?: string;
}

export class RespondToOfferDto {
  @IsIn(['ACCEPTED', 'REJECTED']) status: 'ACCEPTED' | 'REJECTED';
  @ValidateIf((value) => value.status === 'REJECTED') @IsString() @MinLength(3) @MaxLength(1000) declineReason?: string;
}

export class UpdatePlacementOfferDto {
  @IsOptional() @IsDateString() joiningDate?: string;
  @IsOptional() @IsDateString() acceptanceDeadline?: string;
  @IsOptional() @IsIn(['JOINED', 'NOT_JOINED']) status?: 'JOINED' | 'NOT_JOINED';
  @IsOptional() @IsString() @MaxLength(2000) notes?: string;
}
