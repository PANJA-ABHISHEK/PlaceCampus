import { IsDateString, IsEmail, IsIn, IsInt, IsMongoId, IsOptional, IsString, IsUrl, Max, MaxLength, Min, MinLength } from 'class-validator';

export class SchedulePlacementInterviewDto {
  @IsMongoId() applicationId: string;
  @IsDateString() startsAt: string;
  @IsInt() @Min(15) @Max(480) durationMinutes: number;
  @IsString() @MinLength(2) @MaxLength(80) round: string;
  @IsIn(['ONLINE', 'OFFLINE']) mode: 'ONLINE' | 'OFFLINE';
  @IsOptional() @IsString() @MaxLength(160) interviewerName?: string;
  @IsOptional() @IsEmail() @MaxLength(254) interviewerEmail?: string;
  @IsOptional() @IsUrl({ protocols: ['http', 'https'], require_protocol: true }) @MaxLength(500) meetingUrl?: string;
  @IsOptional() @IsString() @MaxLength(300) venue?: string;
  @IsOptional() @IsString() @MaxLength(120) building?: string;
  @IsOptional() @IsString() @MaxLength(80) roomNumber?: string;
  @IsOptional() @IsString() @MaxLength(2000) instructions?: string;
}

export class ReschedulePlacementInterviewDto {
  @IsDateString() startsAt: string;
  @IsOptional() @IsInt() @Min(15) @Max(480) durationMinutes?: number;
  @IsOptional() @IsIn(['ONLINE', 'OFFLINE']) mode?: 'ONLINE' | 'OFFLINE';
  @IsOptional() @IsUrl({ protocols: ['http', 'https'], require_protocol: true }) @MaxLength(500) meetingUrl?: string;
  @IsOptional() @IsString() @MaxLength(300) venue?: string;
  @IsOptional() @IsString() @MaxLength(120) building?: string;
  @IsOptional() @IsString() @MaxLength(80) roomNumber?: string;
  @IsString() @MinLength(2) @MaxLength(500) reason: string;
}

export class CancelPlacementInterviewDto {
  @IsString() @MinLength(2) @MaxLength(500) reason: string;
}
