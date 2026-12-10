import { describe, expect, it } from 'vitest';
import { EligibilityEngine } from './eligibility.engine.js';

describe('EligibilityEngine academic source and drive criteria', () => {
  const engine = new EligibilityEngine();

  it('requires an official imported percentage and ignores legacy manual verification', () => {
    const result = engine.evaluate({ id: 'student-1', academicPercentage: 92, academicPercentageVerifiedAt: new Date() } as any, null, {
      requirements: { minimumPercentage: 70, skills: [] },
    } as any);

    expect(result.eligible).toBe(false);
    expect(result.checks).toContainEqual(expect.objectContaining({ type: 'PERCENTAGE', result: 'MISSING_DATA' }));
  });

  it('uses imported official academic records for aggregate and secondary-school thresholds', () => {
    const result = engine.evaluate({
      id: 'student-1', cgpa: 8.1, backlogs: 0,
      academicRecords: { source: 'UNIVERSITY_CSV', aggregatePercentage: 82, tenthPercentage: 78, twelfthPercentage: 84 },
    } as any, {
      skills: [{ skillId: 'catalog-skill-id', canonicalName: 'Type Script', level: 2, verificationStatus: 'VERIFIED' }],
    } as any, {
      requirements: { minimumPercentage: 70, minimumTenthPercentage: 60, minimumTwelfthPercentage: 75, minimumCGPA: 7, maximumBacklogs: 0, skills: [{ skillId: 'request-skill-0', skillName: 'TypeScript', minimumLevel: 1, isOptional: false }] },
    } as any);

    expect(result.eligible).toBe(true);
    expect(result.checks).toEqual(expect.arrayContaining([
      expect.objectContaining({ type: 'PERCENTAGE', result: 'PASS', actual: 82 }),
      expect.objectContaining({ type: 'TENTH_PERCENTAGE', result: 'PASS', actual: 78 }),
      expect.objectContaining({ type: 'TWELFTH_PERCENTAGE', result: 'PASS', actual: 84 }),
      expect.objectContaining({ type: 'SKILL', result: 'PASS', actualLevel: 2 }),
    ]));
  });
});
