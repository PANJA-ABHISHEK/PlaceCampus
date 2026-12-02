import { IsDateString, IsIn, IsMongoId, IsNumber, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';
import { Type } from 'class-transformer';

export class CreatePlacementOfferDto {
  @IsMongoId() applicationId: string;
  @IsString() @MinLength(2) @MaxLength(160) position: string;
  @Type(() => Number) @IsNumber() @Min(0) @Max(1000000000) ctc: number;
  @IsOptional() @IsIn(['INR', 'USD', 'EUR', 'GBP']) currency?: string;
  @IsDateString() releasedAt: string;
  @IsOptional() @IsDateString() joiningDate?: string;
  @IsOptional() @IsString() @MaxLength(2000) notes?: string;
}

export class UpdatePlacementOfferDto {
  @IsOptional() @IsDateString() joiningDate?: string;
  @IsOptional() @IsIn(['RELEASED', 'ACCEPTED', 'REJECTED', 'JOINED']) status?: 'RELEASED' | 'ACCEPTED' | 'REJECTED' | 'JOINED';
  @IsOptional() @IsString() @MaxLength(2000) notes?: string;
}
