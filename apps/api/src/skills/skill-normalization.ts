/** Stable taxonomy key: punctuation is ignored except for language names whose
 * punctuation changes their meaning (C vs C++ and C#). */
export function normalizeSkillKey(input: string): string {
  const value = input.trim().toLocaleLowerCase();
  if (/^(c\s*(\+\s*\+|plus\s*plus)|cpp)$/i.test(value)) return 'cplusplus';
  if (/^c\s*#$/i.test(value)) return 'csharp';
  return value.replace(/[^a-z0-9]/g, '');
}

export const TAXONOMY_ROLES = [
  'Software Development',
  'Data',
  'Software Testing',
] as const;

export type TaxonomyRole = (typeof TAXONOMY_ROLES)[number];
