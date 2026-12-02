'use client';

import * as React from 'react';
import { format, subMonths } from 'date-fns';
import {
  AlertTriangle,
  CalendarCheck,
  Check,
  Download,
  ListChecks,
  Search,
  Users,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  useFacultyWorkspace,
  uid,
  type WorkspaceStudent,
} from '@/features/faculty/workspace/workspace-store';
import {
  DownloadCsv,
  EmptyPanel,
  Field,
  SelectInput,
  StatusPill,
  WorkspaceHeading,
  WorkspaceKpi,
  workspaceCard,
} from '@/features/faculty/workspace/workspace-ui';

export default function AttendancePage() {
  const { data, ready, isDemo, update } = useFacultyWorkspace();
  const [date, setDate] = React.useState(new Date().toISOString().slice(0, 10));
  const [session, setSession] = React.useState('Placement Readiness Lab');
  const [search, setSearch] = React.useState('');
  const [attendanceFilter, setAttendanceFilter] = React.useState('ALL');
  const [historyStudent, setHistoryStudent] = React.useState<WorkspaceStudent | null>(null);
  const students = data.students;
  const attPct = (student: WorkspaceStudent) =>
    student.attendance.length
      ? Math.round(
          (student.attendance.filter((entry) => entry.present).length / student.attendance.length) *
            100,
        )
      : 0;
  const overall = students.length
    ? Math.round(students.reduce((sum, student) => sum + attPct(student), 0) / students.length)
    : 0;
  const scheduled = students.reduce((sum, student) => sum + student.attendance.length, 0);
  const sessionCount = new Set(students.flatMap((student) => student.attendance.map((entry) => `${entry.date}:${entry.session}`))).size;
  const present = students.reduce(
    (sum, student) => sum + student.attendance.filter((entry) => entry.present).length,
    0,
  );
  const absent = scheduled - present;
  const low = students.filter((student) => attPct(student) < 75).length;
  const query = search.toLowerCase().trim();
  const visible = students.filter(
    (student) =>
      (!query ||
        `${student.name} ${student.rollNo} ${student.department}`.toLowerCase().includes(query)) &&
      (attendanceFilter === 'ALL' ||
        (attendanceFilter === 'LOW' ? attPct(student) < 75 : attPct(student) >= 75)),
  );
  const existing = (student: WorkspaceStudent) =>
    student.attendance.find((entry) => entry.date === date && entry.session === session);
  const mark = (ids: string[], value: boolean) => {
    update((current) => ({
      ...current,
      students: current.students.map((student) =>
        !ids.includes(student.id)
          ? student
          : {
              ...student,
              attendance: student.attendance.some(
                (entry) => entry.date === date && entry.session === session,
              )
                ? student.attendance.map((entry) =>
                    entry.date === date && entry.session === session
                      ? { ...entry, present: value }
                      : entry,
                  )
                : [...student.attendance, { id: uid(), date, session, present: value }],
              lastActivity: date,
            },
      ),
    }));
    toast.success(`${ids.length} attendance record${ids.length === 1 ? '' : 's'} saved`);
  };
  const exportRows = visible.flatMap((student) =>
    student.attendance.map((entry) => ({
      student: student.name,
      rollNumber: student.rollNo,
      department: student.department,
      date: entry.date,
      session: entry.session,
      status: entry.present ? 'Present' : 'Absent',
    })),
  );
  const months = Array.from({ length: 6 }, (_, index) => {
    const month = subMonths(new Date(), 5 - index);
    const key = format(month, 'yyyy-MM');
    const records = students
      .flatMap((student) => student.attendance)
      .filter((entry) => entry.date.startsWith(key));
    return {
      label: format(month, 'MMM'),
      rate: records.length
        ? Math.round((records.filter((entry) => entry.present).length / records.length) * 100)
        : 0,
    };
  });

  if (!ready)
    return (
      <div className="mx-auto max-w-[1400px] space-y-6">
        <WorkspaceHeading title="Attendance & Engagement" description="Record cohort sessions and follow attendance patterns to identify students who may need a check-in." />
        <div className="animate-pulse rounded-2xl bg-white p-10 text-sm text-slate-500">Loading attendance records…</div>
      </div>
    );
  return (
    <div className="mx-auto max-w-[1400px] space-y-6">
      <WorkspaceHeading
        title="Attendance & Engagement"
        description="Record cohort sessions and follow attendance patterns to identify students who may need a check-in."
        action={<DownloadCsv filename="faculty-attendance.csv" rows={exportRows} />}
        demo={isDemo}
      />
      {!isDemo && !students.length ? (
        <div className={workspaceCard}>
          <EmptyPanel
            title="No students to track"
            detail="Attendance tools are available when students are assigned to your account."
          />
        </div>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
            <WorkspaceKpi
              label="Overall attendance"
              value={`${overall}%`}
              detail="Across saved session records"
              icon={CalendarCheck}
              tone="green"
            />
            <WorkspaceKpi
              label="Total sessions"
              value={sessionCount}
              detail={`${scheduled} student-session records`}
              icon={ListChecks}
              tone="blue"
            />
            <WorkspaceKpi
              label="Present"
              value={present}
              detail="Marked present"
              icon={Check}
              tone="green"
            />
            <WorkspaceKpi
              label="Absent"
              value={absent}
              detail="Marked absent"
              icon={X}
              tone="red"
            />
            <WorkspaceKpi
              label="Low attendance"
              value={low}
              detail="Below 75% attendance"
              icon={AlertTriangle}
              tone="orange"
            />
          </div>
          <div className="grid gap-5 xl:grid-cols-[1.2fr_0.8fr]">
            <section className={`${workspaceCard} p-5`}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="font-bold text-[#0B1F44]">Monthly attendance trend</h2>
                  <p className="mt-1 text-xs text-slate-500">
                    Calculated from saved student session entries
                  </p>
                </div>
                <CalendarCheck className="h-5 w-5 text-orange-500" />
              </div>
              <div className="mt-6 flex h-48 items-end justify-around gap-3 border-b border-l border-slate-200 px-3">
                {months.map((month) => (
                  <div
                    key={month.label}
                    className="flex h-full flex-1 flex-col items-center justify-end gap-2"
                  >
                    <span className="text-xs font-bold text-slate-600">{month.rate}%</span>
                    <div
                      title={`${month.label}: ${month.rate}%`}
                      className="w-full max-w-12 rounded-t-md bg-gradient-to-t from-orange-500 to-orange-300"
                      style={{ height: `${Math.max(4, month.rate)}%` }}
                    />
                    <span className="pb-2 text-xs text-slate-500">{month.label}</span>
                  </div>
                ))}
              </div>
            </section>
            <section className={`${workspaceCard} p-5`}>
              <h2 className="font-bold text-[#0B1F44]">Record a session</h2>
              <p className="mt-1 text-xs text-slate-500">
                Pick a date and session, then mark individual students or use bulk actions.
              </p>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <Field label="Attendance date">
                  <input
                    type="date"
                    value={date}
                    onChange={(event) => setDate(event.target.value)}
                    className="h-10 w-full rounded-xl border border-[#D9E0E9] px-3 text-sm"
                  />
                </Field>
                <Field label="Session">
                  <SelectInput value={session} onChange={(event) => setSession(event.target.value)}>
                    <option>Placement Readiness Lab</option>
                    <option>Aptitude Workshop</option>
                    <option>Resume Clinic</option>
                    <option>Mock Interview Practice</option>
                    <option>Technical Interview Prep</option>
                  </SelectInput>
                </Field>
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                <button
                  onClick={() =>
                    mark(
                      students.map((student) => student.id),
                      true,
                    )
                  }
                  className="h-9 rounded-lg bg-emerald-600 px-3 text-sm font-bold text-white hover:bg-emerald-700"
                >
                  Mark all present
                </button>
                <button
                  onClick={() =>
                    mark(
                      students.map((student) => student.id),
                      false,
                    )
                  }
                  className="h-9 rounded-lg border border-rose-200 px-3 text-sm font-bold text-rose-700 hover:bg-rose-50"
                >
                  Mark all absent
                </button>
              </div>
            </section>
          </div>
          <section className={`${workspaceCard} overflow-hidden`}>
            <div className="flex flex-wrap items-end gap-3 border-b p-4 sm:p-5">
              <label className="relative min-w-[220px] flex-1">
                <Search className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
                <input
                  aria-label="Search student attendance"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search student or roll number"
                  className="h-10 w-full rounded-xl border border-[#D9E0E9] pl-9 pr-3 text-sm outline-none focus:border-orange-400"
                />
              </label>
              <div className="w-full sm:w-52">
                <Field label="Attendance filter">
                  <SelectInput
                    value={attendanceFilter}
                    onChange={(event) => setAttendanceFilter(event.target.value)}
                  >
                    <option value="ALL">All students</option>
                    <option value="LOW">Below 75%</option>
                    <option value="GOOD">75% and above</option>
                  </SelectInput>
                </Field>
              </div>
              <p className="text-xs text-slate-500">
                {format(new Date(`${date}T00:00:00`), 'd MMM yyyy')} · {session}
              </p>
            </div>
            {visible.length ? (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[820px] text-left text-sm">
                  <thead className="bg-slate-50 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-5 py-3">Student</th>
                      <th className="px-4 py-3">Department</th>
                      <th className="px-4 py-3">Attendance</th>
                      <th className="px-4 py-3">Warning</th>
                      <th className="px-4 py-3">History</th>
                      <th className="px-5 py-3 text-right">Session status · edit</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {visible.map((student) => {
                      const record = existing(student);
                      return (
                        <tr key={student.id} className="hover:bg-slate-50/60">
                          <td className="px-5 py-3">
                            <p className="font-bold text-[#0B1F44]">{student.name}</p>
                            <p className="text-xs text-slate-500">{student.rollNo}</p>
                          </td>
                          <td className="px-4 py-3 text-slate-600">{student.department}</td>
                          <td className="px-4 py-3 font-bold text-[#0B1F44]">{attPct(student)}%</td>
                          <td className="px-4 py-3">
                            {attPct(student) < 75 ? (
                              <StatusPill tone="red">Low attendance</StatusPill>
                            ) : (
                              <StatusPill tone="green">Good</StatusPill>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            <button
                              onClick={() => setHistoryStudent(student)}
                              className="text-xs font-semibold text-orange-700 hover:underline"
                            >
                              {student.attendance.length} records
                            </button>
                          </td>
                          <td className="px-5 py-3 text-right">
                            {record ? (
                              <div className="inline-flex items-center gap-2">
                                <StatusPill tone={record.present ? 'green' : 'red'}>
                                  {record.present ? 'Present' : 'Absent'}
                                </StatusPill>
                                <button
                                  aria-label={`Edit attendance for ${student.name}`}
                                  onClick={() => mark([student.id], !record.present)}
                                  className="rounded-lg border p-2 text-slate-600 hover:border-orange-300 hover:text-orange-700"
                                >
                                  <CalendarCheck className="h-4 w-4" />
                                </button>
                              </div>
                            ) : (
                              <div className="inline-flex gap-2">
                                <button
                                  onClick={() => mark([student.id], true)}
                                  className="rounded-lg border border-emerald-200 px-2.5 py-1.5 text-xs font-bold text-emerald-700 hover:bg-emerald-50"
                                >
                                  Present
                                </button>
                                <button
                                  onClick={() => mark([student.id], false)}
                                  className="rounded-lg border border-rose-200 px-2.5 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-50"
                                >
                                  Absent
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <EmptyPanel
                title="No matching students"
                detail="Change your search or attendance filter."
              />
            )}
          </section>
          <section className={`${workspaceCard} p-5`}>
            <h2 className="font-bold text-[#0B1F44]">Attendance history</h2>
            <p className="mt-1 text-xs text-slate-500">
              Monthly totals are calculated from saved attendance entries. Select a student&apos;s
              record count above for session history.
            </p>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[600px] text-left text-sm">
                <thead className="text-[10px] font-bold uppercase text-slate-500">
                  <tr>
                    <th className="py-2">Month</th>
                    <th>Session records</th>
                    <th>Present</th>
                    <th>Absent</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {months.slice(-4).map((month, index) => {
                    const monthKey = format(subMonths(new Date(), 3 - index), 'yyyy-MM');
                    const entries = students
                      .flatMap((student) => student.attendance)
                      .filter((entry) => entry.date.startsWith(monthKey));
                    return (
                      <tr key={month.label}>
                        <td className="py-2.5 font-semibold text-[#0B1F44]">
                          {format(subMonths(new Date(), 3 - index), 'MMM yyyy')}
                        </td>
                        <td className="text-slate-600">{entries.length}</td>
                        <td className="text-emerald-700">
                          {entries.filter((entry) => entry.present).length}
                        </td>
                        <td className="text-rose-700">
                          {entries.filter((entry) => !entry.present).length}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
      {historyStudent && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-[#07152B]/40"
          onMouseDown={(event) => event.target === event.currentTarget && setHistoryStudent(null)}
        >
          <aside
            role="dialog"
            aria-modal="true"
            aria-label={`${historyStudent.name} attendance history`}
            className="h-full w-full max-w-lg overflow-y-auto bg-white p-5 shadow-2xl"
          >
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs font-bold uppercase tracking-wide text-orange-600">
                  Attendance history
                </p>
                <h2 className="mt-1 text-xl font-extrabold text-[#0B1F44]">
                  {historyStudent.name}
                </h2>
                <p className="text-sm text-slate-500">
                  {historyStudent.rollNo} · {attPct(historyStudent)}% attendance
                </p>
              </div>
              <button
                onClick={() => setHistoryStudent(null)}
                className="rounded-lg border px-3 py-2 text-sm font-semibold"
              >
                Close
              </button>
            </div>
            <div className="mt-5 divide-y rounded-xl border">
              {historyStudent.attendance
                .slice()
                .sort((a, b) => b.date.localeCompare(a.date))
                .map((entry) => (
                  <div key={entry.id} className="flex items-center justify-between gap-3 p-3">
                    <div>
                      <p className="text-sm font-semibold text-[#0B1F44]">{entry.session}</p>
                      <time className="text-xs text-slate-500">
                        {format(new Date(`${entry.date}T00:00:00`), 'd MMM yyyy')}
                      </time>
                    </div>
                    <StatusPill tone={entry.present ? 'green' : 'red'}>
                      {entry.present ? 'Present' : 'Absent'}
                    </StatusPill>
                  </div>
                ))}
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
