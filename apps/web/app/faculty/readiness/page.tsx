'use client';

import * as React from 'react';
import {
  AlertTriangle,
  Award,
  BookOpenCheck,
  CheckCircle2,
  Circle,
  GraduationCap,
  Search,
  Target,
  Wrench,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  useFacultyWorkspace,
  uid,
  type WorkspaceStudent,
} from '@/features/faculty/workspace/workspace-store';
import {
  EmptyPanel,
  Field,
  SelectInput,
  StatusPill,
  TextArea,
  TextInput,
  WorkspaceHeading,
  WorkspaceKpi,
  workspaceCard,
} from '@/features/faculty/workspace/workspace-ui';

type ComponentKey = 'technical' | 'aptitude' | 'communication' | 'resume' | 'projects';
const readinessOf = (s: WorkspaceStudent) =>
  Math.round(
    (s.technical +
      s.aptitude +
      s.communication +
      s.resume +
      s.projects +
      (s.evidenceDone / s.evidenceTotal) * 100) /
      6,
  );
const components: { key: ComponentKey | 'evidence'; label: string }[] = [
  { key: 'technical', label: 'Technical skills' },
  { key: 'aptitude', label: 'Aptitude' },
  { key: 'communication', label: 'Communication' },
  { key: 'resume', label: 'Resume' },
  { key: 'projects', label: 'Projects & portfolio' },
  { key: 'evidence', label: 'Evidence completion' },
];

export default function PlacementReadinessPage() {
  const { data, ready, isDemo, update } = useFacultyWorkspace();
  const [category, setCategory] = React.useState('ALL');
  const [query, setQuery] = React.useState('');
  const [selected, setSelected] = React.useState<WorkspaceStudent | null>(null);
  const students = data.students;
  const score = (student: WorkspaceStudent) => readinessOf(student);
  const groups = {
    ready: students.filter((student) => score(student) >= 80).length,
    training: students.filter((student) => score(student) >= 60 && score(student) < 80).length,
    improve: students.filter((student) => score(student) < 60).length,
  };
  const average = students.length
    ? Math.round(students.reduce((sum, student) => sum + score(student), 0) / students.length)
    : 0;
  const filtered = students.filter(
    (student) =>
      (!query || `${student.name} ${student.rollNo}`.toLowerCase().includes(query.toLowerCase())) &&
      (category === 'ALL' ||
        (category === 'READY'
          ? score(student) >= 80
          : category === 'TRAINING'
            ? score(student) >= 60 && score(student) < 80
            : score(student) < 60)),
  );
  if (!ready)
    return (
      <div className="mx-auto max-w-[1400px] space-y-6">
        <WorkspaceHeading title="Placement Readiness" description="Transparent readiness estimates from technical, aptitude, communication, resume, portfolio and evidence indicators. Use the breakdown to guide practical follow-up." />
        <div className="animate-pulse rounded-2xl bg-white p-10 text-sm text-slate-500">Calculating student readiness…</div>
      </div>
    );
  return (
    <div className="mx-auto max-w-[1400px] space-y-6">
      <WorkspaceHeading
        title="Placement Readiness"
        description="Transparent readiness estimates from technical, aptitude, communication, resume, portfolio and evidence indicators. Use the breakdown to guide practical follow-up."
        demo={isDemo}
      />
      {!isDemo && !students.length ? (
        <div className={workspaceCard}>
          <EmptyPanel
            title="No readiness data available"
            detail="Readiness indicators will appear when assigned students have completed their profiles."
          />
        </div>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <WorkspaceKpi
              label="Placement ready"
              value={groups.ready}
              detail="Readiness score 80% or above"
              icon={CheckCircle2}
              tone="green"
            />
            <WorkspaceKpi
              label="In training"
              value={groups.training}
              detail="Score from 60% to 79%"
              icon={GraduationCap}
              tone="blue"
            />
            <WorkspaceKpi
              label="Needs improvement"
              value={groups.improve}
              detail="Readiness score below 60%"
              icon={AlertTriangle}
              tone="red"
            />
            <WorkspaceKpi
              label="Average readiness"
              value={`${average}%`}
              detail="Mean of six readiness components"
              icon={Award}
              tone="orange"
            />
          </div>
          <section className={`${workspaceCard} p-5`}>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="font-bold text-[#0B1F44]">Readiness distribution</h2>
                <p className="mt-1 text-xs text-slate-500">
                  Category counts derive from each student&apos;s component scores.
                </p>
              </div>
              <span className="text-sm font-bold text-[#0B1F44]">{students.length} students</span>
            </div>
            <div className="mt-5 grid gap-4 md:grid-cols-3">
              {[
                { key: 'READY', label: 'Ready', count: groups.ready, color: 'bg-emerald-500' },
                {
                  key: 'TRAINING',
                  label: 'In training',
                  count: groups.training,
                  color: 'bg-sky-500',
                },
                { key: 'IMPROVE', label: 'Improve', count: groups.improve, color: 'bg-orange-500' },
              ].map((group) => (
                <button
                  key={group.key}
                  onClick={() => setCategory(category === group.key ? 'ALL' : group.key)}
                  className="rounded-xl border border-slate-100 p-4 text-left hover:border-orange-300"
                >
                  <div className="flex justify-between text-sm">
                    <span className="font-semibold text-slate-700">{group.label}</span>
                    <span className="font-bold text-[#0B1F44]">{group.count}</span>
                  </div>
                  <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={`h-full rounded-full ${group.color}`}
                      style={{
                        width: `${students.length ? (group.count / students.length) * 100 : 0}%`,
                      }}
                    />
                  </div>
                </button>
              ))}
            </div>
          </section>
          <section className={`${workspaceCard} overflow-hidden`}>
            <div className="flex flex-wrap items-end gap-3 border-b p-4 sm:p-5">
              <label className="relative min-w-[230px] flex-1">
                <Search className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
                <input
                  aria-label="Search readiness students"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Search by student or roll number"
                  className="h-10 w-full rounded-xl border border-[#D9E0E9] pl-9 pr-3 text-sm outline-none focus:border-orange-400"
                />
              </label>
              <div className="w-full sm:w-52">
                <Field label="Readiness category">
                  <SelectInput
                    value={category}
                    onChange={(event) => setCategory(event.target.value)}
                  >
                    <option value="ALL">All categories</option>
                    <option value="READY">Placement ready</option>
                    <option value="TRAINING">In training</option>
                    <option value="IMPROVE">Needs improvement</option>
                  </SelectInput>
                </Field>
              </div>
            </div>
            {filtered.length ? (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[820px] text-left text-sm">
                  <thead className="bg-slate-50 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-5 py-3">Student</th>
                      <th className="px-4 py-3">Readiness score</th>
                      <th className="px-4 py-3">Technical</th>
                      <th className="px-4 py-3">Aptitude</th>
                      <th className="px-4 py-3">Communication</th>
                      <th className="px-4 py-3">Resume & project</th>
                      <th className="px-5 py-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filtered.map((student) => (
                      <tr key={student.id} className="hover:bg-slate-50/70">
                        <td className="px-5 py-3.5">
                          <p className="font-bold text-[#0B1F44]">{student.name}</p>
                          <p className="text-xs text-slate-500">
                            {student.rollNo} · {student.department}
                          </p>
                        </td>
                        <td className="px-4 py-3.5">
                          <strong className="text-lg text-[#0B1F44]">{score(student)}%</strong>
                          <div className="mt-1 h-1.5 w-24 rounded-full bg-slate-100">
                            <div
                              className="h-full rounded-full bg-[#FF6B1A]"
                              style={{ width: `${score(student)}%` }}
                            />
                          </div>
                        </td>
                        <td className="px-4 py-3.5">{student.technical}%</td>
                        <td className="px-4 py-3.5">{student.aptitude}%</td>
                        <td className="px-4 py-3.5">{student.communication}%</td>
                        <td className="px-4 py-3.5">
                          {student.resume}% / {student.projects}%
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          <button
                            onClick={() => setSelected(student)}
                            className="rounded-lg border px-3 py-2 text-xs font-bold text-[#0B1F44] hover:border-orange-300 hover:text-orange-700"
                          >
                            View breakdown
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <EmptyPanel
                title="No students in this category"
                detail="Change your readiness filter or search."
              />
            )}
          </section>
        </>
      )}
      {selected && (
        <ReadinessDrawer
          student={selected}
          onClose={() => setSelected(null)}
          onSave={(updated, note) => {
            update((current) => ({
              ...current,
              students: current.students.map((student) =>
                student.id === updated.id
                  ? {
                      ...updated,
                      lastActivity: new Date().toISOString().slice(0, 10),
                      remarks: note
                        ? [
                            {
                              id: uid(),
                              kind: 'RECOMMENDATION',
                              text: note,
                              createdAt: new Date().toISOString(),
                            },
                            ...student.remarks,
                          ]
                        : student.remarks,
                      timeline: [
                        {
                          id: uid(),
                          text: note
                            ? 'Faculty updated readiness feedback'
                            : 'Faculty updated readiness skills',
                          date: new Date().toISOString().slice(0, 10),
                        },
                        ...student.timeline,
                      ],
                    }
                  : student,
              ),
            }));
            setSelected(null);
            toast.success('Readiness profile updated');
          }}
          onTask={(title) => {
            update((current) => ({
              ...current,
              tasks: [
                {
                  id: uid(),
                  title,
                  description: `Recommended preparation activity for ${selected.name}.`,
                  studentIds: [selected.id],
                  completedStudentIds: [],
                  dueDate: undefined,
                  createdAt: new Date().toISOString(),
                },
                ...current.tasks,
              ],
            }));
            toast.success('Improvement activity assigned');
          }}
        />
      )}
    </div>
  );
}

function ReadinessDrawer({
  student,
  onClose,
  onSave,
  onTask,
}: {
  student: WorkspaceStudent;
  onClose: () => void;
  onSave: (student: WorkspaceStudent, note: string) => void;
  onTask: (title: string) => void;
}) {
  const [draft, setDraft] = React.useState(student);
  const [note, setNote] = React.useState('');
  const update = (key: ComponentKey, value: number) =>
    setDraft((current) => ({ ...current, [key]: value }));
  const score = readinessOf(draft);
  const activities = [
    ...new Set([
      `Practice ${student.skillNames[0] ?? 'technical interview'} problems for 30 minutes`,
      'Schedule a resume review',
      'Complete a timed aptitude set',
      'Add project impact and outcomes to portfolio',
    ]),
  ];
  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#07152B]/35"
      onMouseDown={(event) => event.target === event.currentTarget && onClose()}
    >
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={`${student.name} readiness details`}
        className="h-full w-full max-w-xl overflow-y-auto bg-white shadow-2xl"
      >
        <header className="sticky top-0 z-10 flex items-center justify-between border-b bg-white p-5">
          <div>
            <p className="text-xs font-bold uppercase tracking-wide text-orange-600">
              Readiness profile
            </p>
            <h2 className="text-xl font-extrabold text-[#0B1F44]">{student.name}</h2>
          </div>
          <button onClick={onClose} className="rounded-lg border px-3 py-2 text-sm font-semibold">
            Close
          </button>
        </header>
        <div className="space-y-5 p-5">
          <div className="rounded-2xl bg-orange-50 p-4">
            <p className="text-xs font-bold uppercase tracking-wide text-orange-800">
              Overall readiness
            </p>
            <p className="mt-1 text-4xl font-extrabold text-[#0B1F44]">
              {score}
              <span className="text-xl">%</span>
            </p>
            <p className="mt-1 text-xs text-slate-600">
              Mean of five skills/profile scores and evidence completion. This is a coaching
              estimate, not a hiring decision.
            </p>
          </div>
          <section className={`${workspaceCard} space-y-4 p-4`}>
            <h3 className="font-bold text-[#0B1F44]">Component breakdown</h3>
            {components.map((component) => {
              const value =
                component.key === 'evidence'
                  ? Math.round((draft.evidenceDone / draft.evidenceTotal) * 100)
                  : draft[component.key];
              return (
                <div key={component.key}>
                  <div className="mb-1 flex justify-between text-sm">
                    <span className="font-medium text-slate-700">{component.label}</span>
                    <b className="text-[#0B1F44]">{value}%</b>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-orange-500"
                      style={{ width: `${value}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </section>
          <section className={`${workspaceCard} p-4`}>
            <h3 className="mb-3 font-bold text-[#0B1F44]">Update skills development</h3>
            {(['technical', 'aptitude', 'communication'] as ComponentKey[]).map((key) => (
              <Field
                key={key}
                label={
                  {
                    technical: 'Technical skills score',
                    aptitude: 'Aptitude score',
                    communication: 'Communication score',
                    resume: 'Resume score',
                    projects: 'Project completion score',
                  }[key]
                }
              >
                <input
                  type="range"
                  min="0"
                  max="100"
                  value={draft[key]}
                  onChange={(event) => update(key, Number(event.target.value))}
                  className="mt-1 w-full accent-orange-500"
                />
                <span className="text-xs font-bold text-orange-700">{draft[key]} / 100</span>
              </Field>
            ))}
            <div className="mt-3">
              <Field label="Add skill">
                <TextInput
                  placeholder="e.g. Java, React, SQL"
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      event.preventDefault();
                      const input = event.currentTarget.value.trim();
                      if (input && !draft.skillNames.includes(input)) {
                        setDraft((current) => ({
                          ...current,
                          skillNames: [...current.skillNames, input],
                        }));
                        event.currentTarget.value = '';
                      }
                    }
                  }}
                />
              </Field>
              <p className="mt-1 text-[11px] text-slate-500">
                Press Enter to add. Current verified/demo skills:{' '}
                {draft.skillNames.join(', ') || 'none'}
              </p>
            </div>
          </section>
          <section className={`${workspaceCard} p-4`}>
            <h3 className="mb-2 font-bold text-[#0B1F44]">Recommend an improvement activity</h3>
            <div className="flex flex-wrap gap-2">
              {activities.map((activity) => (
                <button
                  key={activity}
                  onClick={() => onTask(activity)}
                  className="rounded-full border border-orange-200 bg-orange-50/60 px-3 py-1.5 text-left text-xs font-semibold text-orange-800 hover:bg-orange-100"
                >
                  + {activity}
                </button>
              ))}
            </div>
            <p className="mt-2 text-[11px] text-slate-500">
              Activities are added to Resources &amp; Tasks for this student.
            </p>
          </section>
          <Field label="Faculty feedback">
            <TextArea
              value={note}
              onChange={(event) => setNote(event.target.value)}
              rows={3}
              maxLength={1000}
              placeholder="Describe the next step that would improve this student's readiness"
            />
          </Field>
          <button
            onClick={() => onSave(draft, note.trim())}
            className="h-10 w-full rounded-xl bg-[#FF6500] text-sm font-bold text-white hover:bg-orange-700"
          >
            Save readiness and feedback
          </button>
        </div>
      </aside>
    </div>
  );
}
