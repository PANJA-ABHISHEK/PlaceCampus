import { IsArray, IsBoolean, IsIn, IsInt, IsMongoId, IsOptional, IsString, Max, MaxLength, Min, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';

export class CreateSkillClusterDto {
  @IsString() @MaxLength(100)
  name: string;

  @IsOptional() @IsString() @MaxLength(500)
  description?: string;
}

export class UpdateSkillClusterDto {
  @IsOptional() @IsString() @MaxLength(100)
  name?: string;

  @IsOptional() @IsString() @MaxLength(500)
  description?: string;
}

export class SkillRoleMappingDto {
  @IsMongoId()
  skillId: string;

  @IsInt() @Min(1) @Max(5)
  recommendedLevel: number;

  @IsIn(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'])
  importance: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
}

export class ReplaceSkillRoleMappingsDto {
  @IsArray() @ValidateNested({ each: true }) @Type(() => SkillRoleMappingDto)
  mappings: SkillRoleMappingDto[];
}


export class CreateSkillDto {
  @IsString() @MaxLength(100)
  name: string;

  @IsOptional() @IsString() @MaxLength(500)
  description?: string;

  @IsOptional() @IsMongoId()
  clusterId?: string;

  @IsOptional() @IsArray() @IsString({ each: true })
  synonyms?: string[];
}

export class UpdateSkillDto {
  @IsOptional() @IsString() @MaxLength(100)
  name?: string;

  @IsOptional() @IsString() @MaxLength(500)
  description?: string;

  @IsOptional() @IsMongoId()
  clusterId?: string;

  @IsOptional() @IsArray() @IsString({ each: true })
  synonyms?: string[];

  @IsOptional() @IsBoolean()
  active?: boolean;
}
