'use client';

import * as React from 'react';
import { format, subMonths } from 'date-fns';
import {
  Activity,
  CalendarDays,
  Download,
  FileCheck2,
  GraduationCap,
  Printer,
  TrendingUp,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';
import { useFacultyWorkspace } from '@/features/faculty/workspace/workspace-store';
import {
  DownloadCsv,
  EmptyPanel,
  Field,
  SelectInput,
  WorkspaceHeading,
  WorkspaceKpi,
  workspaceCard,
} from '@/features/faculty/workspace/workspace-ui';

type ReportType = 'progress' | 'attendance' | 'evidence' | 'interviews' | 'readiness' | 'tasks';
const titles: Record<ReportType, string> = {
  progress: 'Student progress',
  attendance: 'Attendance trends',
  evidence: 'Evidence review',
  interviews: 'Interview performance',
  readiness: 'Placement readiness',
  tasks: 'Task completion',
};
export default function FacultyReportsPage() {
  const { data, ready, isDemo } = useFacultyWorkspace();
  const [report, setReport] = React.useState<ReportType>('progress');
  const [from, setFrom] = React.useState(format(subMonths(new Date(), 5), 'yyyy-MM-dd'));
  const [to, setTo] = React.useState(format(new Date(), 'yyyy-MM-dd'));
  const [department, setDepartment] = React.useState('ALL');
  const [studentId, setStudentId] = React.useState('ALL');
  const departments = [...new Set(data.students.map((student) => student.department))];
  const filtered = data.students.filter(
    (student) =>
      student.lastActivity >= from &&
      student.lastActivity <= to &&
      (department === 'ALL' || student.department === department) &&
      (studentId === 'ALL' || student.id === studentId),
  );
  const avg = (values: number[]) =>
    values.length ? Math.round(values.reduce((sum, value) => sum + value, 0) / values.length) : 0;
  const readiness = (student: (typeof data.students)[number]) =>
    Math.round(
      (student.technical +
        student.aptitude +
        student.communication +
        student.resume +
        student.projects +
        (student.evidenceDone / student.evidenceTotal) * 100) /
        6,
    );
  const attendance = (student: (typeof data.students)[number]) =>
    student.attendance.length
      ? Math.round(
          (student.attendance.filter((entry) => entry.present).length / student.attendance.length) *
            100,
        )
      : 0;
  const completion = data.tasks.reduce((sum, task) => sum + task.completedStudentIds.length, 0);
  const assigned = data.tasks.reduce((sum, task) => sum + task.studentIds.length, 0);
  const reportRows = filtered.map((student) => ({
    student: student.name,
    rollNumber: student.rollNo,
    department: student.department,
    progress: `${student.progress}%`,
    attendance: `${attendance(student)}%`,
    evidence: `${student.evidenceDone}/${student.evidenceTotal}`,
    readiness: `${readiness(student)}%`,
    interviewScore: `${student.interviewScore}%`,
    tasksComplete: `${data.tasks.filter((task) => task.studentIds.includes(student.id) && task.completedStudentIds.includes(student.id)).length}/${data.tasks.filter((task) => task.studentIds.includes(student.id)).length}`,
  }));
  const selectedRows = reportRows.map((row) => ({
    student: row.student,
    rollNumber: row.rollNumber,
    department: row.department,
    [report]: {
      progress: row.progress,
      attendance: row.attendance,
      evidence: row.evidence,
      interviews: row.interviewScore,
      readiness: row.readiness,
      tasks: row.tasksComplete,
    }[report],
  }));
  const values =
    report === 'progress'
      ? filtered.map((student) => student.progress)
      : report === 'attendance'
        ? filtered.map(attendance)
        : report === 'evidence'
          ? filtered.map((student) =>
              Math.round((student.evidenceDone / student.evidenceTotal) * 100),
            )
          : report === 'interviews'
            ? filtered.map((student) => student.interviewScore)
            : report === 'readiness'
              ? filtered.map(readiness)
              : filtered.map((student) => {
                  const own = data.tasks.filter((task) => task.studentIds.includes(student.id));
                  return own.length
                    ? Math.round(
                        (own.filter((task) => task.completedStudentIds.includes(student.id))
                          .length /
                          own.length) *
                          100,
                      )
                    : 0;
                });
  const metricAverage = avg(values);
  const label =
    report === 'progress'
      ? 'Average progress'
      : report === 'attendance'
        ? 'Average attendance'
        : report === 'evidence'
          ? 'Evidence completion'
          : report === 'interviews'
            ? 'Interview performance'
            : report === 'readiness'
              ? 'Average readiness'
              : 'Task completion';
  const months = Array.from({ length: 6 }, (_, index) => {
    const month = subMonths(new Date(), 5 - index);
    const key = format(month, 'yyyy-MM');
    const entries = filtered
      .flatMap((student) => student.attendance)
      .filter((entry) => entry.date.startsWith(key));
    const avgProgress = filtered
      .filter((student) => student.timeline.some((event) => event.date.startsWith(key)))
      .map((student) => student.progress);
    return {
      label: format(month, 'MMM'),
      attendance: entries.length
        ? Math.round((entries.filter((entry) => entry.present).length / entries.length) * 100)
        : 0,
      progress: avgProgress.length ? avg(avgProgress) : 0,
    };
  });
  const print = () => {
    if (!filtered.length) {
      toast.error('There are no records to print for these filters.');
      return;
    }
    window.print();
  };
  if (!ready)
    return (
      <div className="mx-auto max-w-[1400px] space-y-6">
        <WorkspaceHeading title="Reports & Analytics" description="Explore progress, engagement, evidence, interview and readiness indicators. Charts and downloadable rows respond to the selected cohort filters." />
        <div className="animate-pulse rounded-2xl bg-white p-10 text-sm text-slate-500">Generating faculty reports…</div>
      </div>
    );
  return (
    <div className="mx-auto max-w-[1400px] space-y-6 print:max-w-none">
      <WorkspaceHeading
        title="Reports & Analytics"
        description="Explore progress, engagement, evidence, interview and readiness indicators. Charts and downloadable rows respond to the selected cohort filters."
        action={
          <button
            onClick={print}
            className="inline-flex h-10 items-center gap-2 rounded-xl border bg-white px-3.5 text-sm font-semibold text-[#0B1F44] hover:border-orange-300"
          >
            <Printer className="h-4 w-4" />
            Print / Save PDF
          </button>
        }
        demo={isDemo}
      />
      <section
        className={`${workspaceCard} grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-5 print:hidden`}
      >
        <Field label="Report">
          <SelectInput
            value={report}
            onChange={(event) => setReport(event.target.value as ReportType)}
          >
            {Object.entries(titles).map(([key, value]) => (
              <option key={key} value={key}>
                {value}
              </option>
            ))}
          </SelectInput>
        </Field>
        <Field label="From">
          <input
            type="date"
            value={from}
            max={to}
            onChange={(event) => setFrom(event.target.value)}
            className="h-10 w-full rounded-xl border px-3 text-sm"
          />
        </Field>
        <Field label="To">
          <input
            type="date"
            value={to}
            min={from}
            onChange={(event) => setTo(event.target.value)}
            className="h-10 w-full rounded-xl border px-3 text-sm"
          />
        </Field>
        <Field label="Department">
          <SelectInput value={department} onChange={(event) => setDepartment(event.target.value)}>
            <option value="ALL">All departments</option>
            {departments.map((item) => (
              <option key={item}>{item}</option>
            ))}
          </SelectInput>
        </Field>
        <Field label="Student">
          <SelectInput value={studentId} onChange={(event) => setStudentId(event.target.value)}>
            <option value="ALL">All students</option>
            {data.students.map((student) => (
              <option key={student.id} value={student.id}>
                {student.name}
              </option>
            ))}
          </SelectInput>
        </Field>
      </section>
      <div className="grid gap-3 sm:grid-cols-3">
        <WorkspaceKpi
          label={label}
          value={`${metricAverage}%`}
          detail={`${filtered.length} students in selected date range`}
          icon={TrendingUp}
          tone="orange"
        />
        <WorkspaceKpi
          label="Evidence review items"
          value={filtered.reduce((sum, student) => sum + student.evidenceTotal, 0)}
          detail="Items tracked for this cohort"
          icon={FileCheck2}
          tone="blue"
        />
        <WorkspaceKpi
          label="Tasks completed"
          value={`${completion}/${assigned}`}
          detail={
            assigned
              ? `${Math.round((completion / assigned) * 100)}% of assignments completed`
              : 'No task records'
          }
          icon={GraduationCap}
          tone="green"
        />
      </div>
      {filtered.length ? (
        <div className="grid gap-5 xl:grid-cols-[1.1fr_0.9fr]">
          <section className={`${workspaceCard} p-5`}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="font-bold text-[#0B1F44]">
                  {report === 'attendance'
                    ? 'Attendance trends'
                    : report === 'progress'
                      ? 'Progress trend'
                      : `${titles[report]} by student`}
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  {report === 'attendance' || report === 'progress'
                    ? 'Six-month view from persistent session and activity records.'
                    : 'Calculated per student using the selected report metric.'}
                </p>
              </div>
              <DownloadCsv filename={`faculty-${report}-report.csv`} rows={selectedRows} />
            </div>
            {report === 'attendance' || report === 'progress' ? (
              <div className="mt-6 flex h-52 items-end justify-around gap-3 border-b border-l px-2">
                {months.map((month) => {
                  const value = report === 'attendance' ? month.attendance : month.progress;
                  return (
                    <div
                      key={month.label}
                      className="flex h-full flex-1 flex-col items-center justify-end gap-2"
                    >
                      <span className="text-[10px] font-bold text-slate-500">{value}%</span>
                      <div
                        className={`w-full max-w-12 rounded-t-md ${report === 'attendance' ? 'bg-sky-500' : 'bg-orange-500'}`}
                        style={{ height: `${Math.max(3, value)}%` }}
                      />
                      <span className="pb-2 text-xs text-slate-500">{month.label}</span>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="mt-5 space-y-3">
                {filtered
                  .slice()
                  .sort((a, b) => values[filtered.indexOf(b)] - values[filtered.indexOf(a)])
                  .slice(0, 8)
                  .map((student) => {
                    const metric = values[filtered.indexOf(student)] ?? 0;
                    return (
                      <div key={student.id}>
                        <div className="mb-1 flex justify-between text-xs">
                          <span className="font-semibold text-[#0B1F44]">{student.name}</span>
                          <b>{metric}%</b>
                        </div>
                        <div className="h-2 rounded-full bg-slate-100">
                          <div
                            className="h-full rounded-full bg-orange-500"
                            style={{ width: `${metric}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
              </div>
            )}
          </section>
          <section className={`${workspaceCard} p-5`}>
            <div className="flex items-start justify-between">
              <div>
                <h2 className="font-bold text-[#0B1F44]">Placement readiness distribution</h2>
                <p className="mt-1 text-xs text-slate-500">
                  Current component-based score across filtered students
                </p>
              </div>
              <Activity className="h-5 w-5 text-orange-500" />
            </div>
            <div className="mt-5 space-y-4">
              {[
                {
                  label: 'Ready · 80%+',
                  count: filtered.filter((student) => readiness(student) >= 80).length,
                  tone: 'bg-emerald-500',
                },
                {
                  label: 'Training · 60–79%',
                  count: filtered.filter(
                    (student) => readiness(student) >= 60 && readiness(student) < 80,
                  ).length,
                  tone: 'bg-sky-500',
                },
                {
                  label: 'Improvement · below 60%',
                  count: filtered.filter((student) => readiness(student) < 60).length,
                  tone: 'bg-orange-500',
                },
              ].map((item) => (
                <div key={item.label}>
                  <div className="mb-1 flex justify-between text-sm">
                    <span className="text-slate-600">{item.label}</span>
                    <b className="text-[#0B1F44]">{item.count}</b>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100">
                    <div
                      className={`h-full rounded-full ${item.tone}`}
                      style={{
                        width: `${filtered.length ? (item.count / filtered.length) * 100 : 0}%`,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
            <p className="mt-6 rounded-xl bg-slate-50 p-3 text-xs leading-5 text-slate-600">
              Readiness is a coaching estimate using technical, aptitude, communication, resume,
              portfolio and evidence completion inputs. Review the Placement Readiness page for
              component-level details.
            </p>
          </section>
        </div>
      ) : (
        <div className={workspaceCard}>
          <EmptyPanel
            title="No report rows for this filter"
            detail="Adjust the date range or student filters and generate the report again."
          />
        </div>
      )}
      {filtered.length > 0 && (
        <section className={`${workspaceCard} overflow-hidden print:break-before-page`}>
          <div className="flex items-center justify-between gap-3 border-b p-4">
            <div>
              <h2 className="font-bold text-[#0B1F44]">{titles[report]} · student detail</h2>
              <p className="mt-1 text-xs text-slate-500">
                Date range {from} to {to} · {filtered.length} records
              </p>
            </div>
            <span className="hidden items-center gap-1 text-xs text-slate-500 sm:flex">
              <CalendarDays className="h-4 w-4" /> Generated{' '}
              {format(new Date(), 'd MMM yyyy, h:mm a')}
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="bg-slate-50 text-[10px] font-bold uppercase text-slate-500">
                <tr>
                  <th className="px-5 py-3">Student</th>
                  <th className="px-4 py-3">Department</th>
                  <th className="px-4 py-3">Progress</th>
                  <th className="px-4 py-3">Attendance</th>
                  <th className="px-4 py-3">Evidence</th>
                  <th className="px-4 py-3">Readiness</th>
                  <th className="px-5 py-3">Interview</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {filtered.map((student) => (
                  <tr key={student.id}>
                    <td className="px-5 py-3 font-semibold text-[#0B1F44]">
                      {student.name}
                      <span className="ml-2 text-xs font-normal text-slate-500">
                        {student.rollNo}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate-600">{student.department}</td>
                    <td className="px-4 py-3">{student.progress}%</td>
                    <td className="px-4 py-3">{attendance(student)}%</td>
                    <td className="px-4 py-3">
                      {student.evidenceDone}/{student.evidenceTotal}
                    </td>
                    <td className="px-4 py-3 font-semibold">{readiness(student)}%</td>
                    <td className="px-5 py-3">{student.interviewScore}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
