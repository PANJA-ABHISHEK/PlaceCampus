export type CsvRow = Record<string, string>;

/** RFC 4180 compatible enough for official registrar exports (quoted commas/newlines and escaped quotes). */
export function parseAcademicCsv(text: string): CsvRow[] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (char === '"') quoted = false;
      else cell += char;
    } else if (char === '"' && cell.length === 0) quoted = true;
    else if (char === ',') { row.push(cell); cell = ''; }
    else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += char;
  }
  if (quoted) throw new Error('CSV contains an unclosed quoted field.');
  if (cell.length || row.length) { row.push(cell); rows.push(row); }
  const nonEmpty = rows.filter((cells) => cells.some((value) => value.trim() !== ''));
  if (nonEmpty.length < 2) throw new Error('CSV must contain a header and at least one student record.');
  const headers = nonEmpty[0].map((value) => normalizeHeader(value));
  if (new Set(headers).size !== headers.length) throw new Error('CSV contains duplicate column names after normalization.');
  if (!headers.includes('registrationnumber')) throw new Error('CSV must include a Registration Number column.');
  return nonEmpty.slice(1).map((cells) => Object.fromEntries(headers.map((header, index) => [header, (cells[index] ?? '').trim()])));
}

export function normalizeHeader(value: string): string {
  const key = value.replace(/^\uFEFF/, '').trim().toLocaleLowerCase().replace(/[^a-z0-9]/g, '');
  const aliases: Record<string, string> = {
    registrationno: 'registrationnumber', regno: 'registrationnumber', rollno: 'registrationnumber', studentregistrationnumber: 'registrationnumber',
    tenth: 'tenthpercentage', tenthpercent: 'tenthpercentage', tenthpercentage: 'tenthpercentage', '10th': 'tenthpercentage', '10thpercent': 'tenthpercentage', '10thpercentage': 'tenthpercentage', sscpercentage: 'tenthpercentage',
    twelfth: 'twelfthpercentage', twelfthpercent: 'twelfthpercentage', twelfthpercentage: 'twelfthpercentage', '12th': 'twelfthpercentage', '12thpercent': 'twelfthpercentage', '12thpercentage': 'twelfthpercentage', hscpercentage: 'twelfthpercentage',
    cgpa: 'cgpa', currentcgpa: 'cgpa', cumulativegpa: 'cgpa', activebacklogs: 'backlogs', backlogcount: 'backlogs',
    totalbacklogs: 'historicalbacklogs', aggregate: 'aggregatepercentage', aggregatepercent: 'aggregatepercentage',
    programme: 'program', degreeprogramme: 'program', branch: 'department', graduationyear: 'graduationyear', passingyear: 'graduationyear',
  };
  if (aliases[key]) return aliases[key];
  const semester = /^sem(?:ester)?(\d+)(sgpa|cgpa|activebacklogs|backlogs|historicalbacklogs)$/.exec(key);
  if (semester) return `semester${semester[1]}${semester[2] === 'backlogs' ? 'activebacklogs' : semester[2]}`;
  return key;
}
