'use client';

import * as React from 'react';
import { format } from 'date-fns';
import { Megaphone, Plus, Search, Send, Trash2, Users } from 'lucide-react';
import { toast } from 'sonner';
import { apiClient } from '@/lib/api-client';
import { useFacultyAssessmentTargets } from '@/features/assessments/hooks/use-faculty-assessments';
import {
  useFacultyWorkspace,
  uid,
  type Announcement,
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

export default function FacultyAnnouncementsPage() {
  const { data, ready, isDemo, update } = useFacultyWorkspace();
  const assignedStudentsQuery = useFacultyAssessmentTargets();
  const [search, setSearch] = React.useState('');
  const [showForm, setShowForm] = React.useState(false);
  const [editId, setEditId] = React.useState<string | null>(null);
  const [title, setTitle] = React.useState('');
  const [body, setBody] = React.useState('');
  const [priority, setPriority] = React.useState<Announcement['priority']>('NORMAL');
  const [scheduledAt, setScheduledAt] = React.useState('');
  const [minimumScheduleTime, setMinimumScheduleTime] = React.useState('');
  const [targetIds, setTargetIds] = React.useState<string[]>([]);
  React.useEffect(() => {
    const timer = window.setTimeout(
      () => setMinimumScheduleTime(new Date(Date.now() + 60_000).toISOString().slice(0, 16)),
      0,
    );
    return () => window.clearTimeout(timer);
  }, []);
  const assignedStudents = assignedStudentsQuery.data ?? [];
  const allIds = assignedStudents.map((student) => student.id);
  const published = data.announcements.filter((item) => item.status === 'PUBLISHED').length;
  const scheduled = data.announcements.filter((item) => item.status === 'SCHEDULED').length;
  const drafts = data.announcements.filter((item) => item.status === 'DRAFT').length;
  const visible = data.announcements
    .filter(
      (item) =>
        !search ||
        `${item.title} ${item.body} ${item.priority}`.toLowerCase().includes(search.toLowerCase()),
    )
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const reset = () => {
    setShowForm(false);
    setEditId(null);
    setTitle('');
    setBody('');
    setPriority('NORMAL');
    setScheduledAt('');
    setTargetIds([]);
  };
  const startEdit = (item: Announcement) => {
    setEditId(item.id);
    setTitle(item.title);
    setBody(item.body);
    setPriority(item.priority);
    setScheduledAt(item.scheduledAt?.slice(0, 16) ?? '');
    setTargetIds(item.studentIds.filter((studentId) => allIds.includes(studentId)));
    setShowForm(true);
  };
  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!isDemo) {
      toast.error('Announcement service is not configured on this server.');
      return;
    }
    const status: Announcement['status'] = scheduledAt ? 'SCHEDULED' : 'DRAFT';
    if (scheduledAt && new Date(scheduledAt) <= new Date()) {
      toast.error('Choose a future publication time.');
      return;
    }
    const existing = data.announcements.find((item) => item.id === editId);
    const item: Announcement = {
      id: existing?.id ?? uid(),
      title: title.trim(),
      body: body.trim(),
      priority,
      status,
      scheduledAt: scheduledAt ? new Date(scheduledAt).toISOString() : undefined,
      publishedAt: existing?.publishedAt,
      createdAt: existing?.createdAt ?? new Date().toISOString(),
      studentIds: targetIds.length ? targetIds : allIds,
      readStudentIds: existing?.readStudentIds ?? [],
    };
    update((current) => ({
      ...current,
      announcements: editId
        ? current.announcements.map((candidate) => (candidate.id === editId ? item : candidate))
        : [item, ...current.announcements],
    }));
    toast.success(
      editId ? 'Announcement updated' : scheduledAt ? 'Announcement scheduled' : 'Draft saved',
    );
    reset();
  };
  const togglePublish = async (item: Announcement) => {
    if (!isDemo) {
      toast.error('Announcement service is not configured on this server.');
      return;
    }
    const nextStatus: Announcement['status'] = item.status === 'PUBLISHED' ? 'DRAFT' : 'PUBLISHED';
    const publicationVersion = (item.publicationVersion ?? 0) + 1;
    if (nextStatus === 'PUBLISHED') {
      const matchingTargets = item.studentIds.filter((studentId) => allIds.includes(studentId));
      const studentIds = matchingTargets.length === item.studentIds.length ? matchingTargets : matchingTargets.length ? matchingTargets : undefined;
      try {
        await apiClient.post('/faculty/announcements/publish', {
          announcementId: item.id,
          title: item.title,
          body: item.body,
          priority: item.priority,
          publicationVersion,
          ...(studentIds?.length ? { studentIds } : {}),
        });
      } catch (error: any) {
        toast.error('Announcement was not sent', { description: error.message ?? 'Could not notify your assigned students.' });
        return;
      }
    }
    update((current) => ({
      ...current,
      announcements: current.announcements.map((candidate) =>
        candidate.id === item.id
          ? {
              ...candidate,
              status: nextStatus,
              publishedAt:
                nextStatus === 'PUBLISHED' ? new Date().toISOString() : candidate.publishedAt,
              publicationVersion: nextStatus === 'PUBLISHED' ? publicationVersion : candidate.publicationVersion,
              scheduledAt: undefined,
            }
          : candidate,
      ),
    }));
    toast.success(
      nextStatus === 'PUBLISHED' ? 'Announcement published' : 'Announcement unpublished',
    );
  };
  const remove = (item: Announcement) => {
    if (!window.confirm(`Delete announcement “${item.title}”?`)) return;
    update((current) => ({
      ...current,
      announcements: current.announcements.filter((candidate) => candidate.id !== item.id),
    }));
    toast.success('Announcement deleted');
  };
  if (!ready)
    return (
      <div className="mx-auto max-w-[1200px] space-y-6">
        <WorkspaceHeading title="Announcements" description="Share cohort updates, publish now or save a draft for later." />
        <div className="animate-pulse rounded-2xl bg-white p-10 text-sm text-slate-500">Loading announcements…</div>
      </div>
    );
  return (
    <div className="mx-auto max-w-[1200px] space-y-6">
      <WorkspaceHeading
        title="Announcements"
        description="Share cohort updates, publish now or save a draft for later. Read counts are based on the demo message receipts."
        action={
          <button
            onClick={() => setShowForm(true)}
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#FF6500] px-4 text-sm font-bold text-white"
          >
            <Plus className="h-4 w-4" />
            New announcement
          </button>
        }
        demo={isDemo}
      />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <WorkspaceKpi
          label="Total announcements"
          value={data.announcements.length}
          detail="Drafts and published updates"
          icon={Megaphone}
          tone="blue"
        />
        <WorkspaceKpi
          label="Published"
          value={published}
          detail="Visible to target students"
          icon={Send}
          tone="green"
        />
        <WorkspaceKpi
          label="Scheduled"
          value={scheduled}
          detail="Waiting for publication"
          icon={Users}
          tone="orange"
        />
        <WorkspaceKpi label="Drafts" value={drafts} detail="Not yet published" icon={Megaphone} />
      </div>
      <label className="relative block max-w-lg">
        <Search className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
        <input
          aria-label="Search announcements"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search announcements"
          className="h-10 w-full rounded-xl border bg-white pl-9 pr-3 text-sm outline-none focus:border-orange-400"
        />
      </label>
      {visible.length ? (
        <div className="space-y-3">
          {visible.map((item) => (
            <article key={item.id} className={`${workspaceCard} p-5`}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusPill
                      tone={
                        item.status === 'PUBLISHED'
                          ? 'green'
                          : item.status === 'SCHEDULED'
                            ? 'blue'
                            : 'slate'
                      }
                    >
                      {item.status}
                    </StatusPill>
                    <StatusPill
                      tone={
                        item.priority === 'URGENT'
                          ? 'red'
                          : item.priority === 'IMPORTANT'
                            ? 'amber'
                            : 'slate'
                      }
                    >
                      {item.priority}
                    </StatusPill>
                  </div>
                  <h2 className="mt-2 text-lg font-bold text-[#0B1F44]">{item.title}</h2>
                  <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-600">
                    {item.body}
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => startEdit(item)}
                    className="h-9 rounded-lg border px-3 text-sm font-semibold hover:border-orange-300"
                  >
                    Edit
                  </button>
                  <button
                    onClick={() => remove(item)}
                    aria-label={`Delete ${item.title}`}
                    className="h-9 rounded-lg border border-rose-200 px-3 text-sm text-rose-700 hover:bg-rose-50"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                  <button
                    onClick={() => togglePublish(item)}
                    className="h-9 rounded-lg bg-[#0B1F44] px-3 text-sm font-semibold text-white hover:bg-[#16315C]"
                  >
                    {item.status === 'PUBLISHED' ? 'Unpublish' : 'Publish now'}
                  </button>
                </div>
              </div>
              <div className="mt-4 flex flex-wrap gap-x-5 gap-y-1 border-t pt-3 text-xs text-slate-500">
                <span>
                  {item.status === 'PUBLISHED' && item.publishedAt
                    ? `Published ${format(new Date(item.publishedAt), 'd MMM yyyy, h:mm a')}`
                    : `Created ${format(new Date(item.createdAt), 'd MMM yyyy')}`}
                </span>
                {item.status === 'SCHEDULED' && item.scheduledAt && (
                  <span>Scheduled {format(new Date(item.scheduledAt), 'd MMM yyyy, h:mm a')}</span>
                )}
                <span>{item.studentIds.length} recipients</span>
                {item.status === 'PUBLISHED' && (
                  <span>
                    {item.readStudentIds.length}/{item.studentIds.length} read
                  </span>
                )}
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className={workspaceCard}>
          <EmptyPanel
            title="No announcements match your search"
            detail="Try a different query or create an announcement."
          />
        </div>
      )}
      {showForm && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#07152B]/40 p-4"
          onMouseDown={(event) => event.target === event.currentTarget && reset()}
        >
          <form
            onSubmit={submit}
            className="relative max-h-[94vh] w-full max-w-2xl space-y-4 overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl"
          >
            <button
              type="button"
              onClick={reset}
              className="absolute right-4 top-4 rounded-lg border px-3 py-1.5 text-xs"
            >
              Close
            </button>
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-orange-600">
                Faculty communication
              </p>
              <h2 className="mt-1 text-xl font-extrabold text-[#0B1F44]">
                {editId ? 'Edit announcement' : 'Create announcement'}
              </h2>
            </div>
            <Field label="Title">
              <TextInput
                required
                minLength={4}
                maxLength={150}
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder="Announcement headline"
              />
            </Field>
            <Field label="Description">
              <TextArea
                required
                minLength={10}
                maxLength={4000}
                rows={5}
                value={body}
                onChange={(event) => setBody(event.target.value)}
                placeholder="Provide the important details for students."
              />
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Priority">
                <SelectInput
                  value={priority}
                  onChange={(event) => setPriority(event.target.value as Announcement['priority'])}
                >
                  <option value="NORMAL">Normal</option>
                  <option value="IMPORTANT">Important</option>
                  <option value="URGENT">Urgent</option>
                </SelectInput>
              </Field>
              <Field label="Schedule for (leave blank to save draft)">
                <TextInput
                  type="datetime-local"
                  min={minimumScheduleTime}
                  value={scheduledAt}
                  onChange={(event) => setScheduledAt(event.target.value)}
                />
              </Field>
            </div>
            <Field label="Target students (blank means everyone)">
              <select
                multiple
                value={targetIds}
                onChange={(event) =>
                  setTargetIds(Array.from(event.target.selectedOptions, (option) => option.value))
                }
                className="min-h-28 w-full rounded-xl border border-[#D9E0E9] p-2 text-xs"
              >
              {assignedStudents.map((student) => (
                  <option key={student.id} value={student.id}>
                    {student.name} · {student.registrationNumber}
                  </option>
                ))}
              </select>
            </Field>
            <button className="h-10 w-full rounded-xl bg-[#FF6500] text-sm font-bold text-white">
              {scheduledAt ? 'Schedule announcement' : 'Save as draft'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
