import { IsIn } from 'class-validator';

export class AcademicCorrectionStatusDto {
  @IsIn(['IN_REVIEW', 'RESOLVED', 'DISMISSED'])
  status: 'IN_REVIEW' | 'RESOLVED' | 'DISMISSED';
}
