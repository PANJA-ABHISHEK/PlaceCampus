import { describe, expect, it } from 'vitest';
import { parseAcademicCsv } from './academic-records.csv.js';

describe('parseAcademicCsv', () => {
  it('normalizes registrar headers and keeps quoted commas and escaped quotes intact', () => {
    const [row] = parseAcademicCsv('Registration Number,Name,10th Percentage,Sem 1 SGPA\r\n"REG,001","A ""B"" Student",88.5,8.2');
    expect(row).toMatchObject({ registrationnumber: 'REG,001', name: 'A "B" Student', tenthpercentage: '88.5', semester1sgpa: '8.2' });
  });

  it('rejects missing registration identifiers and ambiguous duplicate headers', () => {
    expect(() => parseAcademicCsv('Name,CGPA\nStudent,8.2')).toThrow('Registration Number');
    expect(() => parseAcademicCsv('Registration Number,Registration-Number\nREG-1,REG-1')).toThrow('duplicate column');
  });

  it('rejects unclosed quoted cells', () => {
    expect(() => parseAcademicCsv('Registration Number,CGPA\nREG-1,"8.2')).toThrow('unclosed quoted');
  });
});
