import { ArrayMaxSize, ArrayMinSize, IsArray, IsMongoId, IsOptional, IsString, MaxLength } from 'class-validator';

export class ForwardApplicationsDto {
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(100) @IsMongoId({ each: true })
  applicationIds: string[];

  @IsOptional() @IsString() @MaxLength(1000)
  note?: string;
}
