'use client';

import * as React from 'react';
import { apiClient } from '@/lib/api-client';

const STORAGE_KEY = 'placecampus.faculty.workspace.v3';

export type EngagementStatus = 'ON_TRACK' | 'NEEDS_ATTENTION' | 'AT_RISK';
export type AttendanceEntry = { id: string; date: string; session: string; present: boolean };
export type Remark = {
  id: string;
  text: string;
  createdAt: string;
  kind: 'REMARK' | 'RECOMMENDATION';
};
export type WorkspaceStudent = {
  id: string;
  name: string;
  rollNo: string;
  department: string;
  year: string;
  email: string;
  cgpa: number;
  attendance: AttendanceEntry[];
  evidenceDone: number;
  evidenceTotal: number;
  technical: number;
  aptitude: number;
  communication: number;
  resume: number;
  projects: number;
  interviewScore: number;
  interviewCount: number;
  skillNames: string[];
  progress: number;
  status: EngagementStatus;
  lastActivity: string;
  remarks: Remark[];
  timeline: { id: string; text: string; date: string }[];
};
export type Resource = {
  id: string;
  title: string;
  category: string;
  description: string;
  url: string;
  studentIds: string[];
  createdAt: string;
};
export type WorkspaceTask = {
  id: string;
  title: string;
  description: string;
  studentIds: string[];
  dueDate?: string;
  completedStudentIds: string[];
  studentSubmissions?: Record<string, string>;
  createdAt: string;
};
export type Announcement = {
  id: string;
  title: string;
  body: string;
  priority: 'NORMAL' | 'IMPORTANT' | 'URGENT';
  status: 'DRAFT' | 'PUBLISHED' | 'SCHEDULED';
  scheduledAt?: string;
  publishedAt?: string;
  publicationVersion?: number;
  createdAt: string;
  studentIds: string[];
  readStudentIds: string[];
};
export type WorkspaceMessage = {
  id: string;
  studentId: string;
  sender: 'FACULTY' | 'STUDENT';
  body: string;
  createdAt: string;
  read: boolean;
};
export type FacultyWorkspaceData = {
  students: WorkspaceStudent[];
  resources: Resource[];
  tasks: WorkspaceTask[];
  announcements: Announcement[];
  messages: WorkspaceMessage[];
};
type WorkspaceContextValue = {
  data: FacultyWorkspaceData;
  ready: boolean;
  isDemo: boolean;
  update: (updater: (current: FacultyWorkspaceData) => FacultyWorkspaceData) => void;
  resetDemo: () => void;
};

const WorkspaceContext = React.createContext<WorkspaceContextValue | null>(null);
const departments = [
  'Computer Science',
  'Information Technology',
  'Electronics',
  'Mechanical Engineering',
];
const names = [
  'Aarav Sharma',
  'Priya Verma',
  'Rahul Singh',
  'Ananya Gupta',
  'Rohan Mehta',
  'Isha Patel',
  'Kabir Nair',
  'Meera Iyer',
  'Arjun Rao',
  'Sana Khan',
  'Dev Malhotra',
  'Nisha Reddy',
  'Vikram Joshi',
  'Kavya Menon',
  'Aditya Bose',
  'Zoya Ali',
];
const skills = [
  ['Python', 'SQL', 'React'],
  ['Java', 'AWS', 'Communication'],
  ['C++', 'Embedded C', 'MATLAB'],
  ['Python', 'Machine Learning', 'SQL'],
];
const uid = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
const day = (offset: number) => {
  const value = new Date();
  value.setDate(value.getDate() + offset);
  return value.toISOString().slice(0, 10);
};

export function createDemoWorkspace(): FacultyWorkspaceData {
  const students = names.map((name, index): WorkspaceStudent => {
    const attendancePercent = [96, 91, 68, 87, 73, 98, 82, 94, 77, 89, 65, 93, 85, 72, 97, 80][
      index
    ];
    const records = Array.from({ length: 10 }, (_, slot) => ({
      id: `att-${index}-${slot}`,
      date: day(-27 + slot * 3),
      session: slot % 2 ? 'Aptitude Workshop' : 'Placement Readiness Lab',
      present: slot < Math.round(attendancePercent / 10),
    }));
    const evidenceDone = [5, 4, 2, 5, 3, 6, 4, 5, 3, 4, 1, 5, 4, 2, 6, 3][index];
    const components = [
      [88, 80, 86, 92, 85],
      [91, 93, 88, 90, 84],
      [66, 61, 70, 68, 62],
      [89, 76, 84, 78, 90],
    ][index % 4];
    const readiness = Math.round(
      (components.reduce((sum, value) => sum + value, 0) + Math.round((evidenceDone / 6) * 100)) /
        6,
    );
    const status: EngagementStatus =
      attendancePercent < 70 || evidenceDone <= 2
        ? 'AT_RISK'
        : readiness < 72
          ? 'NEEDS_ATTENTION'
          : 'ON_TRACK';
    return {
      id: `demo-student-${index + 1}`,
      name,
      rollNo: `PC26${String(index + 1).padStart(4, '0')}`,
      department: departments[index % departments.length],
      year: `202${6 + (index % 2)}`,
      email: `${name.toLowerCase().replaceAll(' ', '.')}@student.placecampus.demo`,
      cgpa: [8.6, 9.1, 7.8, 8.9, 7.5, 8.4, 8.2, 9.0][index % 8],
      attendance: records,
      evidenceDone,
      evidenceTotal: 6,
      technical: components[0],
      aptitude: components[1],
      communication: components[2],
      resume: components[3],
      projects: components[4],
      interviewScore: [82, 91, 64, 88, 73, 94, 78, 89, 69, 84, 61, 92, 79, 70, 96, 76][index],
      interviewCount: (index % 3) + 1,
      skillNames: skills[index % skills.length],
      progress: Math.min(98, Math.max(22, readiness - 4 + (index % 5) * 2)),
      status,
      lastActivity: day(-((index % 8) + 1)),
      remarks:
        index === 2
          ? [
              {
                id: 'seed-remark-3',
                kind: 'RECOMMENDATION',
                text: 'Join the weekly coding practice and complete the resume review checklist.',
                createdAt: day(-4),
              },
            ]
          : [],
      timeline: [
        {
          id: `timeline-${index}-1`,
          text: 'Profile and academic record reviewed',
          date: day(-20 + (index % 4)),
        },
        {
          id: `timeline-${index}-2`,
          text:
            evidenceDone > 3
              ? 'Submitted placement evidence'
              : 'Placement evidence needs follow-up',
          date: day(-7 + (index % 3)),
        },
        {
          id: `timeline-${index}-3`,
          text: `Readiness check-in · ${readiness}%`,
          date: day(-2 + (index % 2)),
        },
      ],
    };
  });
  const now = new Date().toISOString();
  return {
    students,
    resources: [
      {
        id: 'resource-resume',
        title: 'Placement Resume Checklist',
        category: 'Resume',
        description:
          'A step-by-step checklist for preparing a clear, ATS-friendly placement resume.',
        url: 'https://www.ncs.gov.in/documents/Resume_Writing.pdf',
        studentIds: students.map((student) => student.id),
        createdAt: now,
      },
      {
        id: 'resource-sql',
        title: 'SQL Interview Practice',
        category: 'Technical',
        description:
          'Practice query patterns frequently used in entry-level data and software interviews.',
        url: 'https://sqlbolt.com/',
        studentIds: students.map((student) => student.id),
        createdAt: now,
      },
    ],
    tasks: [
      {
        id: 'task-resume',
        title: 'Submit your placement resume for review',
        description:
          'Upload a one-page resume with two projects and your latest contact information.',
        studentIds: students.slice(0, 8).map((student) => student.id),
        dueDate: day(9),
        completedStudentIds: students.slice(0, 3).map((student) => student.id),
        studentSubmissions: Object.fromEntries(
          students
            .slice(0, 3)
            .map((student, index) => [
              student.id,
              index === 0
                ? 'Resume updated with two project outcomes and refreshed contact details.'
                : 'Completed the resume checklist and revised the project section.',
            ]),
        ),
        createdAt: now,
      },
      {
        id: 'task-aptitude',
        title: 'Complete the quantitative aptitude practice set',
        description:
          'Complete the timed practice set and note the topics you would like to review.',
        studentIds: students.slice(4, 12).map((student) => student.id),
        dueDate: day(14),
        completedStudentIds: students.slice(4, 7).map((student) => student.id),
        studentSubmissions: Object.fromEntries(
          students
            .slice(4, 7)
            .map((student) => [
              student.id,
              'Completed the timed practice and listed the topics for follow-up review.',
            ]),
        ),
        createdAt: now,
      },
    ],
    announcements: [
      {
        id: 'announcement-drive',
        title: 'Placement Readiness Week begins Monday',
        body: 'The week includes a resume clinic, aptitude practice, and mock interview sessions. Check your assigned sessions and bring your updated resume.',
        priority: 'IMPORTANT',
        status: 'PUBLISHED',
        createdAt: now,
        studentIds: students.map((student) => student.id),
        readStudentIds: students.slice(0, 9).map((student) => student.id),
      },
      {
        id: 'announcement-draft',
        title: 'Mock interview registration',
        body: 'Registration details will be shared after the interviewer schedule is confirmed.',
        priority: 'NORMAL',
        status: 'DRAFT',
        createdAt: now,
        studentIds: students.map((student) => student.id),
        readStudentIds: [],
      },
    ],
    messages: [
      {
        id: 'message-1',
        studentId: students[0].id,
        sender: 'STUDENT',
        body: 'Could you review my project section before the resume clinic?',
        createdAt: new Date(Date.now() - 86_400_000).toISOString(),
        read: false,
      },
      {
        id: 'message-2',
        studentId: students[0].id,
        sender: 'FACULTY',
        body: 'Yes. Add your role and measurable outcome for each project, then send the updated draft.',
        createdAt: new Date(Date.now() - 70_000_000).toISOString(),
        read: true,
      },
      {
        id: 'message-3',
        studentId: students[2].id,
        sender: 'STUDENT',
        body: 'I have missed two sessions. Can I catch up with the aptitude workshop?',
        createdAt: new Date(Date.now() - 8_000_000).toISOString(),
        read: false,
      },
      {
        id: 'message-4',
        studentId: students[5].id,
        sender: 'STUDENT',
        body: 'I completed the SQL practice set. Which topic should I work on next?',
        createdAt: new Date(Date.now() - 3_000_000).toISOString(),
        read: false,
      },
    ],
  };
}

export function FacultyWorkspaceProvider({ children }: { children: React.ReactNode }) {
  const [data, setData] = React.useState<FacultyWorkspaceData>({
    students: [],
    resources: [],
    tasks: [],
    announcements: [],
    messages: [],
  });
  const [ready, setReady] = React.useState(false);
  const isDemo = process.env.NODE_ENV !== 'production';
  const announcementsRef = React.useRef(data.announcements);
  announcementsRef.current = data.announcements;

  React.useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
      const stored = isDemo ? localStorage.getItem(STORAGE_KEY) : null;
      if (stored) {
        const saved = JSON.parse(stored) as FacultyWorkspaceData;
        setData(saved);
      } else if (isDemo) {
        const seeded = createDemoWorkspace();
        setData(seeded);
        localStorage.setItem(STORAGE_KEY, JSON.stringify(seeded));
      }
      } catch {
        if (isDemo) setData(createDemoWorkspace());
      } finally {
        setReady(true);
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [isDemo]);

  const update = React.useCallback(
    (updater: (current: FacultyWorkspaceData) => FacultyWorkspaceData) => {
      if (!isDemo) return;
      setData((current) => {
        const next = updater(current);
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
        } catch {
          /* Private browsing may block local persistence. */
        }
        return next;
      });
    },
    [isDemo],
  );
  React.useEffect(() => {
    if (!isDemo || !ready) return;
    let stopped = false;
    const inFlight = new Set<string>();
    const publishDue = async () => {
      const now = Date.now();
      const due = announcementsRef.current.filter((item) =>
        item.status === 'SCHEDULED' && item.scheduledAt && new Date(item.scheduledAt).getTime() <= now,
      );
      for (const item of due) {
        const publicationVersion = (item.publicationVersion ?? 0) + 1;
        const key = `${item.id}:v${publicationVersion}`;
        if (inFlight.has(key)) continue;
        inFlight.add(key);
        const validIds = item.studentIds.filter((id) => /^[a-f0-9]{24}$/i.test(id));
        const studentIds = validIds.length === item.studentIds.length ? validIds : undefined;
        try {
          await apiClient.post('/faculty/announcements/publish', {
            announcementId: item.id,
            title: item.title,
            body: item.body,
            priority: item.priority,
            publicationVersion,
            ...(studentIds?.length ? { studentIds } : {}),
          });
          if (stopped) return;
          update((current) => ({
            ...current,
            announcements: current.announcements.map((candidate) => candidate.id === item.id && candidate.status === 'SCHEDULED'
              ? { ...candidate, status: 'PUBLISHED', publishedAt: item.scheduledAt, scheduledAt: undefined, publicationVersion }
              : candidate),
          }));
        } catch {
          // Keep it scheduled so the next poll retries while the API is unavailable.
        } finally {
          inFlight.delete(key);
        }
      }
    };
    void publishDue();
    const timer = window.setInterval(() => void publishDue(), 30_000);
    return () => { stopped = true; window.clearInterval(timer); };
  }, [isDemo, ready, update]);
  const resetDemo = React.useCallback(() => {
    if (!isDemo) return;
    const seeded = createDemoWorkspace();
    localStorage.setItem(STORAGE_KEY, JSON.stringify(seeded));
    setData(seeded);
  }, [isDemo]);

  return (
    <WorkspaceContext.Provider value={{ data, ready, isDemo, update, resetDemo }}>
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useFacultyWorkspace() {
  const value = React.useContext(WorkspaceContext);
  if (!value) throw new Error('useFacultyWorkspace must be used inside FacultyWorkspaceProvider');
  return value;
}

export { uid };
