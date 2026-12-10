import { Injectable } from '@nestjs/common';
import {
  StudentProfile,
  StudentSkillProfile,
  PlacementDrive,
  EligibilityResult,
  EligibilityCheckResult,
  EligibilityCheckStatus,
  DriveSkillRequirement,
} from '@placecampus/shared-types';
import { normalizeSkillKey } from '../../skills/skill-normalization.js';

@Injectable()
export class EligibilityEngine {
  evaluate(
    studentProfile: StudentProfile | null,
    skillProfile: StudentSkillProfile | null,
    drive: PlacementDrive,
  ): EligibilityResult {
    const checks: EligibilityCheckResult[] = [];
    let isEligible = true;
    // Older placement drive documents can predate the nested `requirements`
    // object. `lean()` does not apply Mongoose defaults, so treat those legacy
    // records as drives without optional requirements instead of failing the
    // entire placement overview while counting eligible students.
    const requirements: Partial<PlacementDrive['requirements']> =
      (drive as any)?.requirements ?? {};

    // 1. CGPA
    if (
      requirements.minimumCGPA !== undefined &&
      requirements.minimumCGPA !== null
    ) {
      if (!studentProfile?.cgpa) {
        checks.push({
          type: 'CGPA',
          requirement: requirements.minimumCGPA,
          result: EligibilityCheckStatus.MISSING_DATA,
          reason: 'Student CGPA is missing.',
        });
        isEligible = false;
      } else {
        const pass = studentProfile.cgpa >= requirements.minimumCGPA;
        checks.push({
          type: 'CGPA',
          requirement: requirements.minimumCGPA,
          actual: studentProfile.cgpa,
          result: pass
            ? EligibilityCheckStatus.PASS
            : EligibilityCheckStatus.FAIL,
          reason: pass ? undefined : 'CGPA is below the minimum requirement.',
        });
        if (!pass) isEligible = false;
      }
    }

    // Percentage criteria use only the official academic snapshot. Legacy
    // manually entered values remain stored for audit but are not authoritative.
    const academicRecords = (studentProfile as any)?.academicRecords;
    const officialRecords = academicRecords?.source === 'UNIVERSITY_CSV' || academicRecords?.source === 'ERP';
    const percentageCriteria = [
      ['PERCENTAGE', requirements.minimumPercentage, academicRecords?.aggregatePercentage, 'Aggregate percentage'],
      ['TENTH_PERCENTAGE', requirements.minimumTenthPercentage, academicRecords?.tenthPercentage, '10th percentage'],
      ['TWELFTH_PERCENTAGE', requirements.minimumTwelfthPercentage, academicRecords?.twelfthPercentage, '12th percentage'],
    ] as const;
    for (const [type, requirement, actual, label] of percentageCriteria) {
      if (requirement === undefined || requirement === null) continue;
      if (!officialRecords || actual === undefined || actual === null) {
        checks.push({ type, requirement, result: EligibilityCheckStatus.MISSING_DATA, reason: `Official ${label} is missing.` });
        isEligible = false;
        continue;
      }
      const pass = actual >= requirement;
      checks.push({ type, requirement, actual, result: pass ? EligibilityCheckStatus.PASS : EligibilityCheckStatus.FAIL, reason: pass ? undefined : `${label} is below the minimum requirement.` });
      if (!pass) isEligible = false;
    }

    // 2. Backlogs
    if (
      requirements.maximumBacklogs !== undefined &&
      requirements.maximumBacklogs !== null
    ) {
      if (
        studentProfile?.backlogs === undefined ||
        studentProfile?.backlogs === null
      ) {
        checks.push({
          type: 'BACKLOGS',
          requirement: requirements.maximumBacklogs,
          result: EligibilityCheckStatus.MISSING_DATA,
          reason: 'Student backlog count is missing.',
        });
        isEligible = false;
      } else {
        const pass =
          studentProfile.backlogs <= requirements.maximumBacklogs;
        checks.push({
          type: 'BACKLOGS',
          requirement: requirements.maximumBacklogs,
          actual: studentProfile.backlogs,
          result: pass
            ? EligibilityCheckStatus.PASS
            : EligibilityCheckStatus.FAIL,
          reason: pass
            ? undefined
            : 'Backlogs exceed the maximum allowed limit.',
        });
        if (!pass) isEligible = false;
      }
    }

    // 3. Graduation Year
    if (
      requirements.graduationYear !== undefined &&
      requirements.graduationYear !== null
    ) {
      if (!studentProfile?.graduationYear) {
        checks.push({
          type: 'GRADUATION_YEAR',
          requirement: requirements.graduationYear,
          result: EligibilityCheckStatus.MISSING_DATA,
          reason: 'Student graduation year is missing.',
        });
        isEligible = false;
      } else {
        const pass =
          studentProfile.graduationYear === requirements.graduationYear;
        checks.push({
          type: 'GRADUATION_YEAR',
          requirement: requirements.graduationYear,
          actual: studentProfile.graduationYear,
          result: pass
            ? EligibilityCheckStatus.PASS
            : EligibilityCheckStatus.FAIL,
          reason: pass
            ? undefined
            : 'Graduation year does not match the requirement.',
        });
        if (!pass) isEligible = false;
      }
    }

    // 4. Department
    if (
      requirements.allowedDepartments &&
      requirements.allowedDepartments.length > 0
    ) {
      if (!studentProfile?.department) {
        checks.push({
          type: 'DEPARTMENT',
          requirement: requirements.allowedDepartments,
          result: EligibilityCheckStatus.MISSING_DATA,
          reason: 'Student department is missing.',
        });
        isEligible = false;
      } else {
        const pass = requirements.allowedDepartments.includes(
          studentProfile.department,
        );
        checks.push({
          type: 'DEPARTMENT',
          requirement: requirements.allowedDepartments,
          actual: studentProfile.department,
          result: pass
            ? EligibilityCheckStatus.PASS
            : EligibilityCheckStatus.FAIL,
          reason: pass ? undefined : 'Department is not in the allowed list.',
        });
        if (!pass) isEligible = false;
      }
    }

    if (requirements.allowedPrograms?.length) {
      if (!studentProfile?.program) {
        checks.push({ type: 'PROGRAM', requirement: requirements.allowedPrograms, result: EligibilityCheckStatus.MISSING_DATA, reason: 'Student degree programme is missing.' });
        isEligible = false;
      } else {
        const pass = requirements.allowedPrograms.includes(studentProfile.program);
        checks.push({ type: 'PROGRAM', requirement: requirements.allowedPrograms, actual: studentProfile.program, result: pass ? EligibilityCheckStatus.PASS : EligibilityCheckStatus.FAIL, reason: pass ? undefined : 'Degree programme is not in the allowed list.' });
        if (!pass) isEligible = false;
      }
    }

    // 5. Skills
    if (requirements.skills && requirements.skills.length > 0) {
      for (const req of requirements.skills) {
        // Find matching skill in student's verified profile
        const studentSkill = skillProfile?.skills?.find(
          (s) => {
            // skillId is an ObjectId on lean profiles but a string on drives.
            return (String(s.skillId) === String(req.skillId) ||
              (!!req.skillName && normalizeSkillKey(s.canonicalName) === normalizeSkillKey(req.skillName))) &&
              s.verificationStatus === 'VERIFIED';
          },
        );

        if (!studentSkill) {
          checks.push({
            type: 'SKILL',
            skill: req.skillId,
            requiredLevel: req.minimumLevel,
            result: req.isOptional
              ? EligibilityCheckStatus.MISSING_DATA
              : EligibilityCheckStatus.FAIL,
            reason: req.isOptional
              ? 'Optional skill is missing or unverified.'
              : 'Required skill is missing or unverified.',
          });

          if (!req.isOptional) {
            isEligible = false;
          }
        } else {
          const pass = studentSkill.level >= req.minimumLevel;
          checks.push({
            type: 'SKILL',
            skill: req.skillId,
            requiredLevel: req.minimumLevel,
            actualLevel: studentSkill.level,
            result: pass
              ? EligibilityCheckStatus.PASS
              : EligibilityCheckStatus.FAIL,
            reason: pass
              ? undefined
              : `Verified ${studentSkill.canonicalName} level is below the required level.`,
          });

          if (!pass && !req.isOptional) {
            isEligible = false;
          }
        }
      }
    }

    return {
      eligible: isEligible,
      checks,
      calculatedAt: new Date().toISOString(),
    };
  }
}
