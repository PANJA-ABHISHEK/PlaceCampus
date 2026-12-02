'use client';

import * as React from 'react';
import { format } from 'date-fns';
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Clock3,
  Eye,
  Search,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  useFacultyWorkspace,
  uid,
  type EngagementStatus,
  type WorkspaceStudent,
} from '@/features/faculty/workspace/workspace-store';
import {
  DownloadCsv,
  EmptyPanel,
  Field,
  SelectInput,
  StatusPill,
  TextArea,
  WorkspaceHeading,
  WorkspaceKpi,
  workspaceCard,
} from '@/features/faculty/workspace/workspace-ui';

const statusText: Record<EngagementStatus, string> = {
  ON_TRACK: 'On track',
  NEEDS_ATTENTION: 'Needs attention',
  AT_RISK: 'At risk',
};
const statusTone = (status: EngagementStatus) =>
  status === 'ON_TRACK' ? 'green' : status === 'NEEDS_ATTENTION' ? 'amber' : 'red';

export default function StudentProgressPage() {
  const { data, ready, isDemo, update } = useFacultyWorkspace();
  const [search, setSearch] = React.useState('');
  const [department, setDepartment] = React.useState('ALL');
  const [filterStatus, setFilterStatus] = React.useState('ALL');
  const [sort, setSort] = React.useState<'name' | 'progress' | 'activity'>('progress');
  const [selectedId, setSelectedId] = React.useState<string | null>(null);
  const students = data.students;
  const selected = students.find((student) => student.id === selectedId);
  const departments = [...new Set(students.map((student) => student.department))];
  const q = search.trim().toLowerCase();
  const visible = students
    .filter(
      (student) =>
        (!q || `${student.name} ${student.rollNo} ${student.email}`.toLowerCase().includes(q)) &&
        (department === 'ALL' || student.department === department) &&
        (filterStatus === 'ALL' || student.status === filterStatus),
    )
    .sort((a, b) =>
      sort === 'name'
        ? a.name.localeCompare(b.name)
        : sort === 'activity'
          ? b.lastActivity.localeCompare(a.lastActivity)
          : b.progress - a.progress,
    );
  const average = students.length
    ? Math.round(students.reduce((sum, student) => sum + student.progress, 0) / students.length)
    : 0;
  const onTrack = students.filter((student) => student.status === 'ON_TRACK').length;
  const needsAttention = students.filter((student) => student.status !== 'ON_TRACK').length;
  const exportRows = visible.map((student) => ({
    student: student.name,
    rollNumber: student.rollNo,
    department: student.department,
    progress: student.progress,
    evidence: `${student.evidenceDone}/${student.evidenceTotal}`,
    readiness: readinessOf(student),
    status: statusText[student.status],
    lastActivity: student.lastActivity,
  }));

  if (!ready)
    return (
      <div className="mx-auto max-w-[1400px] space-y-6">
        <WorkspaceHeading title="Student Progress" description="Follow academic engagement, evidence completion, skill development and placement readiness across your cohort." />
        <div className="animate-pulse rounded-2xl bg-white p-10 text-sm text-slate-500">Loading student progress…</div>
      </div>
    );
  return (
    <div className="mx-auto max-w-[1400px] space-y-6">
      <WorkspaceHeading
        title="Student Progress"
        description="Follow academic engagement, evidence completion, skill development and placement readiness across your cohort."
        action={<DownloadCsv filename="student-progress.csv" rows={exportRows} />}
        demo={isDemo}
      />
      {!isDemo && !students.length ? (
        <div className={workspaceCard}>
          <EmptyPanel
            title="No progress records yet"
            detail="Students appear here when they are assigned to your faculty account."
          />
        </div>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <WorkspaceKpi
              label="Assigned students"
              value={students.length}
              detail="Visible in this workspace"
              icon={Users}
            />
            <WorkspaceKpi
              label="On track"
              value={onTrack}
              detail="Steady preparation progress"
              icon={CheckCircle2}
              tone="green"
            />
            <WorkspaceKpi
              label="Needs attention"
              value={needsAttention}
              detail="Follow-up may be useful"
              icon={AlertTriangle}
              tone="red"
            />
            <WorkspaceKpi
              label="Average progress"
              value={`${average}%`}
              detail="Cohort preparation checklist"
              icon={Activity}
              tone="blue"
            />
          </div>
          <section className={`${workspaceCard} overflow-hidden`}>
            <div className="flex flex-wrap items-end gap-3 border-b border-[#E9EDF2] p-4 sm:p-5">
              <label className="relative min-w-[220px] flex-1">
                <span className="sr-only">Search students</span>
                <Search className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
                <input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search name, roll no., email"
                  className="h-10 w-full rounded-xl border border-[#D9E0E9] pl-9 pr-3 text-sm outline-none focus:border-orange-400"
                />
              </label>
              <div className="w-full sm:w-48">
                <Field label="Department">
                  <SelectInput
                    value={department}
                    onChange={(event) => setDepartment(event.target.value)}
                  >
                    <option value="ALL">All departments</option>
                    {departments.map((item) => (
                      <option key={item}>{item}</option>
                    ))}
                  </SelectInput>
                </Field>
              </div>
              <div className="w-full sm:w-44">
                <Field label="Progress status">
                  <SelectInput
                    value={filterStatus}
                    onChange={(event) => setFilterStatus(event.target.value)}
                  >
                    <option value="ALL">All statuses</option>
                    <option value="ON_TRACK">On track</option>
                    <option value="NEEDS_ATTENTION">Needs attention</option>
                    <option value="AT_RISK">At risk</option>
                  </SelectInput>
                </Field>
              </div>
              <div className="w-full sm:w-40">
                <Field label="Sort by">
                  <SelectInput
                    value={sort}
                    onChange={(event) => setSort(event.target.value as typeof sort)}
                  >
                    <option value="progress">Progress</option>
                    <option value="name">Student name</option>
                    <option value="activity">Recent activity</option>
                  </SelectInput>
                </Field>
              </div>
            </div>
            {visible.length ? (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[900px] text-left text-sm">
                  <thead className="bg-slate-50 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-5 py-3">Student</th>
                      <th className="px-4 py-3">Department</th>
                      <th className="px-4 py-3">Progress</th>
                      <th className="px-4 py-3">Evidence</th>
                      <th className="px-4 py-3">Skills</th>
                      <th className="px-4 py-3">Placement readiness</th>
                      <th className="px-4 py-3">Last activity</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-5 py-3" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {visible.map((student) => (
                      <tr key={student.id} className="hover:bg-slate-50/70">
                        <td className="px-5 py-3.5">
                          <p className="font-bold text-[#0B1F44]">{student.name}</p>
                          <p className="text-xs text-slate-500">{student.rollNo}</p>
                        </td>
                        <td className="px-4 py-3.5 text-slate-600">{student.department}</td>
                        <td className="px-4 py-3.5">
                          <Progress value={student.progress} />
                        </td>
                        <td className="px-4 py-3.5">
                          <span className="font-semibold text-[#0B1F44]">
                            {student.evidenceDone}/{student.evidenceTotal}
                          </span>
                          <span className="ml-1 text-xs text-slate-500">complete</span>
                        </td>
                        <td className="px-4 py-3.5 text-slate-600">
                          {student.skillNames.length} skills
                        </td>
                        <td className="px-4 py-3.5 font-semibold text-[#0B1F44]">
                          {readinessOf(student)}%
                        </td>
                        <td className="px-4 py-3.5 text-slate-600">
                          {format(new Date(`${student.lastActivity}T00:00:00`), 'd MMM yyyy')}
                        </td>
                        <td className="px-4 py-3.5">
                          <StatusPill tone={statusTone(student.status)}>
                            {statusText[student.status]}
                          </StatusPill>
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          <button
                            onClick={() => setSelectedId(student.id)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 text-xs font-bold text-[#0B1F44] hover:border-orange-300 hover:text-orange-700"
                          >
                            <Eye className="h-3.5 w-3.5" /> View
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <EmptyPanel
                title="No students match these filters"
                detail="Try changing the search or department filters."
              />
            )}
          </section>
        </>
      )}
      {selected && (
        <StudentDrawer
          student={selected}
          onClose={() => setSelectedId(null)}
          onStatus={(status) =>
            update((current) => ({
              ...current,
              students: current.students.map((student) =>
                student.id === selected.id
                  ? { ...student, status, lastActivity: new Date().toISOString().slice(0, 10) }
                  : student,
              ),
            }))
          }
          onRemark={(text, kind) => {
            update((current) => ({
              ...current,
              students: current.students.map((student) =>
                student.id === selected.id
                  ? {
                      ...student,
                      remarks: [
                        { id: uid(), text, kind, createdAt: new Date().toISOString() },
                        ...student.remarks,
                      ],
                      timeline: [
                        {
                          id: uid(),
                          text:
                            kind === 'RECOMMENDATION'
                              ? 'Faculty added an improvement recommendation'
                              : 'Faculty added a progress remark',
                          date: new Date().toISOString().slice(0, 10),
                        },
                        ...student.timeline,
                      ],
                      lastActivity: new Date().toISOString().slice(0, 10),
                    }
                  : student,
              ),
            }));
            toast.success('Faculty note saved');
          }}
        />
      )}
    </div>
  );
}

function readinessOf(student: WorkspaceStudent) {
  return Math.round(
    (student.technical +
      student.aptitude +
      student.communication +
      student.resume +
      student.projects +
      (student.evidenceDone / student.evidenceTotal) * 100) /
      6,
  );
}
function Progress({ value }: { value: number }) {
  return (
    <div className="flex min-w-[125px] items-center gap-2">
      <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
        <div className="h-full rounded-full bg-[#FF6B1A]" style={{ width: `${value}%` }} />
      </div>
      <span className="w-9 text-right text-xs font-bold tabular-nums text-[#0B1F44]">{value}%</span>
    </div>
  );
}
function StudentDrawer({
  student,
  onClose,
  onStatus,
  onRemark,
}: {
  student: WorkspaceStudent;
  onClose: () => void;
  onStatus: (status: EngagementStatus) => void;
  onRemark: (text: string, kind: 'REMARK' | 'RECOMMENDATION') => void;
}) {
  const [text, setText] = React.useState('');
  const [kind, setKind] = React.useState<'REMARK' | 'RECOMMENDATION'>('REMARK');
  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#07152B]/35"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={`${student.name} progress details`}
        className="h-full w-full max-w-xl overflow-y-auto bg-white shadow-2xl"
      >
        <header className="sticky top-0 z-10 flex items-center justify-between border-b bg-white px-5 py-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-orange-600">
              Student progress detail
            </p>
            <h2 className="mt-0.5 text-xl font-extrabold text-[#0B1F44]">{student.name}</h2>
          </div>
          <button onClick={onClose} className="rounded-lg border px-3 py-2 text-sm font-semibold">
            Close
          </button>
        </header>
        <div className="space-y-5 p-5">
          <div className="grid grid-cols-2 gap-3">
            {[
              ['Roll number', student.rollNo],
              ['Department', student.department],
              ['Year', student.year],
              ['CGPA', student.cgpa.toFixed(2)],
              ['Email', student.email],
              ['Readiness', `${readinessOf(student)}%`],
            ].map(([label, value]) => (
              <div key={label} className="rounded-xl bg-slate-50 p-3">
                <p className="text-[10px] font-bold uppercase text-slate-500">{label}</p>
                <p className="mt-1 break-words text-sm font-semibold text-[#0B1F44]">{value}</p>
              </div>
            ))}
          </div>
          <div className={`${workspaceCard} p-4`}>
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-bold text-[#0B1F44]">Progress status</h3>
              <StatusPill tone={statusTone(student.status)}>
                {statusText[student.status]}
              </StatusPill>
            </div>
            <div className="mt-3">
              <Progress value={student.progress} />
            </div>
            <div className="mt-4 max-w-xs">
              <Field label="Update status">
                <SelectInput
                  value={student.status}
                  onChange={(event) => {
                    onStatus(event.target.value as EngagementStatus);
                    toast.success('Progress status updated');
                  }}
                >
                  <option value="ON_TRACK">On track</option>
                  <option value="NEEDS_ATTENTION">Needs attention</option>
                  <option value="AT_RISK">At risk</option>
                </SelectInput>
              </Field>
            </div>
          </div>
          <div className={`${workspaceCard} p-4`}>
            <h3 className="mb-3 font-bold text-[#0B1F44]">Faculty remarks & recommendations</h3>
            <form
              onSubmit={(event) => {
                event.preventDefault();
                if (!text.trim()) return;
                onRemark(text.trim(), kind);
                setText('');
              }}
              className="space-y-2"
            >
              <SelectInput
                value={kind}
                onChange={(event) => setKind(event.target.value as typeof kind)}
              >
                <option value="REMARK">Faculty remark</option>
                <option value="RECOMMENDATION">Improvement recommendation</option>
              </SelectInput>
              <TextArea
                required
                minLength={3}
                maxLength={1200}
                rows={3}
                value={text}
                onChange={(event) => setText(event.target.value)}
                placeholder="Record specific progress feedback or a recommended next step"
              />
              <button className="h-9 rounded-lg bg-[#FF6500] px-4 text-sm font-bold text-white">
                Save note
              </button>
            </form>
            {student.remarks.length > 0 && (
              <div className="mt-4 space-y-2">
                {student.remarks.map((remark) => (
                  <div key={remark.id} className="rounded-xl bg-orange-50/60 p-3">
                    <div className="flex justify-between gap-2">
                      <StatusPill tone={remark.kind === 'RECOMMENDATION' ? 'blue' : 'slate'}>
                        {remark.kind === 'RECOMMENDATION' ? 'Recommendation' : 'Remark'}
                      </StatusPill>
                      <time className="text-xs text-slate-500">
                        {format(new Date(remark.createdAt), 'd MMM yyyy')}
                      </time>
                    </div>
                    <p className="mt-2 whitespace-pre-wrap text-sm text-slate-700">{remark.text}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
          <section className={`${workspaceCard} p-4`}>
            <h3 className="mb-3 font-bold text-[#0B1F44]">Progress timeline</h3>
            <ol className="space-y-3">
              {student.timeline.map((event) => (
                <li key={event.id} className="flex gap-3">
                  <span className="mt-1 h-2.5 w-2.5 rounded-full bg-orange-500" />
                  <div>
                    <p className="text-sm font-medium text-slate-700">{event.text}</p>
                    <time className="text-xs text-slate-500">
                      {format(new Date(`${event.date.slice(0, 10)}T00:00:00`), 'd MMM yyyy')}
                    </time>
                  </div>
                </li>
              ))}
            </ol>
          </section>
          <section className={`${workspaceCard} p-4`}>
            <h3 className="mb-3 font-bold text-[#0B1F44]">Evidence & skill development</h3>
            <p className="text-sm text-slate-600">
              Evidence submissions:{' '}
              <b>
                {student.evidenceDone} of {student.evidenceTotal}
              </b>
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {student.skillNames.map((skill) => (
                <StatusPill key={skill} tone="green">
                  {skill}
                </StatusPill>
              ))}
            </div>
            <p className="mt-3 text-xs text-slate-500">
              Student evidence history can also be reviewed in Evidence Review.
            </p>
          </section>
        </div>
      </aside>
    </div>
  );
}
