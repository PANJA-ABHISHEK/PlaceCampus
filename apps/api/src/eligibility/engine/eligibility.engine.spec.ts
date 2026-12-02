import { describe, expect, it } from 'vitest';
import { EligibilityEngine } from './eligibility.engine.js';

describe('EligibilityEngine verified request criteria', () => {
  const engine = new EligibilityEngine();

  it('keeps a percentage criterion pending until staff verification exists', () => {
    const result = engine.evaluate({ id: 'student-1' } as any, null, {
      requirements: { minimumPercentage: 70, skills: [] },
    } as any);

    expect(result.eligible).toBe(false);
    expect(result.checks).toContainEqual(expect.objectContaining({ type: 'PERCENTAGE', result: 'MISSING_DATA' }));
  });

  it('uses verified academic percentage and name-matched verified skills from the shared profile', () => {
    const result = engine.evaluate({
      id: 'student-1', academicPercentage: 82, academicPercentageVerifiedAt: new Date(),
    } as any, {
      skills: [{ skillId: 'catalog-skill-id', canonicalName: 'Type Script', level: 2, verificationStatus: 'VERIFIED' }],
    } as any, {
      requirements: { minimumPercentage: 70, skills: [{ skillId: 'request-skill-0', skillName: 'TypeScript', minimumLevel: 1, isOptional: false }] },
    } as any);

    expect(result.eligible).toBe(true);
    expect(result.checks).toEqual(expect.arrayContaining([
      expect.objectContaining({ type: 'PERCENTAGE', result: 'PASS', actual: 82 }),
      expect.objectContaining({ type: 'SKILL', result: 'PASS', actualLevel: 2 }),
    ]));
  });
});
