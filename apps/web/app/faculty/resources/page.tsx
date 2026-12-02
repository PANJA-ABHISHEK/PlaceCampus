'use client';

import * as React from 'react';
import { format } from 'date-fns';
import {
  BookOpen,
  CheckCircle2,
  ClipboardList,
  FileText,
  Link2,
  Pencil,
  Plus,
  Search,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  useFacultyAssignments,
  useFacultyStudents,
} from '@/features/faculty/hooks/use-faculty-portal';
import {
  useFacultyWorkspace,
  uid,
  type Resource,
  type WorkspaceTask,
} from '@/features/faculty/workspace/workspace-store';
import { apiClient } from '@/lib/api-client';
import { useQueryClient } from '@tanstack/react-query';
import {
  DownloadCsv,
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

type Tab = 'resources' | 'tasks';
export default function FacultyResourcesPage() {
  const { data, ready, isDemo, update } = useFacultyWorkspace();
  const rosterQuery = useFacultyStudents();
  const assignmentsQuery = useFacultyAssignments();
  const queryClient = useQueryClient();
  const roster = isDemo
    ? data.students.map((student) => ({
        id: student.id,
        name: student.name,
        rollNo: student.rollNo,
      }))
    : (rosterQuery.data ?? []).map((student) => ({
        id: student.id,
        name: student.fullName,
        rollNo: student.registrationNumber ?? '',
      }));
  const [tab, setTab] = React.useState<Tab>('resources');
  const [search, setSearch] = React.useState('');
  const [resourceOpen, setResourceOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<Resource | null>(null);
  const [resourceTitle, setResourceTitle] = React.useState('');
  const [resourceCategory, setResourceCategory] = React.useState('Technical');
  const [resourceDescription, setResourceDescription] = React.useState('');
  const [resourceUrl, setResourceUrl] = React.useState('');
  const [resourceTargets, setResourceTargets] = React.useState<string[]>([]);
  const [taskTitle, setTaskTitle] = React.useState('');
  const [taskDescription, setTaskDescription] = React.useState('');
  const [taskDue, setTaskDue] = React.useState('');
  const [taskTargets, setTaskTargets] = React.useState<string[]>([]);
  const [busy, setBusy] = React.useState(false);
  const searchQuery = search.toLowerCase().trim();
  const resources = data.resources.filter(
    (resource) =>
      !searchQuery ||
      `${resource.title} ${resource.category} ${resource.description}`
        .toLowerCase()
        .includes(searchQuery),
  );
  const localTasks = data.tasks.filter(
    (task) =>
      !searchQuery || `${task.title} ${task.description}`.toLowerCase().includes(searchQuery),
  );
  const backendTasks = (assignmentsQuery.data ?? []).map((task) => ({
    id: task.id,
    title: task.title,
    description: task.instructions,
    studentIds: [task.studentId],
    dueDate: task.dueDate,
    completedStudentIds: task.status === 'COMPLETED' ? [task.studentId] : [],
    studentSubmissions: task.submissionText ? { [task.studentId]: task.submissionText } : undefined,
    createdAt: task.createdAt,
  }));
  const tasks: WorkspaceTask[] = isDemo
    ? localTasks
    : backendTasks.filter(
        (task) =>
          !searchQuery || `${task.title} ${task.description}`.toLowerCase().includes(searchQuery),
      );
  const studentsById = new Map(roster.map((student) => [student.id, student]));
  const pendingCount = tasks.reduce(
    (sum, task) =>
      sum + task.studentIds.filter((id) => !task.completedStudentIds.includes(id)).length,
    0,
  );
  const completedCount = tasks.reduce((sum, task) => sum + task.completedStudentIds.length, 0);
  const resetResourceForm = () => {
    setResourceTitle('');
    setResourceCategory('Technical');
    setResourceDescription('');
    setResourceUrl('');
    setResourceTargets([]);
    setEditing(null);
    setResourceOpen(false);
  };
  const editResource = (resource: Resource) => {
    setEditing(resource);
    setResourceTitle(resource.title);
    setResourceCategory(resource.category);
    setResourceDescription(resource.description);
    setResourceUrl(resource.url);
    setResourceTargets(resource.studentIds);
    setResourceOpen(true);
  };
  const saveResource = (event: React.FormEvent) => {
    event.preventDefault();
    if (!resourceTitle.trim() || !resourceDescription.trim() || !resourceUrl.trim()) return;
    if (!isDemo) {
      toast.error(
        'Resource sharing requires the faculty resource service, which is not configured in this environment.',
      );
      return;
    }
    const item: Resource = {
      id: editing?.id ?? uid(),
      title: resourceTitle.trim(),
      category: resourceCategory,
      description: resourceDescription.trim(),
      url: resourceUrl.trim(),
      studentIds: resourceTargets.length ? resourceTargets : roster.map((student) => student.id),
      createdAt: editing?.createdAt ?? new Date().toISOString(),
    };
    update((current) => ({
      ...current,
      resources: editing
        ? current.resources.map((candidate) => (candidate.id === item.id ? item : candidate))
        : [item, ...current.resources],
    }));
    toast.success(editing ? 'Resource updated' : 'Resource added and shared');
    resetResourceForm();
  };
  const removeResource = (resource: Resource) => {
    if (!window.confirm(`Delete “${resource.title}”? This will remove it from shared resources.`))
      return;
    update((current) => ({
      ...current,
      resources: current.resources.filter((candidate) => candidate.id !== resource.id),
    }));
    toast.success('Resource deleted');
  };
  const createTask = async (event: React.FormEvent) => {
    event.preventDefault();
    const targets = taskTargets.length ? taskTargets : roster.map((student) => student.id);
    if (!targets.length) {
      toast.error('No assigned students are available to assign this task.');
      return;
    }
    setBusy(true);
    try {
      if (isDemo) {
        const task: WorkspaceTask = {
          id: uid(),
          title: taskTitle.trim(),
          description: taskDescription.trim(),
          studentIds: targets,
          completedStudentIds: [],
          dueDate: taskDue || undefined,
          createdAt: new Date().toISOString(),
        };
        update((current) => ({ ...current, tasks: [task, ...current.tasks] }));
      } else {
        await Promise.all(
          targets.map((studentId) =>
            apiClient.post(`/faculty/students/${studentId}/assignments`, {
              title: taskTitle.trim(),
              instructions: taskDescription.trim(),
              dueDate: taskDue || undefined,
            }),
          ),
        );
        await queryClient.invalidateQueries({ queryKey: ['faculty', 'assignments'] });
      }
      setTaskTitle('');
      setTaskDescription('');
      setTaskDue('');
      setTaskTargets([]);
      toast.success(`Task assigned to ${targets.length} student${targets.length === 1 ? '' : 's'}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not create task');
    } finally {
      setBusy(false);
    }
  };
  const toggleComplete = async (task: WorkspaceTask, studentId: string) => {
    if (isDemo) {
      update((current) => ({
        ...current,
        tasks: current.tasks.map((candidate) =>
          candidate.id !== task.id
            ? candidate
            : {
                ...candidate,
                completedStudentIds: candidate.completedStudentIds.includes(studentId)
                  ? candidate.completedStudentIds.filter((id) => id !== studentId)
                  : [...candidate.completedStudentIds, studentId],
              },
        ),
      }));
      toast.success('Task completion updated');
      return;
    }
    const assignment = assignmentsQuery.data?.find((candidate) => candidate.id === task.id);
    if (!assignment || assignment.status === 'COMPLETED') return;
    try {
      await apiClient.patch(`/student/learning-assignments/${assignment.id}/complete`);
      await queryClient.invalidateQueries({ queryKey: ['faculty', 'assignments'] });
      toast.success('Task marked complete');
    } catch {
      toast.error('Could not update task completion');
    }
  };
  const exportRows = tasks.flatMap((task) =>
    task.studentIds.map((studentId) => ({
      task: task.title,
      student: studentsById.get(studentId)?.name ?? 'Student',
      rollNumber: studentsById.get(studentId)?.rollNo ?? '',
      status: task.completedStudentIds.includes(studentId) ? 'Completed' : 'Open',
      dueDate: task.dueDate ?? '',
    })),
  );
  if (!ready)
    return (
      <div className="mx-auto max-w-[1400px] space-y-6">
        <WorkspaceHeading title="Resources & Tasks" description="Share preparation materials and manage clear, deadline-based work for individual students or your assigned cohort." />
        <div className="animate-pulse rounded-2xl bg-white p-10 text-sm text-slate-500">Loading faculty resources…</div>
      </div>
    );
  return (
    <div className="mx-auto max-w-[1400px] space-y-6">
      <WorkspaceHeading
        title="Resources & Tasks"
        description="Share preparation materials and manage clear, deadline-based work for individual students or your assigned cohort."
        action={
          tab === 'tasks' ? (
            <DownloadCsv filename="faculty-tasks.csv" rows={exportRows} />
          ) : undefined
        }
        demo={isDemo}
      />
      <div className="grid gap-3 sm:grid-cols-3">
        <WorkspaceKpi
          label="Shared resources"
          value={data.resources.length}
          detail="Materials available to students"
          icon={BookOpen}
          tone="blue"
        />
        <WorkspaceKpi
          label="Open task submissions"
          value={pendingCount}
          detail="Assigned student tasks awaiting completion"
          icon={ClipboardList}
          tone="orange"
        />
        <WorkspaceKpi
          label="Completed tasks"
          value={completedCount}
          detail="Completion tracked by student"
          icon={CheckCircle2}
          tone="green"
        />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1">
          <button
            onClick={() => setTab('resources')}
            className={`rounded-lg px-4 py-2 text-sm font-semibold ${tab === 'resources' ? 'bg-[#0B1F44] text-white' : 'text-slate-600 hover:bg-slate-50'}`}
          >
            Learning resources
          </button>
          <button
            onClick={() => setTab('tasks')}
            className={`rounded-lg px-4 py-2 text-sm font-semibold ${tab === 'tasks' ? 'bg-[#0B1F44] text-white' : 'text-slate-600 hover:bg-slate-50'}`}
          >
            Assignments & tasks
          </button>
        </div>
        <div className="flex w-full gap-2 sm:w-auto">
          <label className="relative min-w-48 flex-1">
            <Search className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
            <input
              aria-label={`Search ${tab}`}
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search title or description"
              className="h-10 w-full rounded-xl border bg-white pl-9 pr-3 text-sm outline-none focus:border-orange-400"
            />
          </label>
          {tab === 'resources' ? (
            <button
              onClick={() => setResourceOpen(true)}
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#FF6500] px-3.5 text-sm font-bold text-white"
            >
              <Plus className="h-4 w-4" />
              Add resource
            </button>
          ) : null}
        </div>
      </div>
      {tab === 'resources' ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {resources.map((resource) => (
            <article key={resource.id} className={`${workspaceCard} flex flex-col p-5`}>
              <div className="flex items-start justify-between gap-2">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-50 text-orange-600">
                  <FileText className="h-5 w-5" />
                </span>
                <div className="flex gap-1">
                  <button
                    aria-label={`Edit ${resource.title}`}
                    onClick={() => editResource(resource)}
                    className="rounded-lg p-2 text-slate-500 hover:bg-orange-50 hover:text-orange-700"
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button
                    aria-label={`Delete ${resource.title}`}
                    onClick={() => removeResource(resource)}
                    className="rounded-lg p-2 text-slate-500 hover:bg-red-50 hover:text-red-700"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
              <StatusPill tone="blue">{resource.category}</StatusPill>
              <h2 className="mt-3 text-lg font-bold text-[#0B1F44]">{resource.title}</h2>
              <p className="mt-2 flex-1 text-sm leading-6 text-slate-600">{resource.description}</p>
              <div className="mt-4 flex items-center justify-between gap-2 border-t pt-3">
                <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                  <Users className="h-3.5 w-3.5" /> Shared with {resource.studentIds.length}{' '}
                  students
                </span>
                <a
                  href={resource.url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-bold text-orange-700 hover:underline"
                >
                  Open resource <Link2 className="h-3.5 w-3.5" />
                </a>
              </div>
            </article>
          ))}
          {!resources.length && (
            <div className={`${workspaceCard} md:col-span-2 xl:col-span-3`}>
              <EmptyPanel
                title="No resources match your search"
                detail="Clear the search or add a learning resource."
              />
            </div>
          )}
        </div>
      ) : (
        <>
          <section className={`${workspaceCard} p-5`}>
            <div className="mb-3">
              <h2 className="font-bold text-[#0B1F44]">Create a task</h2>
              <p className="mt-1 text-xs text-slate-500">
                Tasks are saved per student; students see them in their assignment list.
              </p>
            </div>
            <form onSubmit={createTask} className="grid gap-3 lg:grid-cols-2">
              <Field label="Task title">
                <TextInput
                  required
                  minLength={3}
                  maxLength={160}
                  value={taskTitle}
                  onChange={(event) => setTaskTitle(event.target.value)}
                  placeholder="e.g. Complete mock interview practice"
                />
              </Field>
              <Field label="Due date (optional)">
                <TextInput
                  type="date"
                  min={new Date().toISOString().slice(0, 10)}
                  value={taskDue}
                  onChange={(event) => setTaskDue(event.target.value)}
                />
              </Field>
              <Field label="Instructions">
                <TextArea
                  required
                  minLength={5}
                  maxLength={3000}
                  rows={2}
                  value={taskDescription}
                  onChange={(event) => setTaskDescription(event.target.value)}
                  placeholder="Describe the task and completion expectation."
                />
              </Field>
              <Field label="Assigned students (leave blank for everyone)">
                <select
                  multiple
                  value={taskTargets}
                  onChange={(event) =>
                    setTaskTargets(
                      Array.from(event.target.selectedOptions, (option) => option.value),
                    )
                  }
                  className="min-h-[74px] w-full rounded-xl border border-[#D9E0E9] p-2 text-xs"
                >
                  {roster.map((student) => (
                    <option key={student.id} value={student.id}>
                      {student.name} · {student.rollNo}
                    </option>
                  ))}
                </select>
              </Field>
              <div className="lg:col-span-2">
                <button
                  disabled={busy || !roster.length}
                  className="h-10 rounded-xl bg-[#FF6500] px-4 text-sm font-bold text-white disabled:opacity-50"
                >
                  {busy ? 'Assigning…' : 'Assign task'}
                </button>
              </div>
            </form>
          </section>
          {tasks.length ? (
            <div className={`${workspaceCard} overflow-hidden`}>
              <div className="border-b p-4">
                <h2 className="font-bold text-[#0B1F44]">Assigned tasks</h2>
                <p className="mt-1 text-xs text-slate-500">
                  Completion updates are connected to the student assignment record.
                </p>
              </div>
              <div className="divide-y">
                {tasks.map((task) => {
                  const done = task.completedStudentIds.length;
                  return (
                    <article key={task.id} className="p-4 sm:p-5">
                      <div className="flex flex-wrap justify-between gap-3">
                        <div>
                          <h3 className="font-bold text-[#0B1F44]">{task.title}</h3>
                          <p className="mt-1 text-sm text-slate-600">{task.description}</p>
                        </div>
                        <div className="flex items-start gap-2">
                          <StatusPill tone={done === task.studentIds.length ? 'green' : 'amber'}>
                            {done}/{task.studentIds.length} complete
                          </StatusPill>
                          {task.dueDate && (
                            <StatusPill tone="slate">
                              Due {format(new Date(`${task.dueDate}T00:00:00`), 'd MMM')}
                            </StatusPill>
                          )}
                        </div>
                      </div>
                      <div className="mt-4 flex flex-wrap gap-2">
                        {task.studentIds.map((studentId) => {
                          const student = studentsById.get(studentId);
                          const complete = task.completedStudentIds.includes(studentId);
                          return (
                            <div
                              key={studentId}
                              className="rounded-xl border border-slate-100 bg-slate-50 p-3"
                            >
                              <button
                                disabled={complete || !isDemo}
                                onClick={() => toggleComplete(task, studentId)}
                                title={student?.name}
                                className={`rounded-full border px-3 py-1.5 text-xs font-semibold ${complete ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-slate-200 bg-white text-slate-600 hover:border-orange-300'}`}
                              >
                                {student?.name ?? 'Assigned student'} · {complete ? 'Done' : 'Open'}
                              </button>
                              {task.studentSubmissions?.[studentId] && (
                                <div className="mt-2 max-w-2xl">
                                  <p className="text-[10px] font-bold uppercase tracking-wide text-emerald-700">
                                    Submitted work
                                  </p>
                                  <p className="mt-1 whitespace-pre-wrap text-xs leading-5 text-slate-700">
                                    {task.studentSubmissions[studentId]}
                                  </p>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className={workspaceCard}>
              <EmptyPanel
                title="No matching assignments"
                detail="Create a task or adjust your search."
              />
            </div>
          )}
        </>
      )}
      {resourceOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#07152B]/40 p-4"
          onMouseDown={(event) => event.target === event.currentTarget && resetResourceForm()}
        >
          <form
            onSubmit={saveResource}
            className="relative w-full max-w-xl space-y-4 rounded-2xl bg-white p-5 shadow-2xl"
          >
            <button
              type="button"
              onClick={resetResourceForm}
              className="absolute right-4 top-4 rounded-lg p-2 hover:bg-slate-100"
            >
              <X className="h-4 w-4" />
            </button>
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-orange-600">
                Student support
              </p>
              <h2 className="mt-1 text-xl font-extrabold text-[#0B1F44]">
                {editing ? 'Edit resource' : 'Share a resource'}
              </h2>
            </div>
            <Field label="Resource title">
              <TextInput
                required
                minLength={3}
                maxLength={160}
                value={resourceTitle}
                onChange={(event) => setResourceTitle(event.target.value)}
              />
            </Field>
            <Field label="Category">
              <SelectInput
                value={resourceCategory}
                onChange={(event) => setResourceCategory(event.target.value)}
              >
                <option>Technical</option>
                <option>Resume</option>
                <option>Interview preparation</option>
                <option>Aptitude</option>
                <option>Study material</option>
              </SelectInput>
            </Field>
            <Field label="Description">
              <TextArea
                required
                minLength={5}
                maxLength={1000}
                rows={3}
                value={resourceDescription}
                onChange={(event) => setResourceDescription(event.target.value)}
              />
            </Field>
            <Field label="Resource link">
              <TextInput
                required
                type="url"
                value={resourceUrl}
                onChange={(event) => setResourceUrl(event.target.value)}
                placeholder="https://…"
              />
            </Field>
            <Field label="Share with students (blank means all assigned)">
              <select
                multiple
                value={resourceTargets}
                onChange={(event) =>
                  setResourceTargets(
                    Array.from(event.target.selectedOptions, (option) => option.value),
                  )
                }
                className="min-h-24 w-full rounded-xl border border-[#D9E0E9] p-2 text-xs"
              >
                {roster.map((student) => (
                  <option key={student.id} value={student.id}>
                    {student.name} · {student.rollNo}
                  </option>
                ))}
              </select>
            </Field>
            <button className="h-10 w-full rounded-xl bg-[#FF6500] text-sm font-bold text-white">
              {editing ? 'Save resource' : 'Add and share'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
