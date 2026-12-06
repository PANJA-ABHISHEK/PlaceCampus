"use client";

import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Archive, BookOpen, Pencil, Plus, Save, X } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import type { LearningCategory, LearningResource } from "@/features/preparation/hooks/use-learning-resources";

type ManagedResource = Omit<LearningResource, "progress" | "relevanceScore" | "recommendationReason"> & { active: boolean; managedByStaff: boolean };
type ManagedProgress = { id: string; studentId: string; resource: ManagedResource; status: "SAVED" | "IN_PROGRESS" | "COMPLETED"; driveId?: string; updatedAt: string };
const CATEGORY_OPTIONS: Array<{ value: LearningCategory; label: string }> = [
  { value: "TUTORIALS_COURSES", label: "Tutorials & Courses" }, { value: "DSA_PRACTICE", label: "DSA Practice" },
  { value: "SYSTEM_DESIGN", label: "System Design" }, { value: "CORE_CS", label: "Core CS Fundamentals" },
  { value: "APTITUDE", label: "Aptitude & Reasoning" }, { value: "PRACTICAL_DEVELOPMENT", label: "Practical Development" },
  { value: "COMPANY_SPECIFIC", label: "Company-Specific Preparation" },
];
const blank = { title: "", category: "TUTORIALS_COURSES" as LearningCategory, skill: "", difficulty: "BEGINNER", estimatedMinutes: "60", provider: "", description: "", url: "", skillKeywords: "" };

export function LearningResourceAdmin() {
  const client = useQueryClient();
  const [draft, setDraft] = React.useState(blank);
  const [editing, setEditing] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState("");
  const { data, isLoading, isError } = useQuery({ queryKey: ["placement", "learning-resources"], queryFn: () => apiClient.get<ManagedResource[]>("/placement/preparation/resources") });
  const progressQuery = useQuery({ queryKey: ["placement", "learning-resources", "progress"], queryFn: () => apiClient.get<{ items: ManagedProgress[]; pagination: { total: number } }>("/placement/preparation/resources/progress?pageSize=25") });
  const analyticsQuery = useQuery({ queryKey: ["placement", "learning-resources", "analytics"], queryFn: () => apiClient.get<Record<string, { saved: number; inProgress: number; completed: number; total: number }>>("/placement/preparation/resources/analytics") });
  const save = useMutation({
    mutationFn: () => {
      const payload = { ...draft, estimatedMinutes: Number(draft.estimatedMinutes), skillKeywords: draft.skillKeywords.split(",").map((value) => value.trim()).filter(Boolean) };
      return editing ? apiClient.patch(`/placement/preparation/resources/${encodeURIComponent(editing)}`, payload) : apiClient.post("/placement/preparation/resources", payload);
    },
    onSuccess: () => { client.invalidateQueries({ queryKey: ["placement", "learning-resources"] }); setDraft(blank); setEditing(null); setNotice("Learning resource saved."); },
    onError: () => setNotice("We couldn't save this resource. Check the details and approved HTTPS provider URL."),
  });
  const archive = useMutation({
    mutationFn: (slug: string) => apiClient.delete(`/placement/preparation/resources/${encodeURIComponent(slug)}`),
    onSuccess: () => { client.invalidateQueries({ queryKey: ["placement", "learning-resources"] }); setNotice("Resource archived and hidden from students."); },
    onError: () => setNotice("The resource could not be archived."),
  });
  const restore = useMutation({
    mutationFn: (slug: string) => apiClient.patch(`/placement/preparation/resources/${encodeURIComponent(slug)}`, { active: true }),
    onSuccess: () => { client.invalidateQueries({ queryKey: ["placement", "learning-resources"] }); setNotice("Resource restored to the student catalog."); },
    onError: () => setNotice("The resource could not be restored."),
  });
  const beginEdit = (resource: ManagedResource) => {
    setEditing(resource.slug);
    setDraft({ title: resource.title, category: resource.category, skill: resource.skill, difficulty: resource.difficulty, estimatedMinutes: String(resource.estimatedMinutes), provider: resource.provider, description: resource.description, url: resource.url, skillKeywords: resource.skillKeywords.join(", ") });
    document.getElementById("learning-resource-form")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  const field = (label: string, key: keyof typeof blank, type = "text") => <label className="grid gap-1 text-xs font-semibold text-slate-700">{label}<input required value={draft[key]} type={type} onChange={(event) => setDraft((current) => ({ ...current, [key]: event.target.value }))} className="h-10 rounded-lg border border-slate-200 px-3 text-sm font-normal outline-none focus:border-orange-400" /></label>;

  return <div className="mx-auto max-w-[1200px] space-y-6">
    <header><p className="text-xs font-bold uppercase tracking-[0.15em] text-orange-600">Preparation library</p><h1 className="mt-1 text-2xl font-extrabold text-[#10264A]">Learning resources</h1><p className="mt-2 max-w-3xl text-sm text-slate-600">Manage links shown to students. Only add materials with a known publisher and a validated HTTPS URL. Company requirements are sourced separately from published placement drives.</p></header>
    <form id="learning-resource-form" className="scroll-mt-24 space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm" onSubmit={(event) => { event.preventDefault(); save.mutate(); }}>
      <div className="flex items-center justify-between"><h2 className="font-bold text-[#10264A]">{editing ? "Edit resource" : "Add a resource"}</h2>{editing && <button type="button" onClick={() => { setEditing(null); setDraft(blank); }} className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500"><X className="h-4 w-4"/>Cancel edit</button>}</div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{field("Title", "title")}
        <label className="grid gap-1 text-xs font-semibold text-slate-700">Category<select value={draft.category} onChange={(event) => setDraft((current) => ({ ...current, category: event.target.value as LearningCategory }))} className="h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm font-normal">{CATEGORY_OPTIONS.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select></label>
        {field("Associated skill", "skill")}
        <label className="grid gap-1 text-xs font-semibold text-slate-700">Difficulty<select value={draft.difficulty} onChange={(event) => setDraft((current) => ({ ...current, difficulty: event.target.value }))} className="h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm font-normal"><option value="BEGINNER">Beginner</option><option value="INTERMEDIATE">Intermediate</option><option value="ADVANCED">Advanced</option></select></label>
        {field("Estimated minutes", "estimatedMinutes", "number")}{field("Provider", "provider")}{field("HTTPS resource URL", "url", "url")}{field("Skill keywords (comma separated)", "skillKeywords")}
        <label className="grid gap-1 text-xs font-semibold text-slate-700 sm:col-span-2 lg:col-span-3">Description<textarea required minLength={10} maxLength={600} rows={3} value={draft.description} onChange={(event) => setDraft((current) => ({ ...current, description: event.target.value }))} className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-normal outline-none focus:border-orange-400" /></label>
      </div>
      {notice && <p role="status" className="text-sm text-slate-600">{notice}</p>}
      <button disabled={save.isPending} className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#FF6500] px-4 text-sm font-bold text-white hover:bg-orange-700 disabled:opacity-50">{editing ? <Save className="h-4 w-4"/> : <Plus className="h-4 w-4"/>}{save.isPending ? "Saving…" : editing ? "Save changes" : "Add resource"}</button>
    </form>
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"><div className="border-b border-slate-100 p-4"><h2 className="font-bold text-[#10264A]">Catalog ({data?.length ?? 0})</h2></div>{isLoading ? <p className="p-6 text-sm text-slate-500">Loading resources…</p> : isError ? <p className="p-6 text-sm text-red-700">The catalog could not be loaded.</p> : !data?.length ? <p className="p-6 text-sm text-slate-500">No resources yet.</p> : <div className="divide-y divide-slate-100">{data.map((resource) => { const usage = analyticsQuery.data?.[resource.id]; return <article key={resource.slug} className="flex flex-wrap items-center justify-between gap-3 p-4"><div className="flex min-w-0 items-start gap-3"><BookOpen className="mt-1 h-4 w-4 shrink-0 text-orange-600"/><div className="min-w-0"><h3 className="truncate text-sm font-bold text-[#10264A]">{resource.title}</h3><p className="mt-1 text-xs text-slate-500">{resource.provider} · {resource.skill} · {resource.active ? "Visible to students" : "Archived"}{resource.managedByStaff ? " · Staff managed" : " · Curated catalog"}</p><p className="mt-1 text-xs text-slate-500">Usage: {usage?.total ?? 0} tracked · {usage?.completed ?? 0} self-reported complete</p><a href={resource.url} target="_blank" rel="noopener noreferrer" className="mt-1 block max-w-[500px] truncate text-xs text-blue-700 hover:underline">{resource.url}</a></div></div><div className="flex gap-2"><button type="button" onClick={() => beginEdit(resource)} className="inline-flex h-9 items-center gap-1 rounded-lg border border-slate-200 px-3 text-xs font-semibold"><Pencil className="h-3.5 w-3.5"/>Edit</button>{resource.active ? <button type="button" disabled={archive.isPending} onClick={() => { if (window.confirm(`Archive “${resource.title}”?`)) archive.mutate(resource.slug); }} className="inline-flex h-9 items-center gap-1 rounded-lg border border-slate-200 px-3 text-xs font-semibold text-rose-700"><Archive className="h-3.5 w-3.5"/>Archive</button> : <button type="button" disabled={restore.isPending} onClick={() => restore.mutate(resource.slug)} className="inline-flex h-9 items-center gap-1 rounded-lg border border-emerald-200 px-3 text-xs font-semibold text-emerald-700">Restore</button>}</div></article>; })}</div>}</section>
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"><div className="border-b border-slate-100 p-4"><h2 className="font-bold text-[#10264A]">Student learning activity</h2><p className="mt-1 text-xs text-slate-500">{progressQuery.data?.pagination.total ?? 0} persisted save, in-progress or self-reported completion records</p></div>{progressQuery.isError ? <p className="p-4 text-sm text-slate-500">Learning activity is unavailable.</p> : !progressQuery.data?.items.length ? <p className="p-4 text-sm text-slate-500">No student activity has been recorded yet.</p> : <div className="divide-y divide-slate-100">{progressQuery.data.items.map((entry) => <div key={entry.id} className="grid gap-1 p-4 text-sm sm:grid-cols-[minmax(0,1fr)_160px_150px]"><span className="font-semibold text-[#10264A]">{entry.resource.title}<span className="ml-2 font-normal text-slate-500">· {entry.resource.provider}</span></span><span className="text-xs text-slate-600">Student {entry.studentId.slice(-8)}</span><span className="text-xs font-semibold text-slate-600">{entry.status === "COMPLETED" ? "Self-reported complete" : entry.status === "IN_PROGRESS" ? "In progress" : "Saved"}</span></div>)}</div>}</section>
  </div>;
}
