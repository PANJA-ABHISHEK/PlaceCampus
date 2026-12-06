import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsIn, IsInt, IsMongoId, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';

export class PublishFacultyAnnouncementDto {
  @IsString() @MinLength(1) @MaxLength(120) announcementId: string;
  @IsString() @MinLength(4) @MaxLength(150) title: string;
  @IsString() @MinLength(10) @MaxLength(4000) body: string;
  @IsIn(['NORMAL', 'IMPORTANT', 'URGENT']) priority: 'NORMAL' | 'IMPORTANT' | 'URGENT';
  @Type(() => Number) @IsInt() @Min(1) @Max(1000000) publicationVersion: number;
  @IsOptional() @IsArray() @ArrayMaxSize(1000) @IsMongoId({ each: true }) studentIds?: string[];
}
