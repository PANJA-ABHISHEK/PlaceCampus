/**
 * Recruiter portal demonstration dataset.
 *
 *   DEMO_MODE=true pnpm --filter @placecampus/api seed:recruiter-demo
 *   DEMO_MODE=true pnpm --filter @placecampus/api reset:recruiter-demo
 *
 * Every record written here carries `isDemoData: true` and `demoDatasetId`.
 * Re-running the seed updates the same records (keyed by stable natural keys)
 * and removes demo rows that the current generator no longer produces, so the
 * dataset never accumulates duplicates. Reset deletes only tagged rows.
 *
 * Dates are generated relative to "now", so active / upcoming / completed /
 * expired drives stay correctly categorised whenever the seed is run.
 */
import * as dotenv from 'dotenv';
import { resolve } from 'node:path';
import mongoose, { Model } from 'mongoose';
import * as bcrypt from 'bcrypt';
import {
  UserRole, DriveStatus, ApplicationStatus, GrantStatus, NotificationType,
  EvidenceType, EvidenceStatus, FacultyAssignmentPurpose, InterviewSlotStatus, ReadinessStatus,
} from '@placecampus/shared-types';
import { UserSchema } from '../../users/schemas/user.schema.js';
import { StudentProfileSchema } from '../../students/schemas/student-profile.schema.js';
import { FacultyAssignmentSchema } from '../../assignments/schemas/faculty-assignment.schema.js';
import { EvidenceSchema } from '../../evidence/schemas/evidence.schema.js';
import { StudentSkillProfileSchema } from '../../skills/schemas/student-skill-profile.schema.js';
import { SkillSchema } from '../../skills/schemas/skill.schema.js';
import { ReadinessSnapshotSchema } from '../../readiness/schemas/readiness-snapshot.schema.js';
import { AssessmentSchema } from '../../assessments/schemas/assessment.schema.js';
import { AssessmentAttemptSchema } from '../../assessments/schemas/assessment-attempt.schema.js';
import { MockInterviewSchema } from '../../interviews/schemas/mock-interview.schema.js';
import { InterviewSlotSchema } from '../../interviews/schemas/interview-slot.schema.js';
import { InterviewFeedbackSchema } from '../../interviews/schemas/interview-feedback.schema.js';
import { PreparationPlanSchema } from '../../preparation/schemas/preparation-plan.schema.js';
import { PlacementDriveSchema } from '../../drives/schemas/placement-drive.schema.js';
import { ApplicationSchema } from '../../applications/schemas/application.schema.js';
import { RecruiterAccessGrantSchema } from '../../recruiter-access/schemas/access-grant.schema.js';
import { RecruiterInterviewSchema } from '../../recruiter/schemas/recruiter-interview.schema.js';
import { NotificationSchema } from '../../notifications/schemas/notification.schema.js';
import { assertSafeDemoSeedTarget } from './seed-safety.js';

dotenv.config({ path: resolve(process.cwd(), '.env') });
dotenv.config({ path: resolve(process.cwd(), '../../.env') });

const DATASET = 'recruiter-portal-demo-v1';
const RECRUITER_EMAIL = 'recruiter.demo@placecampus.local';
const OFFICER_EMAIL = 'placement.demo@placecampus.local';
const ADMIN_EMAIL = 'admin.demo@placecampus.local';
const HEAD_EMAIL = 'head.demo@placecampus.local';
const STUDENT_COUNT = 200;
const FACULTY_COUNT = 100;
const DAY = 86_400_000;
const HOUR = 3_600_000;
const write = { upsert: true, new: true, setDefaultsOnInsert: true, timestamps: false } as const;

// ---------------------------------------------------------------------------
// Deterministic pseudo-random generator: the same seed yields the same people,
// skills and outcomes on every run, so re-seeding is stable.
// ---------------------------------------------------------------------------
function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}
const rand = mulberry32(20_261_122);
const pick = <T>(items: readonly T[]) => items[Math.floor(rand() * items.length)];
const between = (min: number, max: number) => min + rand() * (max - min);
const intBetween = (min: number, max: number) => Math.floor(between(min, max + 1));
function shuffle<T>(items: T[]) {
  for (let i = items.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}
function weighted<T extends string>(weights: Record<T, number>): T {
  const entries = Object.entries(weights) as [T, number][];
  let roll = rand() * entries.reduce((sum, [, weight]) => sum + weight, 0);
  for (const [value, weight] of entries) { roll -= weight; if (roll <= 0) return value; }
  return entries[entries.length - 1][0];
}
/** Splits `total` into whole counts proportional to `weights` (largest remainder). */
function allocate<T extends string>(total: number, weights: Partial<Record<T, number>>) {
  const entries = Object.entries(weights) as [T, number][];
  const sum = entries.reduce((acc, [, w]) => acc + w, 0);
  const raw = entries.map(([key, w]) => ({ key, exact: (total * w) / sum }));
  const result = Object.fromEntries(raw.map(({ key, exact }) => [key, Math.floor(exact)])) as Record<T, number>;
  let remaining = total - Object.values<number>(result).reduce((acc, n) => acc + n, 0);
  for (const { key } of [...raw].sort((a, b) => (b.exact % 1) - (a.exact % 1))) {
    if (remaining-- <= 0) break;
    result[key] += 1;
  }
  return result;
}
/** A weekday business-hours slot in IST (stored as UTC). */
function businessSlot(time: number) {
  const date = new Date(time);
  while ([0, 6].includes(date.getUTCDay())) date.setTime(date.getTime() + DAY);
  date.setUTCHours(intBetween(4, 10), pick([0, 30]), 0, 0); // 09:30–16:00 IST
  return date;
}

// ---------------------------------------------------------------------------
// Synthetic people
// ---------------------------------------------------------------------------
const firstNames = ['Aarav', 'Aditi', 'Aditya', 'Ananya', 'Arjun', 'Diya', 'Ishaan', 'Kavya', 'Meera', 'Neel', 'Nisha', 'Pranav', 'Riya', 'Rohan', 'Saanvi', 'Vihaan', 'Zoya', 'Ira', 'Kabir', 'Mira', 'Tanvi', 'Yash', 'Sneha', 'Harsh', 'Pooja', 'Siddharth', 'Lavanya', 'Karthik', 'Anjali', 'Varun'];
const lastNames = ['Sharma', 'Patel', 'Verma', 'Reddy', 'Nair', 'Singh', 'Iyer', 'Mehta', 'Rao', 'Gupta', 'Kulkarni', 'Menon', 'Das', 'Joshi', 'Bhat'];
const branches = [
  { name: 'Computer Science Engineering', code: 'CSE', weight: 30 },
  { name: 'Information Technology', code: 'IT', weight: 20 },
  { name: 'Electronics and Communication', code: 'ECE', weight: 18 },
  { name: 'Electrical Engineering', code: 'EE', weight: 12 },
  { name: 'Mechanical Engineering', code: 'ME', weight: 10 },
  { name: 'Civil Engineering', code: 'CE', weight: 10 },
] as const;
type BranchName = (typeof branches)[number]['name'];
const CSE = 'Computer Science Engineering', IT = 'Information Technology', ECE = 'Electronics and Communication', EE = 'Electrical Engineering';
const ALL_BRANCHES = branches.map((b) => b.name) as BranchName[];

const skillPools: Record<BranchName, string[]> = {
  'Computer Science Engineering': ['Java', 'Python', 'JavaScript', 'TypeScript', 'React', 'Node.js', 'SQL', 'MongoDB', 'Docker', 'AWS', 'Data Structures', 'Spring Boot', 'Machine Learning', 'Git'],
  'Information Technology': ['Java', 'Python', 'JavaScript', 'React', 'Node.js', 'SQL', 'HTML/CSS', 'Spring Boot', 'Linux', 'Git', 'Power BI', 'Docker', 'AWS'],
  'Electronics and Communication': ['C++', 'Python', 'Embedded C', 'MATLAB', 'SQL', 'Linux', 'IoT', 'Java', 'Machine Learning', 'JavaScript'],
  'Electrical Engineering': ['Python', 'MATLAB', 'C++', 'SQL', 'Power Systems', 'Excel', 'Power BI', 'Java', 'Linux'],
  'Mechanical Engineering': ['AutoCAD', 'SolidWorks', 'Python', 'Excel', 'SQL', 'Power BI', 'MATLAB', 'Java'],
  'Civil Engineering': ['AutoCAD', 'STAAD Pro', 'Excel', 'Python', 'SQL', 'Power BI', 'Project Planning'],
};
const projectTemplates: Record<BranchName, string[]> = {
  'Computer Science Engineering': ['Campus event booking platform (React, Node.js)', 'Distributed URL shortener with caching', 'Resume keyword analyser using NLP', 'Real-time chat application with WebSockets', 'Expense tracker with role-based access'],
  'Information Technology': ['Library management REST API (Spring Boot)', 'Hostel complaint portal with dashboards', 'Inventory analytics dashboard (Power BI)', 'Online quiz platform with timed tests'],
  'Electronics and Communication': ['IoT air-quality monitor with cloud dashboard', 'Gesture-controlled robot using Arduino', 'Image denoising with convolutional filters', 'Smart attendance system with RFID'],
  'Electrical Engineering': ['Solar MPPT controller simulation in MATLAB', 'Load forecasting with regression models', 'Smart energy meter prototype', 'Fault detection in transmission lines'],
  'Mechanical Engineering': ['CAD design of an electric go-kart chassis', 'Thermal analysis of a heat exchanger', 'Production line data analysis in Excel', 'Predictive maintenance model for pumps'],
  'Civil Engineering': ['Structural design of a G+3 residential building', 'Traffic flow study using survey data', 'Cost estimation tool for road projects', 'Rainwater harvesting feasibility study'],
};
const internships = ['Software engineering intern, fictional fintech startup (8 weeks)', 'Data analytics intern, fictional retail analytics firm (6 weeks)', 'Web development intern, campus incubator project (10 weeks)', 'Embedded systems intern, fictional electronics lab (8 weeks)', 'Operations analyst intern, fictional logistics company (6 weeks)', 'Cloud support intern, fictional managed-services provider (12 weeks)'];

// ---------------------------------------------------------------------------
// Fictional employers and drives
// ---------------------------------------------------------------------------
type Lifecycle = 'ACTIVE' | 'UPCOMING' | 'COMPLETED' | 'EXPIRED';
const driveDefinitions: {
  company: string; industry: string; about: string; location: string; workMode: string;
  role: string; packageLabel: string; employmentType: string; lifecycle: Lifecycle;
  branches: BranchName[]; minCgpa: number; graduationYear?: number; skills: string[]; target: number;
  openEligibility?: boolean;
}[] = [
  { company: 'Northstar Digital Labs', industry: 'Software Products', about: 'Builds collaboration software for mid-sized enterprises.', location: 'Bengaluru', workMode: 'HYBRID', role: 'Software Development Engineer', packageLabel: '₹14–18 LPA', employmentType: 'Full-time', lifecycle: 'ACTIVE', branches: [CSE, IT, ECE], minCgpa: 7, graduationYear: 2027, skills: ['Data Structures', 'Java', 'SQL'], target: 42 },
  { company: 'Copperleaf Analytics', industry: 'Data & Analytics', about: 'Decision-intelligence consultancy serving retail and logistics clients.', location: 'Pune', workMode: 'ONSITE', role: 'Data Analyst', packageLabel: '₹7–9 LPA', employmentType: 'Full-time', lifecycle: 'ACTIVE', branches: ALL_BRANCHES, minCgpa: 6.5, skills: ['SQL', 'Python', 'Power BI'], target: 56 },
  { company: 'Mosaic Harbor Technologies', industry: 'Digital Services', about: 'Designs web and mobile platforms for growing businesses.', location: 'Mumbai', workMode: 'HYBRID', role: 'Frontend Developer', packageLabel: '₹8–11 LPA', employmentType: 'Full-time', lifecycle: 'ACTIVE', branches: [CSE, IT, ECE, EE], minCgpa: 6.5, skills: ['JavaScript', 'React', 'HTML/CSS'], target: 46 },
  { company: 'Asterion Systems', industry: 'Enterprise AI', about: 'Automation and machine-learning platforms for manufacturing.', location: 'Hyderabad', workMode: 'ONSITE', role: 'Machine Learning Engineer', packageLabel: '₹16–20 LPA', employmentType: 'Full-time', lifecycle: 'UPCOMING', branches: [CSE, IT, ECE, EE], minCgpa: 7.5, graduationYear: 2027, skills: ['Python', 'Machine Learning', 'SQL'], target: 0 },
  { company: 'Quarryline Cloud', industry: 'Cloud Infrastructure', about: 'Cloud reliability and developer-tooling company.', location: 'Noida', workMode: 'REMOTE', role: 'DevOps Engineer', packageLabel: '₹10–13 LPA', employmentType: 'Internship to full-time', lifecycle: 'UPCOMING', branches: [CSE, IT, ECE, EE], minCgpa: 6.5, skills: ['Linux', 'Docker', 'AWS'], target: 0 },
  { company: 'Bluepeak Networks', industry: 'Telecommunications', about: 'Network infrastructure and connectivity software.', location: 'Chennai', workMode: 'ONSITE', role: 'Backend Developer', packageLabel: '₹12–15 LPA', employmentType: 'Full-time', lifecycle: 'COMPLETED', branches: [CSE, IT, ECE], minCgpa: 7, skills: ['Java', 'Spring Boot', 'SQL'], target: 44 },
  { company: 'Meridian Mobility Works', industry: 'Automotive & EV', about: 'Electric-mobility engineering and connected-vehicle software.', location: 'Pune', workMode: 'ONSITE', role: 'Java Developer', packageLabel: '₹6.5–8 LPA', employmentType: 'Full-time', lifecycle: 'COMPLETED', branches: ALL_BRANCHES, minCgpa: 6, skills: ['Java', 'SQL', 'Git'], target: 52 },
  { company: 'HelioGrid Energy', industry: 'Renewable Energy', about: 'Grid-management software for solar and wind operators.', location: 'Gurugram', workMode: 'HYBRID', role: 'Full Stack Developer', packageLabel: '₹9–12 LPA', employmentType: 'Full-time', lifecycle: 'EXPIRED', branches: [CSE, IT, ECE, EE], minCgpa: 6.5, skills: ['JavaScript', 'Node.js', 'MongoDB'], target: 44 },
  // A clearly open entry-level opportunity ensures students can discover and
  // apply to at least one drive while building verified skills or completing
  // their academic profile. With no configured criteria, the eligibility
  // engine correctly treats every student as eligible.
  { company: 'Campus Launchpad', industry: 'Graduate Careers', about: 'A fictional early-career program introducing graduates to mentored project work.', location: 'Remote', workMode: 'REMOTE', role: 'Graduate Associate', packageLabel: '₹5–7 LPA', employmentType: 'Full-time', lifecycle: 'ACTIVE', branches: ALL_BRANCHES, minCgpa: 0, skills: [], target: 0, openEligibility: true },
];

const S = ApplicationStatus;
type Stage = 'APPLIED' | 'UNDER_REVIEW' | 'SHORTLISTED' | 'INTERVIEW_SCHEDULED' | 'OFFER_RELEASED' | 'SELECTED';
const progression: Stage[] = [S.APPLIED, S.UNDER_REVIEW, S.SHORTLISTED, S.INTERVIEW_SCHEDULED, S.OFFER_RELEASED, S.SELECTED];
/** Share of each drive's applications at each stage; depends on where the drive is in its lifecycle. */
const stageMix: Record<'ACTIVE' | 'COMPLETED' | 'EXPIRED', Partial<Record<Stage | 'REJECTED', number>>> = {
  ACTIVE: { APPLIED: 28, UNDER_REVIEW: 22, SHORTLISTED: 16, INTERVIEW_SCHEDULED: 13, OFFER_RELEASED: 4, SELECTED: 3, REJECTED: 14 },
  COMPLETED: { INTERVIEW_SCHEDULED: 5, OFFER_RELEASED: 9, SELECTED: 18, REJECTED: 68 },
  EXPIRED: { APPLIED: 8, UNDER_REVIEW: 22, SHORTLISTED: 20, INTERVIEW_SCHEDULED: 16, OFFER_RELEASED: 6, SELECTED: 4, REJECTED: 24 },
};
const screeningNotes: Record<string, string[]> = {
  APPLIED: ['Awaiting first-pass resume screen.', 'Profile received; check project depth during screening.'],
  UNDER_REVIEW: ['Good academic record; reviewing project portfolio.', 'Resume screened; verifying internship details.', 'Strong fundamentals on paper — confirm hands-on experience.'],
  SHORTLISTED: ['Clear project ownership; shortlisted for technical rounds.', 'Strong skill match against the job description.', 'Shortlisted — solid problem-solving examples in resume.'],
  INTERVIEW_SCHEDULED: ['Technical rounds in progress; confident communicator.', 'Cleared screening test; panel interview pending.'],
  OFFER_RELEASED: ['All rounds cleared. Offer letter shared; awaiting acceptance.', 'Offer released after HR round; joining date to be confirmed.'],
  SELECTED: ['Offer accepted. Onboarding documents requested.', 'Selected — strong performance across technical rounds.'],
  REJECTED: ['Skill match below the bar for this role.', 'Did not clear the technical round.', 'Profile does not meet current role requirements.', 'Communication round feedback below expectations.'],
};
const rounds = ['Technical Round 1', 'Technical Round 2', 'Managerial Round', 'HR Round'] as const;
const roundInstructions: Record<string, string> = {
  'Technical Round 1': 'Data structures and problem-solving discussion (45 min). Keep an editor ready.',
  'Technical Round 2': 'System design and project deep-dive (60 min).',
  'Managerial Round': 'Scenario-based discussion with the hiring manager (30 min).',
  'HR Round': 'Compensation, location preference and joining timeline (20 min).',
};
const feedbackComments = {
  ADVANCE: ['Clear reasoning and well-structured answers. Recommend moving forward.', 'Strong fundamentals; explained project trade-offs well.', 'Good communication and ownership mindset.'],
  HOLD: ['Adequate answers; needs more depth in core concepts.', 'Mixed performance; consider for a backup slot.'],
  DO_NOT_ADVANCE: ['Struggled with core problem-solving questions.', 'Limited understanding of own project architecture.', 'Communication was unclear under follow-up questions.'],
};

async function getModels() {
  await mongoose.connect(process.env.MONGODB_URI!);
  const conn = mongoose.connection;
  return {
    users: conn.model('User', UserSchema) as Model<any>,
    profiles: conn.model('StudentProfile', StudentProfileSchema) as Model<any>,
    assignments: conn.model('FacultyAssignment', FacultyAssignmentSchema) as Model<any>,
    evidence: conn.model('Evidence', EvidenceSchema) as Model<any>,
    skillProfiles: conn.model('StudentSkillProfile', StudentSkillProfileSchema) as Model<any>,
    skills: conn.model('Skill', SkillSchema) as Model<any>,
    readiness: conn.model('ReadinessSnapshot', ReadinessSnapshotSchema) as Model<any>,
    assessments: conn.model('Assessment', AssessmentSchema) as Model<any>,
    attempts: conn.model('AssessmentAttempt', AssessmentAttemptSchema) as Model<any>,
    mockInterviews: conn.model('MockInterview', MockInterviewSchema) as Model<any>,
    interviewSlots: conn.model('InterviewSlot', InterviewSlotSchema) as Model<any>,
    interviewFeedback: conn.model('InterviewFeedbackRecord', InterviewFeedbackSchema) as Model<any>,
    preparationPlans: conn.model('PreparationPlan', PreparationPlanSchema) as Model<any>,
    drives: conn.model('PlacementDrive', PlacementDriveSchema) as Model<any>,
    applications: conn.model('PlacementApplication', ApplicationSchema) as Model<any>,
    grants: conn.model('RecruiterAccessGrant', RecruiterAccessGrantSchema) as Model<any>,
    interviews: conn.model('RecruiterInterview', RecruiterInterviewSchema) as Model<any>,
    notifications: conn.model('Notification', NotificationSchema) as Model<any>,
  };
}

/** `$set` for defined values, `$unset` for undefined ones, so re-seeding never leaves stale fields behind. */
function setFields(fields: Record<string, unknown>) {
  const $set: Record<string, unknown> = {};
  const $unset: Record<string, ''> = {};
  for (const [key, value] of Object.entries(fields)) {
    if (value === undefined) $unset[key] = '';
    else $set[key] = value;
  }
  return Object.keys($unset).length ? { $set, $unset } : { $set };
}

function assertPassword() {
  if (!process.env.DEMO_ACCOUNT_PASSWORD) throw new Error('Set DEMO_ACCOUNT_PASSWORD before seeding.');
}

/** Upserts a demo-owned account; refuses if the email belongs to a real account. */
async function upsertDemoUser(models: Awaited<ReturnType<typeof getModels>>, email: string, fields: Record<string, unknown>, createdAt: Date) {
  return models.users.findOneAndUpdate(
    { email, isDemoData: true },
    { $set: { ...fields, email, isActive: true, accountStatus: 'ACTIVE', isDemoData: true, demoDatasetId: DATASET, updatedAt: new Date() }, $setOnInsert: { mustChangePassword: false, createdAt } },
    write,
  );
}

async function seed() {
  assertSafeDemoSeedTarget();
  assertPassword();
  const models = await getModels();
  const now = Date.now();
  const passwordHash = await bcrypt.hash(process.env.DEMO_ACCOUNT_PASSWORD!, 12);

  // ---- Students (generated up front so emails can be conflict-checked) ----
  const students = Array.from({ length: STUDENT_COUNT }, (_, i) => {
    const first = firstNames[i % firstNames.length];
    const last = lastNames[(i * 7 + Math.floor(i / firstNames.length)) % lastNames.length];
    const branch = weighted(Object.fromEntries(branches.map((b) => [b.name, b.weight])) as Record<BranchName, number>);
    const code = branches.find((b) => b.name === branch)!.code;
    const graduationYear = Number(weighted({ 2026: 40, 2027: 45, 2028: 15 }));
    const cgpa = Number(Math.min(9.8, 5.9 + ((rand() + rand() + rand()) / 3) * 4).toFixed(2));
    const pool = skillPools[branch];
    const studentSkills = shuffle([...pool]).slice(0, intBetween(4, Math.min(7, pool.length)));
    const serial = String(i + 1).padStart(3, '0');
    const registrationNumber = `DEMO-${graduationYear}-${code}-${serial}`;
    return {
      fullName: `${first} ${last}`,
      email: `${first}.${last}.${serial}@example.com`.toLowerCase(),
      branch, graduationYear, cgpa, skills: studentSkills, registrationNumber,
      projects: shuffle([...projectTemplates[branch]]).slice(0, intBetween(2, 3)),
      internshipExperience: rand() < 0.42 ? [pick(internships)] : [],
      phone: `+91 90000 ${String(10000 + i).slice(-5)}`,
      registeredAt: new Date(now - intBetween(95, 240) * DAY - intBetween(0, 23) * HOUR),
    };
  });

  // Keep a small, explicit cloud-ready subset in the synthetic cohort so the
  // Quarryline drive has real, explainable eligible rows in the placement
  // officer view. These are ordinary demo profiles with matching academics,
  // department and verified skills, not presentation-only rows.
  for (const [index, cgpa] of [[21, 7.2], [22, 7.8], [23, 8.4]] as const) {
    const student = students[index];
    student.branch = IT;
    student.graduationYear = 2027;
    student.cgpa = cgpa;
    student.skills = ['Linux', 'Docker', 'AWS', 'Git', 'Python'];
    student.registrationNumber = `DEMO-2027-IT-${String(index + 1).padStart(3, '0')}`;
    student.projects = [
      'AWS-hosted Docker deployment pipeline',
      'Linux service monitoring dashboard',
    ];
  }

  // A realistic but entirely fictional teaching roster for the faculty portal.
  const faculty = Array.from({ length: FACULTY_COUNT }, (_, i) => {
    const serial = String(i + 1).padStart(3, '0');
    const first = firstNames[(i * 3 + 5) % firstNames.length];
    const last = lastNames[(i * 11 + 2) % lastNames.length];
    const department = branches[i % branches.length].name;
    const designation = ['Assistant Professor', 'Associate Professor', 'Professor', 'Lecturer'][i % 4];
    return {
      email: `faculty.${serial}@demo.placecampus.local`,
      fullName: `${first} ${last}`,
      department,
      designation,
      employeeId: `DEMO-FAC-${serial}`,
      createdAt: new Date(now - (160 + (i % 700)) * DAY),
    };
  });

  const reservedEmails = [RECRUITER_EMAIL, OFFICER_EMAIL, ADMIN_EMAIL, HEAD_EMAIL, ...students.map((s) => s.email), ...faculty.map((f) => f.email)];
  const occupied = await models.users.find({ email: { $in: reservedEmails }, isDemoData: { $ne: true } }).select('email').lean();
  if (occupied.length) throw new Error(`Refusing to overwrite existing non-demo accounts: ${occupied.map((u: any) => u.email).join(', ')}`);

  const recruiter = await upsertDemoUser(models, RECRUITER_EMAIL, { fullName: 'Demo Recruiter', passwordHash, role: UserRole.RECRUITER, companyName: 'Demo Technologies' }, new Date(now - 120 * DAY));
  const officer = await upsertDemoUser(models, OFFICER_EMAIL, { fullName: 'Demo Placement Officer', passwordHash, role: UserRole.PLACEMENT_OFFICER }, new Date(now - 200 * DAY));
  const admin = await upsertDemoUser(models, ADMIN_EMAIL, { fullName: 'Demo Administrator', passwordHash, role: UserRole.ADMIN }, new Date(now - 220 * DAY));
  const placementHead = await upsertDemoUser(models, HEAD_EMAIL, { fullName: 'Demo Placement Head', passwordHash, role: UserRole.PLACEMENT_HEAD }, new Date(now - 210 * DAY));
  const recruiterId = String(recruiter._id);

  const facultyRecords: { userId: string; data: (typeof faculty)[number] }[] = [];
  for (const member of faculty) {
    const user = await upsertDemoUser(models, member.email, {
      fullName: member.fullName,
      passwordHash,
      role: UserRole.FACULTY,
      department: member.department,
      designation: member.designation,
      employeeId: member.employeeId,
      emailStatus: 'UNVERIFIED',
      identityStatus: 'UNCONFIRMED',
      employmentStatus: 'ACTIVE',
    }, member.createdAt);
    facultyRecords.push({ userId: String(user._id), data: member });
  }

  const studentRecords: { userId: string; data: (typeof students)[number] }[] = [];
  for (const student of students) {
    const user = await upsertDemoUser(models, student.email, { fullName: student.fullName, passwordHash, role: UserRole.STUDENT }, student.registeredAt);
    const userId = String(user._id);
    await models.profiles.findOneAndUpdate(
      { userId },
      { $set: {
        userId, registrationNumber: student.registrationNumber, phone: student.phone,
        university: 'Demonstration Institute of Technology (fictional)', department: student.branch, program: `B.Tech ${student.branch}`,
        batch: `${student.graduationYear - 4}-${student.graduationYear}`, graduationYear: student.graduationYear, cgpa: student.cgpa, backlogs: 0,
        currentSemester: student.graduationYear === 2026 ? 7 : student.graduationYear === 2027 ? 5 : 3,
        skills: student.skills, projects: student.projects, internshipExperience: student.internshipExperience,
        bio: `Fictional demonstration profile — ${student.branch} student.`,
        isDemoData: true, demoDatasetId: DATASET, createdAt: student.registeredAt, updatedAt: new Date(now - intBetween(1, 30) * DAY),
      }, $unset: { resumeUrl: 1 } },
      write,
    );
    studentRecords.push({ userId, data: student });
  }

  // ---- Student-to-faculty relationships and faculty review work ----
  const facultyForStudent = new Map<string, string>();
  for (let i = 0; i < studentRecords.length; i += 1) {
    const student = studentRecords[i];
    const facultyMember = facultyRecords[Math.floor(i / 2)];
    facultyForStudent.set(student.userId, facultyMember.userId);
    await models.assignments.findOneAndUpdate(
      { facultyUserId: facultyMember.userId, studentId: student.userId, demoDatasetId: DATASET },
      { $set: {
        facultyUserId: facultyMember.userId,
        studentId: student.userId,
        purposes: [FacultyAssignmentPurpose.MENTOR, FacultyAssignmentPurpose.EVIDENCE_REVIEWER, FacultyAssignmentPurpose.INTERVIEWER],
        status: 'ACTIVE',
        conflictOfInterest: false,
        validFrom: new Date(now - 120 * DAY),
        assignedBy: String(officer._id),
        source: 'SEED',
        reason: 'Fictional demonstration cohort assignment',
        isDemoData: true,
        demoDatasetId: DATASET,
        createdAt: new Date(now - 120 * DAY),
        updatedAt: new Date(now),
      } },
      write,
    );
  }

  const evidenceByStudent = new Map<string, { pendingId: any; verifiedProjectId: any }>();
  for (let i = 0; i < studentRecords.length; i += 1) {
    const student = studentRecords[i];
    const facultyId = facultyForStudent.get(student.userId)!;
    const createdAt = student.data.registeredAt;
    const dueAt = new Date(now + (i % 4 === 0 ? -DAY : 2 * DAY));
    const pending = await models.evidence.findOneAndUpdate(
      { studentId: student.userId, title: 'Cloud fundamentals certificate', demoDatasetId: DATASET },
      { $set: {
        studentId: student.userId,
        title: 'Cloud fundamentals certificate',
        description: 'Completion record for a fictional introductory cloud computing course.',
        type: EvidenceType.CERTIFICATION,
        status: EvidenceStatus.NEEDS_REVIEW,
        issuer: 'Demonstration Institute of Technology',
        issuedDate: new Date(now - (35 + i % 300) * DAY).toISOString().slice(0, 10),
        reviewerId: facultyId,
        reviewAssignedAt: new Date(createdAt.getTime() + 3 * DAY),
        reviewDueAt: dueAt,
        isDemoData: true,
        demoDatasetId: DATASET,
        createdAt,
        updatedAt: new Date(now - (i % 10) * DAY),
      } },
      write,
    );
    const project = await models.evidence.findOneAndUpdate(
      { studentId: student.userId, title: student.data.projects[0], demoDatasetId: DATASET },
      { $set: {
        studentId: student.userId,
        title: student.data.projects[0],
        description: 'Fictional project portfolio evidence with a short implementation summary and repository review notes.',
        type: EvidenceType.PROJECT,
        status: EvidenceStatus.VERIFIED,
        issuer: 'Demonstration Institute of Technology',
        issuedDate: new Date(now - (20 + i % 240) * DAY).toISOString().slice(0, 10),
        reviewerId: facultyId,
        reviewAssignedAt: new Date(createdAt.getTime() + 2 * DAY),
        reviewDueAt: new Date(createdAt.getTime() + 5 * DAY),
        verifiedAt: new Date(now - (5 + i % 45) * DAY).toISOString(),
        isDemoData: true,
        demoDatasetId: DATASET,
        createdAt: new Date(createdAt.getTime() + DAY),
        updatedAt: new Date(now - (5 + i % 45) * DAY),
      } },
      write,
    );
    evidenceByStudent.set(student.userId, { pendingId: pending._id, verifiedProjectId: project._id });
  }

  // ---- Coordinator review queue: realistic, explicitly escalated demo cases ----
  // Keep these as evidence records so the admin queue, faculty reviewer options,
  // reassignment action, and student evidence history all use the same source.
  const coordinatorCases = [
    { type: EvidenceType.CERTIFICATION, title: 'AWS Cloud Practitioner certificate', issuer: 'Amazon Web Services Training', reasonCode: 'NEEDS_SUBJECT_EXPERT', comment: 'Please confirm the certification level and validate the badge against the issuer record.' },
    { type: EvidenceType.INTERNSHIP, title: 'Software engineering internship completion', issuer: 'Northstar Digital Labs', reasonCode: 'POLICY_QUESTION', comment: 'The internship dates overlap the academic term; please confirm the evidence policy.' },
    { type: EvidenceType.PROJECT, title: 'Campus accessibility audit and redesign', issuer: 'Student project portfolio', reasonCode: 'SUSPECTED_FRAUD', comment: 'Submitted repository ownership differs from the name on the attached project report.' },
    { type: EvidenceType.CERTIFICATION, title: 'Google Data Analytics certificate', issuer: 'Google Career Certificates', reasonCode: 'CONFLICT_OF_INTEREST', comment: 'The assigned reviewer disclosed a personal connection and requested reassignment.' },
    { type: EvidenceType.HACKATHON, title: 'Inter-college innovation challenge finalist', issuer: 'National Student Innovation Forum', reasonCode: 'NEEDS_SUBJECT_EXPERT', comment: 'Please confirm the finalist category and team contribution before accepting this achievement.' },
    { type: EvidenceType.ACADEMIC, title: 'Published undergraduate research paper', issuer: 'Journal of Emerging Computing Research', reasonCode: 'POLICY_QUESTION', comment: 'Coordinator guidance is requested on whether this publication qualifies for academic credit.' },
    { type: EvidenceType.CODING_PROFILE, title: 'Competitive programming profile', issuer: 'CodeChef', reasonCode: 'SUSPECTED_FRAUD', comment: 'The linked account handle does not match the identity shown in the supporting screenshot.' },
    { type: EvidenceType.CERTIFICATION, title: 'Microsoft Azure Fundamentals credential', issuer: 'Microsoft Learn', reasonCode: 'CONFLICT_OF_INTEREST', comment: 'Reviewer requested a neutral reviewer after recognizing the candidate.' },
    { type: EvidenceType.INTERNSHIP, title: 'Frontend developer internship evaluation', issuer: 'BrightPath Software', reasonCode: 'POLICY_QUESTION', comment: 'The submitted letter does not specify total working hours; please advise on the minimum requirement.' },
    { type: EvidenceType.PROJECT, title: 'IoT energy monitoring prototype', issuer: 'Student project portfolio', reasonCode: 'NEEDS_SUBJECT_EXPERT', comment: 'A reviewer with embedded systems experience is requested to assess the implementation evidence.' },
    { type: EvidenceType.ACHIEVEMENT, title: 'Best student paper award', issuer: 'Regional Engineering Research Symposium', reasonCode: 'SUSPECTED_FRAUD', comment: 'Award certificate and event results list different paper titles; verify before accepting.' },
    { type: EvidenceType.CERTIFICATION, title: 'NPTEL Programming in Java certificate', issuer: 'NPTEL', reasonCode: 'NEEDS_SUBJECT_EXPERT', comment: 'Please validate the certificate score and course completion details.' },
    { type: EvidenceType.HACKATHON, title: 'Smart India Hackathon internal finalist', issuer: 'Institutional Innovation Cell', reasonCode: 'POLICY_QUESTION', comment: 'Please confirm how internal selection rounds should be categorized in the evidence rubric.' },
    { type: EvidenceType.PROJECT, title: 'Predictive maintenance analytics dashboard', issuer: 'Student project portfolio', reasonCode: 'CONFLICT_OF_INTEREST', comment: 'Reviewer mentored the project team and requested independent review.' },
    { type: EvidenceType.CODING_PROFILE, title: 'LeetCode contest achievement', issuer: 'LeetCode', reasonCode: 'SUSPECTED_FRAUD', comment: 'The evidence screenshot appears to show a different profile handle than the submitted URL.' },
    { type: EvidenceType.INTERNSHIP, title: 'Mechanical design internship completion', issuer: 'Vertex Manufacturing Solutions', reasonCode: 'NEEDS_SUBJECT_EXPERT', comment: 'A reviewer with mechanical design experience is requested to validate the work summary.' },
  ] as const;
  for (let i = 0; i < coordinatorCases.length; i += 1) {
    const student = studentRecords[i];
    const reviewerId = facultyForStudent.get(student.userId)!;
    const item = coordinatorCases[i];
    const createdAt = new Date(now - (1 + (i % 9)) * DAY - (i % 6) * HOUR);
    await models.evidence.findOneAndUpdate(
      { studentId: student.userId, title: item.title, demoDatasetId: DATASET },
      {
        $set: {
          studentId: student.userId,
          title: item.title,
          description: `Fictional demonstration evidence submitted by ${student.data.fullName} for coordinator review. Supporting materials are synthetic and are not claims about a real person.`,
          type: item.type,
          status: EvidenceStatus.NEEDS_REVIEW,
          issuer: item.issuer,
          issuedDate: new Date(now - (25 + i * 11) * DAY).toISOString().slice(0, 10),
          reviewQueue: 'COORDINATOR',
          reviewEscalation: {
            reasonCode: item.reasonCode,
            comment: item.comment,
            by: reviewerId,
            at: new Date(createdAt.getTime() + 4 * HOUR),
            previousReviewerId: reviewerId,
          },
          reviewAssignedAt: new Date(createdAt.getTime() - 4 * HOUR),
          reviewDueAt: new Date(now + (1 + (i % 3)) * DAY),
          isDemoData: true,
          demoDatasetId: DATASET,
          createdAt,
          updatedAt: new Date(now - (i % 4) * HOUR),
        },
        $unset: { reviewerId: 1, reviewClaimedBy: 1, reviewLockExpiresAt: 1 },
      },
      write,
    );
  }

  // ---- Canonical skills, assessments, attempts and verified student skills ----
  const skillNames = [...new Set([
    ...studentRecords.flatMap((student) => student.data.skills),
    ...driveDefinitions.flatMap((drive) => drive.skills),
  ])];
  const skillByName = new Map<string, any>();
  for (const name of skillNames) {
    const normalizedName = name.toLowerCase().replace(/[^a-z0-9]/g, '');
    const skill = await models.skills.findOneAndUpdate(
      { normalizedName },
      { $set: { name, normalizedName, active: true } },
      write,
    );
    skillByName.set(name, skill);
  }

  const assessmentDefinitions = [
    {
      title: 'Programming Fundamentals Checkpoint', skill: 'Java', topic: 'programming fundamentals', questions: [
        { questionText: 'Which Java type stores a whole number without a decimal part?', options: ['int', 'boolean', 'char[]', 'double'], correctAnswer: 'int', explanation: 'The int primitive stores signed whole numbers.' },
        { questionText: 'What does the JVM do when a Java application runs?', options: ['Executes compiled bytecode', 'Creates database tables', 'Rewrites source comments', 'Hosts DNS records'], correctAnswer: 'Executes compiled bytecode', explanation: 'The JVM loads and executes Java bytecode.' },
        { questionText: 'Which keyword prevents a local variable from being reassigned?', options: ['final', 'static', 'native', 'transient'], correctAnswer: 'final', explanation: 'A final local variable can be assigned once.' },
        { questionText: 'Which collection preserves insertion order and allows duplicate elements?', options: ['ArrayList', 'HashSet', 'TreeSet', 'HashMap'], correctAnswer: 'ArrayList', explanation: 'ArrayList preserves element order and permits duplicates.' },
      ],
    },
    {
      title: 'SQL Querying Checkpoint', skill: 'SQL', topic: 'relational data and SQL', questions: [
        { questionText: 'Which clause filters rows before grouping?', options: ['WHERE', 'HAVING', 'ORDER BY', 'LIMIT'], correctAnswer: 'WHERE', explanation: 'WHERE filters input rows before grouping and aggregation.' },
        { questionText: 'Which join keeps every row from the left table?', options: ['LEFT JOIN', 'INNER JOIN', 'CROSS JOIN', 'SELF JOIN'], correctAnswer: 'LEFT JOIN', explanation: 'LEFT JOIN preserves all left-side rows and matches right-side rows when available.' },
        { questionText: 'Which aggregate counts non-null values in a column?', options: ['COUNT(column)', 'SUM(column)', 'AVG(column)', 'MAX(column)'], correctAnswer: 'COUNT(column)', explanation: 'COUNT(column) ignores null values in that column.' },
        { questionText: 'Which constraint prevents duplicate values in a column?', options: ['UNIQUE', 'DEFAULT', 'CHECK', 'FOREIGN KEY'], correctAnswer: 'UNIQUE', explanation: 'A UNIQUE constraint prevents duplicate values.' },
      ],
    },
    {
      title: 'Data Structures Checkpoint', skill: 'Data Structures', topic: 'data structures and complexity', questions: [
        { questionText: 'What is the time complexity of binary search on a sorted array?', options: ['O(log n)', 'O(n)', 'O(n log n)', 'O(1)'], correctAnswer: 'O(log n)', explanation: 'Binary search halves the remaining search interval each step.' },
        { questionText: 'Which structure follows last-in, first-out order?', options: ['Stack', 'Queue', 'Heap', 'Graph'], correctAnswer: 'Stack', explanation: 'A stack removes the most recently added item first.' },
        { questionText: 'Which traversal visits a binary search tree in sorted order?', options: ['In-order', 'Pre-order', 'Post-order', 'Level-order'], correctAnswer: 'In-order', explanation: 'Left, node, right traversal visits a BST in key order.' },
        { questionText: 'Which structure is commonly used for breadth-first search?', options: ['Queue', 'Stack', 'Hash set only', 'Binary heap only'], correctAnswer: 'Queue', explanation: 'A queue processes BFS frontier nodes in first-in, first-out order.' },
      ],
    },
    {
      title: 'Web Development Checkpoint', skill: 'JavaScript', topic: 'web development fundamentals', questions: [
        { questionText: 'Which declaration creates a block-scoped binding that cannot be reassigned?', options: ['const', 'var', 'function', 'with'], correctAnswer: 'const', explanation: 'const creates a block-scoped binding that cannot be reassigned.' },
        { questionText: 'What does Array.prototype.map return?', options: ['A new array', 'The original array only', 'A boolean', 'A promise in all cases'], correctAnswer: 'A new array', explanation: 'map returns a new array containing the callback results.' },
        { questionText: 'Which HTTP method is normally used to retrieve a resource?', options: ['GET', 'POST', 'PATCH', 'DELETE'], correctAnswer: 'GET', explanation: 'GET requests representation data without changing the resource.' },
        { questionText: 'What does JSON.parse do?', options: ['Converts JSON text to a JavaScript value', 'Converts a function to a URL', 'Sorts object keys', 'Sends an HTTP request'], correctAnswer: 'Converts JSON text to a JavaScript value', explanation: 'JSON.parse parses JSON-formatted text.' },
      ],
    },
  ];
  const assessments: any[] = [];
  for (let i = 0; i < assessmentDefinitions.length; i += 1) {
    const definition = assessmentDefinitions[i];
    assessments.push(await models.assessments.findOneAndUpdate(
      { title: definition.title, demoDatasetId: DATASET },
      { $set: {
        title: definition.title,
        description: `Short demonstration assessment covering ${definition.topic}.`,
        type: 'MCQ',
        targetSkillId: skillByName.get(definition.skill)?._id,
        durationMinutes: 20,
        passingScore: 60,
        difficulty: i + 1,
        active: true,
        questions: definition.questions.map((question, questionIndex) => ({
          id: `${DATASET}-${i + 1}-q${questionIndex + 1}`,
          questionText: question.questionText,
          type: 'MCQ',
          options: question.options,
          correctAnswer: question.correctAnswer,
          difficulty: Math.min(3, questionIndex + 1),
          skillId: skillByName.get(definition.skill)?._id,
          explanation: question.explanation,
          active: true,
        })),
        isDemoData: true,
        demoDatasetId: DATASET,
        createdAt: new Date(now - 90 * DAY),
        updatedAt: new Date(now - 7 * DAY),
      } },
      write,
    ));
  }

  for (let i = 0; i < studentRecords.length; i += 1) {
    const student = studentRecords[i];
    const sourceEvidence = evidenceByStudent.get(student.userId)!;
    const entries = student.data.skills.slice(0, 5).map((name, j) => ({
      skillId: skillByName.get(name)._id,
      canonicalName: name,
      level: 2 + ((i + j) % 4),
      verificationStatus: 'VERIFIED',
      sourceEvidenceIds: [sourceEvidence.verifiedProjectId],
      lastVerifiedAt: new Date(now - (j + 1) * DAY).toISOString(),
    }));
    await models.skillProfiles.findOneAndUpdate(
      { studentId: student.userId, demoDatasetId: DATASET },
      { $set: { studentId: student.userId, skills: entries, isDemoData: true, demoDatasetId: DATASET, updatedAt: new Date(now - (i % 20) * DAY) } },
      write,
    );

    for (let assessmentIndex = 0; assessmentIndex < 2; assessmentIndex += 1) {
      const assessment = assessments[(i + assessmentIndex) % assessments.length];
      const percentage = 52 + ((i * 17 + assessmentIndex * 23) % 49);
      const submittedAt = new Date(now - (10 + ((i + assessmentIndex) % 80)) * DAY);
      await models.attempts.findOneAndUpdate(
        { studentId: student.userId, assessmentId: String(assessment._id), demoDatasetId: DATASET },
        { $set: {
          studentId: student.userId,
          assessmentId: assessment._id,
          status: 'EVALUATED',
          startedAt: new Date(submittedAt.getTime() - 18 * 60_000).toISOString(),
          submittedAt: submittedAt.toISOString(),
          answers: Object.fromEntries((assessment.questions ?? []).map((q: any, index: number) => [q.id, index < Math.round(percentage / 25) ? q.correctAnswer : q.options.find((option: string) => option !== q.correctAnswer) ?? q.options[0]])),
          score: Math.round((percentage / 100) * 4),
          percentage,
          passed: percentage >= 60,
          durationSeconds: 600 + (i % 600),
          isDemoData: true,
          demoDatasetId: DATASET,
          createdAt: submittedAt,
          updatedAt: submittedAt,
        } },
        write,
      );
    }
  }

  // ---- Interview history, available slots and calculated readiness ----
  const readinessWeights = { verifiedSkills: 0.32, assessments: 0.24, academics: 0.18, projects: 0.16, interviews: 0.1 };
  for (let i = 0; i < studentRecords.length; i += 1) {
    const student = studentRecords[i];
    const facultyId = facultyForStudent.get(student.userId)!;
    const completedAt = new Date(now - (8 + (i % 75)) * DAY);
    const rubric = {
      technicalKnowledge: 5 + (i % 6),
      problemSolving: 5 + ((i + 2) % 6),
      communication: 5 + ((i + 3) % 6),
      projectDepth: 5 + ((i + 1) % 6),
      conceptualUnderstanding: 5 + ((i + 4) % 6),
      confidence: 5 + ((i + 5) % 6),
    };
    const completed = await models.mockInterviews.findOneAndUpdate(
      { studentId: student.userId, interviewerId: facultyId, title: 'Faculty mock interview — completed', demoDatasetId: DATASET },
      { $set: {
        studentId: student.userId,
        interviewerId: facultyId,
        type: i % 2 ? 'Project Discussion' : 'Technical',
        title: 'Faculty mock interview — completed',
        scheduledAt: completedAt.toISOString(),
        durationMinutes: 45,
        status: 'COMPLETED',
        startedAt: completedAt.toISOString(),
        completedAt: new Date(completedAt.getTime() + 45 * 60_000).toISOString(),
        rubricScores: rubric,
        feedback: 'Fictional practice interview with a structured faculty review.',
        notes: 'Demonstration record; feedback is intended for practice only.',
        isDemoData: true,
        demoDatasetId: DATASET,
        createdAt: completedAt,
        updatedAt: new Date(completedAt.getTime() + 45 * 60_000),
      } },
      write,
    );
    const scores = [5 + (i % 5), 5 + ((i + 1) % 5), 5 + ((i + 2) % 5), 5 + ((i + 3) % 5), 5 + ((i + 4) % 5)];
    const overallInterviewScore = Math.round(scores.reduce((sum, score) => sum + score, 0) / scores.length * 10) / 10;
    await models.interviewFeedback.findOneAndUpdate(
      { interviewId: completed._id, demoDatasetId: DATASET },
      { $set: {
        interviewId: completed._id,
        facultyId,
        studentId: student.userId,
        technicalKnowledge: scores[0],
        problemSolving: scores[1],
        communication: scores[2],
        conceptualUnderstanding: scores[3],
        confidence: scores[4],
        overallScore: overallInterviewScore,
        strengths: 'Explained project decisions clearly and applied core concepts to the practice scenario.',
        improvements: 'Continue timed problem-solving practice and make trade-offs explicit.',
        facultyComments: 'Fictional evaluation for the demonstration dataset.',
        recommendedTopics: ['Data structures', 'Project walkthrough', 'Communication practice'],
        assessment: overallInterviewScore >= 4 ? 'GOOD' : 'AVERAGE',
        isDemoData: true,
        demoDatasetId: DATASET,
        createdAt: new Date(completedAt.getTime() + 45 * 60_000),
        updatedAt: new Date(completedAt.getTime() + 45 * 60_000),
      } },
      write,
    );

    const skillEntries = student.data.skills.slice(0, 5).map((name, j) => ({ level: 2 + ((i + j) % 4) }));
    const verifiedSkillsScore = skillEntries.length
      ? skillEntries.reduce((sum, skill) => sum + skill.level * 20, 0) / skillEntries.length
      : 0;
    const assessmentPercents = [
      52 + ((i * 17) % 49),
      52 + ((i * 17 + 23) % 49),
    ];
    const assessmentsScore = assessmentPercents.reduce((sum, score) => sum + score, 0) / assessmentPercents.length;
    const academicsScore = Math.min(student.data.cgpa * 10, 100);
    const projectsScore = 50; // One verified project evidence item is present for each student.
    const interviewsScore = Object.values(rubric).reduce((sum, score) => sum + score, 0) / Object.values(rubric).length * 10;
    const components = { verifiedSkills: verifiedSkillsScore, assessments: assessmentsScore, academics: academicsScore, projects: projectsScore, interviews: interviewsScore };
    const contributions = Object.fromEntries(Object.entries(components).map(([key, score]) => [key, score * readinessWeights[key as keyof typeof readinessWeights]]));
    const overallScore = Math.round(Object.values(contributions).reduce((sum, contribution) => sum + contribution, 0) * 10) / 10;
    const status = overallScore >= 80 ? ReadinessStatus.READY : overallScore >= 60 ? ReadinessStatus.DEVELOPING : ReadinessStatus.NEEDS_PREPARATION;
    await models.readiness.findOneAndUpdate(
      { studentId: student.userId, demoDatasetId: DATASET },
      { $set: {
        studentId: student.userId,
        overallScore,
        status,
        verifiedSkillsScore,
        assessmentsScore,
        academicsScore,
        projectsScore,
        interviewsScore,
        factorWeights: readinessWeights,
        explanation: {
          factors: Object.entries(components).map(([key, score]) => ({ key, score, weight: readinessWeights[key as keyof typeof readinessWeights], contribution: contributions[key], coverage: true })),
          strengths: overallScore >= 75 ? ['Consistent practice across verified skills and assessments'] : ['Strong academic foundation'],
          areasToImprove: overallScore < 80 ? ['Continue interview practice and close remaining skill gaps'] : [],
        },
        coverageCount: 5,
        calculatedAt: new Date(now - (i % 10) * DAY).toISOString(),
        version: 1,
        isDemoData: true,
        demoDatasetId: DATASET,
        createdAt: new Date(now - (i % 10) * DAY),
        updatedAt: new Date(now - (i % 10) * DAY),
      } },
      write,
    );
  }

  for (let i = 0; i < facultyRecords.length; i += 1) {
    const facultyMember = facultyRecords[i];
    const student = studentRecords[i * 2];
    const startsAt = businessSlot(now + (2 + (i % 16)) * DAY);
    const booked = i % 2 === 0;
    const scheduled = booked ? await models.mockInterviews.findOneAndUpdate(
      { studentId: student.userId, interviewerId: facultyMember.userId, title: 'Faculty mock interview — scheduled', demoDatasetId: DATASET },
      { $set: {
        studentId: student.userId,
        interviewerId: facultyMember.userId,
        type: 'Technical',
        title: 'Faculty mock interview — scheduled',
        scheduledAt: startsAt.toISOString(),
        durationMinutes: 45,
        status: 'SCHEDULED',
        roomId: `demo-room-${student.data.registrationNumber.toLowerCase()}`,
        instructions: 'Bring one project example and be ready to explain your reasoning.',
        questions: [{ text: 'Walk through a technical decision you made in a project.', category: 'Projects', asked: false }],
        isDemoData: true,
        demoDatasetId: DATASET,
        createdAt: new Date(now - DAY),
        updatedAt: new Date(now - DAY),
      } },
      write,
    ) : null;
    const slot = await models.interviewSlots.findOneAndUpdate(
      { interviewerId: facultyMember.userId, startsAt, demoDatasetId: DATASET },
      { $set: {
        interviewerId: facultyMember.userId,
        type: 'Technical',
        startsAt,
        durationMinutes: 45,
        meetingUrl: `https://example.invalid/demo/${String(i + 1).padStart(3, '0')}`,
        notes: 'Fictional practice slot for the isolated demonstration dataset.',
        status: booked ? InterviewSlotStatus.BOOKED : InterviewSlotStatus.OPEN,
        ...(booked ? { bookedBy: student.userId, interviewId: scheduled._id } : { bookedBy: undefined, interviewId: undefined }),
        isDemoData: true,
        demoDatasetId: DATASET,
        createdAt: new Date(now - DAY),
        updatedAt: new Date(now - DAY),
      } },
      write,
    );
    if (scheduled) await models.mockInterviews.updateOne({ _id: scheduled._id }, { $set: { slotId: slot._id } }).exec();

    // Each faculty member also has an open slot for real booking flows to exercise.
    const openStartsAt = businessSlot(now + (18 + (i % 12)) * DAY);
    await models.interviewSlots.findOneAndUpdate(
      { interviewerId: facultyMember.userId, startsAt: openStartsAt, demoDatasetId: DATASET },
      { $set: {
        interviewerId: facultyMember.userId,
        type: i % 3 === 0 ? 'DSA' : 'Project Discussion',
        startsAt: openStartsAt,
        durationMinutes: 30,
        meetingUrl: `https://example.invalid/demo/open/${String(i + 1).padStart(3, '0')}`,
        notes: 'Open fictional practice slot. Booking creates a live in-app room.',
        status: InterviewSlotStatus.OPEN,
        isDemoData: true,
        demoDatasetId: DATASET,
        createdAt: new Date(now - DAY),
        updatedAt: new Date(now - DAY),
      } },
      write,
    );
  }

  // ---- Drives and recruiter access grants ----
  const drives: { doc: any; def: (typeof driveDefinitions)[number]; opens: number; deadline: number; driveDate: number }[] = [];
  for (let i = 0; i < driveDefinitions.length; i += 1) {
    const def = driveDefinitions[i];
    const timing = {
      ACTIVE: { opens: -(28 + i * 2), deadline: 9 + i * 4, driveDate: 22 + i * 4 },
      UPCOMING: { opens: 4 + i, deadline: 32 + i * 2, driveDate: 45 + i * 2 },
      COMPLETED: { opens: -(88 - i * 2), deadline: -(48 - i * 2), driveDate: -(38 - i * 2) },
      EXPIRED: { opens: -62, deadline: -6, driveDate: 10 },
    }[def.lifecycle];
    const opens = now + timing.opens * DAY;
    const deadline = new Date(now + timing.deadline * DAY).setUTCHours(18, 29, 0, 0); // 23:59 IST
    const driveDate = now + timing.driveDate * DAY;
    const initials = def.company.split(' ').map((p) => p[0]).join('').slice(0, 2);
    const doc = await models.drives.findOneAndUpdate(
      { demoDatasetId: DATASET, companyName: def.company },
      { $set: {
        isDemoData: true, demoDatasetId: DATASET, companyName: def.company, companyIndustry: def.industry,
        companyDescription: `${def.about} Fictional employer created for demonstration purposes only.`,
        companyLogo: `https://placehold.co/96x96/fff0e8/e9570c?text=${initials}`,
        roleTitle: def.role,
        description: `${def.company} is hiring ${def.role}s for its ${def.location} team. You will work with a mentor on production-style projects, take part in code and design reviews, and own features end to end. (Demonstration job description.)`,
        location: def.location, workMode: def.workMode, package: def.packageLabel, employmentType: def.employmentType,
        applicationStart: new Date(opens).toISOString(), applicationDeadline: new Date(deadline).toISOString(), driveDate: new Date(driveDate).toISOString(),
        status: def.lifecycle === 'COMPLETED' || def.lifecycle === 'EXPIRED' ? DriveStatus.CLOSED : DriveStatus.PUBLISHED,
        demoLifecycleStatus: def.lifecycle,
        requirements: def.openEligibility ? { skills: [] } : {
          minimumCGPA: def.minCgpa, maximumBacklogs: 0, graduationYear: def.graduationYear, allowedDepartments: def.branches,
          skills: def.skills.map((skillName, j) => ({ skillId: String(skillByName.get(skillName)._id), skillName, minimumLevel: j === 0 ? 3 : 2, isOptional: j === 2 })),
        },
        createdBy: officer._id, createdAt: new Date(opens - 7 * DAY), updatedAt: new Date(Math.min(now, opens)),
      } },
      write,
    );
    drives.push({ doc, def, opens, deadline, driveDate });
    // One grant expires within 48 hours so the "Expiring access" KPI has data.
    // It is on an upcoming drive (no applications), so expiry never removes applicant data.
    const expiresAt = i === 4 ? now + 36 * HOUR : now + 120 * DAY;
    await models.grants.findOneAndUpdate(
      { recruiterId: recruiter._id, driveId: doc._id },
      { $set: {
        recruiterId: recruiter._id, driveId: doc._id, grantedBy: officer._id, grantedAt: new Date(opens - 5 * DAY), expiresAt: new Date(expiresAt), status: GrantStatus.ACTIVE,
        releasedFields: ['studentName', 'studentEmail', 'registrationNumber', 'department', 'graduationYear', 'cgpa', 'skills', 'projects', 'internshipExperience', 'resumeUrl', 'applicationStatus', 'skillMatchCoverage'],
        canManageApplications: true, isDemoData: true, demoDatasetId: DATASET, createdAt: new Date(opens - 5 * DAY), updatedAt: new Date(now),
      } },
      write,
    );
  }

  // ---- Student preparation plans for an active, broadly eligible drive ----
  const prepDrive = drives.find((drive) => drive.def.company === 'Copperleaf Analytics') ?? drives.find((drive) => drive.def.lifecycle === 'ACTIVE')!;
  for (let i = 0; i < studentRecords.length; i += 1) {
    const student = studentRecords[i];
    const skillsForPlan = student.data.skills.slice(0, 3);
    const items = skillsForPlan.map((skillName, j) => {
      const currentLevel = 1 + ((i + j) % 4);
      const requiredLevel = Math.min(5, currentLevel + 1);
      const completed = (i + j) % 5 === 0;
      return {
        itemId: `${DATASET}-student-${String(i + 1).padStart(3, '0')}-task-${j + 1}`,
        skillId: skillName.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
        skillName,
        currentLevel,
        requiredLevel,
        gapAmount: requiredLevel - currentLevel,
        priority: j === 0 ? 'HIGH' : j === 1 ? 'MEDIUM' : 'LOW',
        isOptional: j === 2,
        explanation: `Build one practical ${skillName} example relevant to the ${prepDrive.def.role} role.`,
        status: completed ? 'COMPLETED' : j === 0 && i % 3 === 0 ? 'IN_PROGRESS' : 'TODO',
        recommendedActions: [`Complete a guided ${skillName} exercise`, `Add a short project note showing how you used ${skillName}`],
        ...(j === 0 ? { assessmentCheckpoint: { assessmentId: String(assessments[i % assessments.length]._id), title: assessments[i % assessments.length].title } } : {}),
        dueDate: new Date(now + (14 + j * 7) * DAY),
        ...(completed ? { completedAt: new Date(now - (2 + i % 20) * DAY) } : {}),
      };
    });
    const completionPercentage = Math.round((items.filter((item) => item.status === 'COMPLETED').length / items.length) * 100);
    await models.preparationPlans.findOneAndUpdate(
      { studentId: student.userId, driveId: String(prepDrive.doc._id), demoDatasetId: DATASET },
      { $set: {
        studentId: student.userId,
        driveId: String(prepDrive.doc._id),
        source: 'DRIVE_MATCH',
        status: 'ACTIVE',
        items,
        completionPercentage,
        targetDate: new Date(now + 35 * DAY),
        isDemoData: true,
        demoDatasetId: DATASET,
        createdAt: new Date(now - (5 + i % 45) * DAY),
        updatedAt: new Date(now - (i % 7) * DAY),
      } },
      write,
    );
  }

  // Remove demo rows produced by older versions of this generator (never touches untagged records).
  const keptUserIds = [recruiter._id, officer._id, admin._id, placementHead._id, ...studentRecords.map((s) => new mongoose.Types.ObjectId(s.userId)), ...facultyRecords.map((f) => new mongoose.Types.ObjectId(f.userId))];
  const staleUsers = await models.users.find({ demoDatasetId: DATASET, isDemoData: true, _id: { $nin: keptUserIds } }).select('_id').lean();
  if (staleUsers.length) {
    const staleIds = staleUsers.map((u: any) => String(u._id));
    await models.profiles.deleteMany({ demoDatasetId: DATASET, userId: { $in: staleIds } });
    await models.applications.deleteMany({ demoDatasetId: DATASET, studentId: { $in: staleIds } });
    await models.interviews.deleteMany({ demoDatasetId: DATASET, studentId: { $in: staleIds } });
    await models.assignments.deleteMany({ demoDatasetId: DATASET, $or: [{ studentId: { $in: staleIds } }, { facultyUserId: { $in: staleIds } }] });
    await models.evidence.deleteMany({ demoDatasetId: DATASET, $or: [{ studentId: { $in: staleIds } }, { reviewerId: { $in: staleIds } }] });
    await models.skillProfiles.deleteMany({ demoDatasetId: DATASET, studentId: { $in: staleIds } });
    await models.readiness.deleteMany({ demoDatasetId: DATASET, studentId: { $in: staleIds } });
    await models.attempts.deleteMany({ demoDatasetId: DATASET, studentId: { $in: staleIds } });
    await models.mockInterviews.deleteMany({ demoDatasetId: DATASET, $or: [{ studentId: { $in: staleIds } }, { interviewerId: { $in: staleIds } }] });
    await models.interviewSlots.deleteMany({ demoDatasetId: DATASET, interviewerId: { $in: staleIds } });
    await models.preparationPlans.deleteMany({ demoDatasetId: DATASET, studentId: { $in: staleIds } });
    await models.users.deleteMany({ demoDatasetId: DATASET, isDemoData: true, _id: { $in: staleUsers.map((u: any) => u._id) } });
  }
  const keptDriveIds = drives.map((d) => d.doc._id);
  await models.grants.deleteMany({ demoDatasetId: DATASET, driveId: { $nin: keptDriveIds } });
  await models.drives.deleteMany({ demoDatasetId: DATASET, isDemoData: true, _id: { $nin: keptDriveIds } });

  // ---- Applications: eligible students only, unique per (student, drive) ----
  type AppPlan = { drive: (typeof drives)[number]; student: (typeof studentRecords)[number]; status: string; appliedAt: number; decidedAt?: number; stageIndex: number };
  const plans: AppPlan[] = [];
  for (const drive of drives) {
    if (drive.def.target === 0) continue;
    const { def } = drive;
    const eligible = studentRecords.filter(({ data }) => data.cgpa >= def.minCgpa && def.branches.includes(data.branch) && (!def.graduationYear || data.graduationYear === def.graduationYear));
    const applicants = shuffle([...eligible]).slice(0, Math.min(def.target, eligible.length));
    const counts = allocate(applicants.length, stageMix[def.lifecycle as 'ACTIVE' | 'COMPLETED' | 'EXPIRED']);
    // Weaker skill/CGPA profiles are more likely to be rejected; stronger ones progress further.
    const score = (s: (typeof studentRecords)[number]) => s.data.cgpa + s.data.skills.filter((k) => def.skills.includes(k)).length * 0.6 + rand() * 1.5;
    const ranked = applicants.map((student) => ({ student, score: score(student) })).sort((a, b) => a.score - b.score);
    const rejected = ranked.splice(0, counts.REJECTED ?? 0).map(({ student }) => student);
    const progressing = ranked.reverse().map(({ student }) => student); // strongest first
    const assignments: { student: (typeof studentRecords)[number]; status: string }[] = rejected.map((student) => ({ student, status: S.REJECTED }));
    for (const stage of [...progression].reverse()) {
      for (let n = 0; n < (counts[stage] ?? 0); n += 1) assignments.push({ student: progressing.shift()!, status: stage });
    }
    const windowEnd = Math.min(drive.deadline, now - 2 * HOUR);
    const decisionEnd = def.lifecycle === 'COMPLETED' ? Math.min(drive.driveDate + 6 * DAY, now - HOUR) : now - HOUR;
    for (const { student, status } of assignments) {
      // Earlier days of the application window get more traffic, with a final-week bump.
      const t = rand() < 0.25 ? between(0.75, 1) : Math.pow(rand(), 1.4) * 0.8;
      const appliedAt = drive.opens + t * (windowEnd - drive.opens);
      const stageIndex = status === S.REJECTED ? intBetween(1, 3) : progression.indexOf(status as Stage);
      const decidedAt = stageIndex > 0 ? appliedAt + Math.min(0.95, (stageIndex / 6) * between(0.6, 1)) * (decisionEnd - appliedAt) : undefined;
      plans.push({ drive, student, status, appliedAt, decidedAt, stageIndex });
    }
  }

  const keptApplicationIds: any[] = [];
  const appByPlan = new Map<AppPlan, any>();
  for (const plan of plans) {
    const { drive, student, status } = plan;
    const matched = drive.def.skills.map((skillName, j) => {
      const has = student.data.skills.includes(skillName);
      return { skillId: skillName.toLowerCase().replace(/[^a-z0-9]+/g, '-'), skillName, status: has ? 'SATISFIED' : j === 2 ? 'OPTIONAL_MISSING' : rand() < 0.5 ? 'GAP' : 'MISSING' };
    });
    const required = matched.filter((_, j) => j !== 2);
    const coverage = Math.round((required.filter((m) => m.status === 'SATISFIED').length / required.length) * 1000) / 10;
    const notes = rand() < 0.65 || status !== S.APPLIED ? pick(screeningNotes[status]) : undefined;
    const lastUpdated = plan.decidedAt ?? plan.appliedAt;
    const app = await models.applications.findOneAndUpdate(
      { studentId: student.userId, driveId: String(drive.doc._id) },
      setFields({
        studentId: student.userId, driveId: String(drive.doc._id), status, appliedAt: new Date(plan.appliedAt),
        eligibilitySnapshot: { eligible: true, reasons: ['Synthetic profile meets the demonstration drive requirements'], checkedAt: new Date(plan.appliedAt) },
        matchSnapshot: { skills: matched, requiredSkillCoverage: coverage },
        readinessSnapshot: null,
        recruiterNotes: notes,
        reviewedBy: plan.decidedAt ? recruiterId : undefined,
        reviewedAt: plan.decidedAt ? new Date(plan.decidedAt) : undefined,
        rejectionReason: status === S.REJECTED ? notes : undefined,
        isDemoData: true, demoDatasetId: DATASET, createdAt: new Date(plan.appliedAt), updatedAt: new Date(lastUpdated),
      }),
      write,
    );
    keptApplicationIds.push(app._id);
    appByPlan.set(plan, app);
  }
  await models.applications.deleteMany({ demoDatasetId: DATASET, _id: { $nin: keptApplicationIds } });

  // ---- Interviews derived from each application's stage ----
  const keptInterviewIds: any[] = [];
  let interviewCount = 0;
  const upcoming: { plan: AppPlan; startsAt: Date; round: string }[] = [];
  for (const plan of plans) {
    const app = appByPlan.get(plan);
    let completedRounds = 0;
    let upcomingRound: string | undefined;
    let finalRecommendation: 'ADVANCE' | 'DO_NOT_ADVANCE' = 'ADVANCE';
    if (plan.status === S.INTERVIEW_SCHEDULED) { completedRounds = intBetween(0, 2); upcomingRound = rounds[completedRounds]; }
    else if (plan.status === S.OFFER_RELEASED || plan.status === S.SELECTED) completedRounds = 4;
    else if (plan.status === S.REJECTED && plan.stageIndex >= 3 && rand() < 0.85) { completedRounds = intBetween(1, 3); finalRecommendation = 'DO_NOT_ADVANCE'; }
    else if (plan.status === S.REJECTED && plan.stageIndex === 2 && rand() < 0.4) { completedRounds = 1; finalRecommendation = 'DO_NOT_ADVANCE'; }
    if (!completedRounds && !upcomingRound) continue;

    const startWindow = plan.appliedAt + 3 * DAY;
    const endWindow = Math.max(startWindow + DAY, Math.min(plan.decidedAt ?? now, now) - 12 * HOUR);
    const step = (endWindow - startWindow) / Math.max(1, completedRounds);
    for (let r = 0; r < completedRounds + (upcomingRound ? 1 : 0); r += 1) {
      const round = rounds[r];
      const isUpcoming = r === completedRounds && Boolean(upcomingRound);
      const startsAt = isUpcoming ? businessSlot(now + intBetween(1, 12) * DAY) : businessSlot(Math.min(startWindow + step * r, now - (completedRounds - r + 1) * 2 * DAY));
      const isLast = r === completedRounds - 1;
      const recommendation = isLast && finalRecommendation === 'DO_NOT_ADVANCE' ? 'DO_NOT_ADVANCE' : rand() < 0.1 ? 'HOLD' : 'ADVANCE';
      const scoreRange = recommendation === 'ADVANCE' ? [4, 5] : recommendation === 'HOLD' ? [3, 4] : [1, 3];
      const score = () => intBetween(scoreRange[0], scoreRange[1]);
      const interview = await models.interviews.findOneAndUpdate(
        { demoDatasetId: DATASET, applicationId: app._id, round },
        setFields({
          driveId: plan.drive.doc._id, applicationId: app._id, studentId: plan.student.userId, recruiterId, interviewerId: recruiterId,
          startsAt, round, instructions: roundInstructions[round],
          meetingUrl: `https://meet.example.com/demo/${String(app._id).slice(-8)}-${r + 1}`,
          status: isUpcoming ? 'SCHEDULED' : 'COMPLETED',
          feedback: isUpcoming ? undefined : {
            technicalKnowledge: score(), problemSolving: score(), communication: score(), projectUnderstanding: score(),
            comments: pick(feedbackComments[recommendation]), recommendation, submittedAt: new Date(startsAt.getTime() + 2 * HOUR),
          },
          isDemoData: true, demoDatasetId: DATASET,
          createdAt: new Date(isUpcoming ? now - intBetween(1, 4) * DAY : startsAt.getTime() - 3 * DAY), updatedAt: new Date(isUpcoming ? now - DAY : startsAt.getTime() + 2 * HOUR),
        }),
        write,
      );
      keptInterviewIds.push(interview._id);
      interviewCount += 1;
      if (isUpcoming) upcoming.push({ plan, startsAt, round });
    }
  }
  await models.interviews.deleteMany({ demoDatasetId: DATASET, _id: { $nin: keptInterviewIds } });

  // ---- Notifications built from the seeded events above ----
  const latest = (status: string, n: number, by: 'appliedAt' | 'decidedAt' = 'decidedAt') => plans
    .filter((p) => p.status === status && p[by] !== undefined && p[by]! <= now)
    .sort((a, b) => b[by]! - a[by]!)
    .slice(0, n);
  const label = (p: AppPlan) => `${p.drive.def.company} · ${p.drive.def.role}`;
  const notificationRows: { key: string; type: string; title: string; message: string; url: string; driveId: string; at: number; entityType?: string; entityId?: string }[] = [];
  studentRecords.forEach((student, i) => {
    const assessment = assessments[i % assessments.length];
    notificationRows.push({
      key: `student-assessment:${i}`,
      type: NotificationType.ASSESSMENT_EVALUATED,
      title: 'Assessment result ready',
      message: `Your ${assessment.title} result is available in your assessment history.`,
      url: '/student/assessments',
      driveId: String(assessment._id),
      entityType: 'Assessment',
      entityId: String(assessment._id),
      at: now - (i % 60) * DAY,
    });
  });
  facultyRecords.forEach((member, i) => {
    notificationRows.push({
      key: `faculty-mentor:${i}`,
      type: NotificationType.MENTOR_ASSIGNED,
      title: 'Student cohort assigned',
      message: `You are the faculty mentor for ${studentRecords[i * 2].data.fullName} and ${studentRecords[i * 2 + 1].data.fullName}.`,
      url: '/faculty/students',
      driveId: member.userId,
      entityType: 'User',
      entityId: member.userId,
      at: now - (i % 35) * DAY,
    });
  });
  const newestApps = plans.filter((p) => p.drive.def.lifecycle === 'ACTIVE').sort((a, b) => b.appliedAt - a.appliedAt).slice(0, 4);
  newestApps.forEach((p, i) => notificationRows.push({ key: `application:${i}`, type: NotificationType.APPLICATION_SUBMITTED, title: 'New student application', message: `${p.student.data.fullName} (${p.student.data.branch}) applied to ${label(p)}.`, url: `/recruiter/drives/${p.drive.doc._id}/candidates`, driveId: String(p.drive.doc._id), at: p.appliedAt }));
  latest(S.SHORTLISTED, 3).forEach((p, i) => notificationRows.push({ key: `shortlisted:${i}`, type: NotificationType.APPLICATION_STATUS_CHANGED, title: 'Candidate shortlisted', message: `${p.student.data.fullName} was shortlisted for ${label(p)}.`, url: '/recruiter/shortlists', driveId: String(p.drive.doc._id), at: p.decidedAt! }));
  upcoming.sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime()).slice(0, 3).forEach((u, i) => notificationRows.push({ key: `interview:${i}`, type: NotificationType.INTERVIEW_SCHEDULED, title: 'Interview scheduled', message: `${u.round} with ${u.plan.student.data.fullName} for ${label(u.plan)} on ${u.startsAt.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}.`, url: '/recruiter/interviews', driveId: String(u.plan.drive.doc._id), at: now - (i + 1) * 5 * HOUR }));
  if (upcoming[3]) notificationRows.push({ key: 'rescheduled:0', type: NotificationType.INTERVIEW_SCHEDULED, title: 'Interview rescheduled', message: `${upcoming[3].round} with ${upcoming[3].plan.student.data.fullName} moved to ${upcoming[3].startsAt.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })} at the candidate's request.`, url: '/recruiter/interviews', driveId: String(upcoming[3].plan.drive.doc._id), at: now - 26 * HOUR });
  latest(S.OFFER_RELEASED, 2).forEach((p, i) => notificationRows.push({ key: `offer:${i}`, type: NotificationType.APPLICATION_STATUS_CHANGED, title: 'Offer released', message: `An offer was released to ${p.student.data.fullName} for ${label(p)}.`, url: '/recruiter/candidates', driveId: String(p.drive.doc._id), at: p.decidedAt! }));
  latest(S.SELECTED, 2).forEach((p, i) => notificationRows.push({ key: `selected:${i}`, type: NotificationType.APPLICATION_STATUS_CHANGED, title: 'Candidate selected', message: `${p.student.data.fullName} accepted the offer for ${label(p)}.`, url: '/recruiter/candidates', driveId: String(p.drive.doc._id), at: p.decidedAt! }));
  drives.filter((d) => d.def.lifecycle === 'ACTIVE').sort((a, b) => a.deadline - b.deadline).slice(0, 2).forEach((d, i) => notificationRows.push({ key: `expiring:${i}`, type: NotificationType.DRIVE_PUBLISHED, title: 'Drive closing soon', message: `Applications for ${d.def.company} · ${d.def.role} close on ${new Date(d.deadline).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}.`, url: '/recruiter/drives', driveId: String(d.doc._id), at: now - (i + 1) * 3 * HOUR }));
  notificationRows.push({ key: 'access-expiring:0', type: NotificationType.DRIVE_PUBLISHED, title: 'Drive access expiring', message: `Your access to ${drives[4].def.company} · ${drives[4].def.role} expires within 48 hours.`, url: '/recruiter/drives', driveId: String(drives[4].doc._id), at: now - 2 * HOUR });

  const notificationKeys: string[] = [];
  const ordered = notificationRows.sort((a, b) => b.at - a.at);
  for (let i = 0; i < ordered.length; i += 1) {
    const row = ordered[i];
    const idempotencyKey = `${DATASET}:notification:${row.key}`;
    notificationKeys.push(idempotencyKey);
    await models.notifications.findOneAndUpdate(
      { idempotencyKey },
      { $set: { recipientId: row.key.startsWith('student-assessment:') ? studentRecords[Number(row.key.split(':')[1])].userId : row.key.startsWith('faculty-mentor:') ? facultyRecords[Number(row.key.split(':')[1])].userId : recruiterId, type: row.type, title: row.title, message: row.message, actionUrl: row.url, entityType: row.entityType ?? 'PlacementDrive', entityId: row.entityId ?? row.driveId, readAt: i >= 5 ? new Date(row.at + HOUR) : null, idempotencyKey, isDemoData: true, demoDatasetId: DATASET, createdAt: new Date(row.at), updatedAt: new Date(row.at) } },
      write,
    );
  }
  await models.notifications.deleteMany({ demoDatasetId: DATASET, idempotencyKey: { $nin: notificationKeys } });

  const statusTotals = plans.reduce<Record<string, number>>((acc, p) => ({ ...acc, [p.status]: (acc[p.status] ?? 0) + 1 }), {});
  console.log(JSON.stringify({
    dataset: DATASET, database: mongoose.connection.name, recruiter: RECRUITER_EMAIL, password: '(value of DEMO_ACCOUNT_PASSWORD)',
    students: studentRecords.length, faculty: facultyRecords.length, adminAccounts: 2, uniqueApplicants: new Set(plans.map((p) => p.student.userId)).size, drives: drives.length,
    applications: plans.length, applicationsByStatus: statusTotals, interviews: interviewCount, upcomingInterviews: upcoming.length, notifications: ordered.length,
    coordinatorReviewQueue: coordinatorCases.length,
  }, null, 2));
}

async function reset() {
  assertSafeDemoSeedTarget();
  const models = await getModels();
  const q = { demoDatasetId: DATASET, isDemoData: true };
  const counts = await Promise.all([
    models.notifications.deleteMany(q),
    models.interviewFeedback.deleteMany(q),
    models.interviewSlots.deleteMany(q),
    models.mockInterviews.deleteMany(q),
    models.preparationPlans.deleteMany(q),
    models.attempts.deleteMany(q),
    models.readiness.deleteMany(q),
    models.skillProfiles.deleteMany(q),
    models.evidence.deleteMany(q),
    models.assignments.deleteMany(q),
    models.assessments.deleteMany(q),
    models.interviews.deleteMany(q),
    models.applications.deleteMany(q),
    models.grants.deleteMany(q),
    models.drives.deleteMany(q),
    models.profiles.deleteMany(q),
    models.users.deleteMany(q),
  ]);
  console.log(`Removed only ${DATASET} tagged records: notifications=${counts[0].deletedCount}, interview feedback=${counts[1].deletedCount}, slots=${counts[2].deletedCount}, mock interviews=${counts[3].deletedCount}, plans=${counts[4].deletedCount}, assessment attempts=${counts[5].deletedCount}, readiness snapshots=${counts[6].deletedCount}, skill profiles=${counts[7].deletedCount}, evidence=${counts[8].deletedCount}, assignments=${counts[9].deletedCount}, assessments=${counts[10].deletedCount}, recruiter interviews=${counts[11].deletedCount}, applications=${counts[12].deletedCount}, grants=${counts[13].deletedCount}, drives=${counts[14].deletedCount}, profiles=${counts[15].deletedCount}, users=${counts[16].deletedCount}.`);
}

const action = process.argv.includes('--reset') ? reset : seed;
action().catch((error) => { console.error('Recruiter demo seed failed:', error.message); process.exitCode = 1; }).finally(async () => { await mongoose.disconnect(); });
