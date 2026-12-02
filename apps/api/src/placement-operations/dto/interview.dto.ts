import { IsDateString, IsEmail, IsIn, IsMongoId, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class SchedulePlacementInterviewDto {
  @IsMongoId() applicationId: string;
  @IsDateString() startsAt: string;
  @IsString() @MinLength(2) @MaxLength(80) round: string;
  @IsIn(['ONLINE', 'OFFLINE']) mode: 'ONLINE' | 'OFFLINE';
  @IsString() @MinLength(2) @MaxLength(160) interviewerName: string;
  @IsOptional() @IsEmail() @MaxLength(254) interviewerEmail?: string;
  @IsOptional() @IsString() @MaxLength(500) meetingUrl?: string;
  @IsOptional() @IsString() @MaxLength(300) venue?: string;
  @IsOptional() @IsString() @MaxLength(2000) instructions?: string;
}

export class ReschedulePlacementInterviewDto {
  @IsDateString() startsAt: string;
  @IsOptional() @IsString() @MaxLength(500) reason?: string;
}

export class CancelPlacementInterviewDto {
  @IsOptional() @IsString() @MaxLength(500) reason?: string;
}

export class CompletePlacementInterviewDto {
  @IsString() @MaxLength(2000) feedback: string;
  @IsIn(['ADVANCE', 'HOLD', 'DO_NOT_ADVANCE']) recommendation: 'ADVANCE' | 'HOLD' | 'DO_NOT_ADVANCE';
}
