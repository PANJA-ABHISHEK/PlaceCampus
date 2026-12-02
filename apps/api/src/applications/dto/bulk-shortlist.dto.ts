import { ArrayMaxSize, ArrayMinSize, ArrayUnique, IsArray, IsMongoId, IsOptional, IsString, MaxLength } from 'class-validator';

export class BulkShortlistApplicationsDto {
  @IsArray() @ArrayUnique() @ArrayMaxSize(100) @ArrayMinSize(1) @IsMongoId({ each: true }) applicationIds: string[];
  @IsOptional() @IsString() @MaxLength(1000) reviewerComment?: string;
}
