"use client";

import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Archive, BookOpen, BookOpenCheck, Check, Clock3, ExternalLink, Filter, GraduationCap, LibraryBig, LoaderCircle, Pencil, Plus, Search, Save, Sparkles, X } from "lucide-react";
import { apiClient } from "@/lib/api-client";
import type { LearningCategory, LearningResource } from "@/features/preparation/hooks/use-learning-resources";

type ManagedResource = Omit<LearningResource, "progress" | "relevanceScore" | "recommendationReason"> & { active: boolean; managedByStaff: boolean };
type ManagedProgress = { id: string; studentId: string; resource: ManagedResource; status: "SAVED" | "IN_PROGRESS" | "COMPLETED"; driveId?: string; updatedAt: string };
type Difficulty = ManagedResource["difficulty"];
const CATEGORY_OPTIONS: Array<{ value: LearningCategory; label: string }> = [
  { value: "TUTORIALS_COURSES", label: "Tutorials & Courses" }, { value: "DSA_PRACTICE", label: "DSA Practice" },
  { value: "SYSTEM_DESIGN", label: "System Design" }, { value: "CORE_CS", label: "Core CS Fundamentals" },
  { value: "APTITUDE", label: "Aptitude & Reasoning" }, { value: "PRACTICAL_DEVELOPMENT", label: "Practical Development" },
  { value: "COMPANY_SPECIFIC", label: "Company-Specific Preparation" },
];
const DIFFICULTIES: Array<{ value: Difficulty | "ALL"; label: string }> = [
  { value: "ALL", label: "All difficulties" }, { value: "BEGINNER", label: "Beginner" },
  { value: "INTERMEDIATE", label: "Intermediate" }, { value: "ADVANCED", label: "Advanced" },
];
const blank = { title: "", category: "TUTORIALS_COURSES" as LearningCategory, skill: "", difficulty: "BEGINNER", estimatedMinutes: "60", provider: "", description: "", url: "", skillKeywords: "" };
const categoryLabel = (category: LearningCategory) => CATEGORY_OPTIONS.find((item) => item.value === category)?.label ?? category;
const control = "h-11 w-full rounded-xl border border-[#DCE2EA] bg-white px-3.5 text-sm text-[#142D4E] outline-none transition placeholder:text-slate-400 hover:border-slate-300 focus:border-[#F47721] focus:ring-4 focus:ring-[#F47721]/10";
const labelClass = "grid min-w-0 gap-1.5 text-xs font-semibold text-[#34445D]";

export function LearningResourceAdmin() {
  const client = useQueryClient();
  const [draft, setDraft] = React.useState(blank);
  const [editing, setEditing] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState("");
  const [search, setSearch] = React.useState("");
  const [categoryFilter, setCategoryFilter] = React.useState<LearningCategory | "ALL">("ALL");
  const [difficultyFilter, setDifficultyFilter] = React.useState<Difficulty | "ALL">("ALL");
  const { data, isLoading, isError } = useQuery({ queryKey: ["placement", "learning-resources"], queryFn: () => apiClient.get<ManagedResource[]>("/placement/preparation/resources") });
  const progressQuery = useQuery({ queryKey: ["placement", "learning-resources", "progress"], queryFn: () => apiClient.get<{ items: ManagedProgress[]; pagination: { total: number } }>("/placement/preparation/resources/progress?pageSize=25") });
  const analyticsQuery = useQuery({ queryKey: ["placement", "learning-resources", "analytics"], queryFn: () => apiClient.get<Record<string, { saved: number; inProgress: number; completed: number; total: number }>>("/placement/preparation/resources/analytics") });

  const save = useMutation({
    mutationFn: () => {
      const payload = { ...draft, estimatedMinutes: Number(draft.estimatedMinutes), skillKeywords: draft.skillKeywords.split(",").map((value) => value.trim()).filter(Boolean) };
      return editing ? apiClient.patch(`/placement/preparation/resources/${encodeURIComponent(editing)}`, payload) : apiClient.post("/placement/preparation/resources", payload);
    },
    onSuccess: () => { client.invalidateQueries({ queryKey: ["placement", "learning-resources"] }); setDraft(blank); setEditing(null); setNotice("Learning resource saved."); },
    onError: () => setNotice("We couldn't save this resource. Check the required fields and approved HTTPS provider URL."),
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

  const publishedCount = (data ?? []).filter((resource) => resource.active).length;
  const filteredResources = (data ?? []).filter((resource) => {
    const query = search.trim().toLocaleLowerCase();
    const matchesSearch = !query || [resource.title, resource.provider, resource.skill, resource.description, ...resource.skillKeywords].some((value) => value.toLocaleLowerCase().includes(query));
    return matchesSearch && (categoryFilter === "ALL" || resource.category === categoryFilter) && (difficultyFilter === "ALL" || resource.difficulty === difficultyFilter);
  });
  const beginEdit = (resource: ManagedResource) => {
    setEditing(resource.slug);
    setDraft({ title: resource.title, category: resource.category, skill: resource.skill, difficulty: resource.difficulty, estimatedMinutes: String(resource.estimatedMinutes), provider: resource.provider, description: resource.description, url: resource.url, skillKeywords: resource.skillKeywords.join(", ") });
    document.getElementById("learning-resource-form")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  const resetForm = () => { setEditing(null); setDraft(blank); setNotice(""); };
  const textField = (label: string, key: keyof typeof blank, placeholder: string, options: { type?: string; min?: string; max?: string } = {}) => <label className={labelClass}>
    <span>{label}<span className="ml-1 text-[#E25D19]" aria-label="required">*</span></span>
    <input required value={draft[key]} type={options.type ?? "text"} min={options.min} max={options.max} placeholder={placeholder} onChange={(event) => setDraft((current) => ({ ...current, [key]: event.target.value }))} className={control} />
  </label>;

  return <div className="space-y-6 pb-8">
    <header className="relative isolate overflow-hidden rounded-[26px] border border-[#F1D9C8] bg-[linear-gradient(112deg,#FFFEFC_0%,#FFF9F3_58%,#FFEBDD_100%)] px-5 py-6 shadow-[0_8px_28px_-20px_rgba(20,45,78,0.3)] sm:px-7 sm:py-7 lg:px-8">
      <div aria-hidden="true" className="pointer-events-none absolute -right-14 -top-20 -z-10 h-64 w-64 rounded-full border border-[#F47721]/10 sm:h-80 sm:w-80" />
      <div aria-hidden="true" className="pointer-events-none absolute right-20 top-8 -z-10 h-32 w-32 rounded-full bg-[#F47721]/[0.06] blur-2xl" />
      <div className="relative flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-start gap-4">
          <span className="mt-1 flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-[#F47721]/15 bg-white/90 text-[#F47721] shadow-sm sm:h-14 sm:w-14"><BookOpen className="h-6 w-6 sm:h-7 sm:w-7" aria-hidden="true" /></span>
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#D95D17] sm:text-[11px]">Preparation library</p>
            <h1 className="mt-1 text-[27px] font-extrabold leading-tight tracking-[-0.035em] text-[#142D4E] sm:text-3xl">Learning <span className="text-[#F47721]">Resources</span></h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-[#64748B] sm:text-[15px]">Manage and publish verified preparation resources for students. Only add materials from a known publisher with a validated HTTPS URL. Company requirements remain sourced separately from published placement drives.</p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-3 rounded-2xl border border-white/80 bg-white/75 px-4 py-3 shadow-sm backdrop-blur sm:min-w-[205px]">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#FFF2E9] text-[#F47721]"><LibraryBig className="h-5 w-5" aria-hidden="true" /></span>
          <div><p className="text-2xl font-extrabold leading-none text-[#142D4E]">{isLoading ? "—" : publishedCount}</p><p className="mt-1 text-xs font-medium text-[#64748B]">Published resources</p></div>
        </div>
      </div>
      <div aria-hidden="true" className="pointer-events-none absolute bottom-0 right-0 hidden items-end gap-1 opacity-[0.13] sm:flex">
        <span className="h-12 w-5 rounded-t-md bg-[#F47721]"/><span className="h-16 w-5 rounded-t-md bg-[#142D4E]"/><span className="h-10 w-5 rounded-t-md bg-[#E9A06D]"/><BookOpenCheck className="mb-2 mr-8 ml-3 h-8 w-8 text-[#142D4E]"/>
      </div>
    </header>

    <form id="learning-resource-form" className="scroll-mt-24 space-y-5 rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-[0_2px_12px_rgba(20,45,78,0.045)] sm:p-6 lg:p-7" onSubmit={(event) => { event.preventDefault(); setNotice(""); save.mutate(); }}>
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FFF2E9] text-[#F47721]"><GraduationCap className="h-5 w-5" aria-hidden="true" /></span>
          <div><h2 className="text-base font-bold text-[#142D4E]">{editing ? "Edit resource" : "Add a resource"}</h2><p className="mt-1 text-sm text-slate-500">Share trusted materials students can use in their preparation.</p></div>
        </div>
        {editing && <button type="button" onClick={resetForm} className="inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-sm font-semibold text-slate-500 transition hover:bg-slate-50 hover:text-[#142D4E]"><X className="h-4 w-4"/>Cancel edit</button>}
      </div>

      <div className="grid grid-cols-1 gap-x-4 gap-y-4 md:grid-cols-2 xl:grid-cols-3">
        {textField("Title", "title", "e.g. Data Structures and Algorithms")}
        <label className={labelClass}><span>Category<span className="ml-1 text-[#E25D19]" aria-label="required">*</span></span><select required value={draft.category} onChange={(event) => setDraft((current) => ({ ...current, category: event.target.value as LearningCategory }))} className={control}>{CATEGORY_OPTIONS.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select></label>
        {textField("Associated skill", "skill", "e.g. Java, System Design")}
        <label className={labelClass}><span>Difficulty<span className="ml-1 text-[#E25D19]" aria-label="required">*</span></span><select required value={draft.difficulty} onChange={(event) => setDraft((current) => ({ ...current, difficulty: event.target.value }))} className={control}><option value="BEGINNER">Beginner</option><option value="INTERMEDIATE">Intermediate</option><option value="ADVANCED">Advanced</option></select></label>
        {textField("Estimated minutes", "estimatedMinutes", "60", { type: "number", min: "1", max: "10000" })}
        {textField("Provider", "provider", "e.g. NPTEL, Microsoft Learn")}
        <label className={labelClass}><span>HTTPS resource URL<span className="ml-1 text-[#E25D19]" aria-label="required">*</span></span><input required type="url" pattern="https://.+" title="Enter a valid HTTPS URL" value={draft.url} placeholder="https://example.com/course" onChange={(event) => setDraft((current) => ({ ...current, url: event.target.value }))} className={control} /><span className="text-[11px] font-normal leading-relaxed text-slate-500">Use a secure link from the original publisher.</span></label>
        {textField("Skill keywords (comma separated)", "skillKeywords", "Python, algorithms, problem solving")}
        <label className={`${labelClass} md:col-span-2 xl:col-span-3`}><span>Description<span className="ml-1 text-[#E25D19]" aria-label="required">*</span></span><textarea required minLength={10} maxLength={600} rows={4} value={draft.description} placeholder="Describe what students will learn and who this resource is for." onChange={(event) => setDraft((current) => ({ ...current, description: event.target.value }))} className="min-h-28 w-full rounded-xl border border-[#DCE2EA] bg-white px-3.5 py-3 text-sm leading-6 text-[#142D4E] outline-none transition placeholder:text-slate-400 hover:border-slate-300 focus:border-[#F47721] focus:ring-4 focus:ring-[#F47721]/10" /></label>
      </div>
      {notice && <p role={save.isError ? "alert" : "status"} className={`rounded-xl px-3.5 py-3 text-sm ${save.isError ? "border border-rose-200 bg-rose-50 text-rose-700" : "border border-emerald-200 bg-emerald-50 text-emerald-800"}`}>{notice}</p>}
      <div className="flex flex-wrap items-center gap-3 border-t border-slate-100 pt-4">
        <button disabled={save.isPending} className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#F47721] px-5 text-sm font-bold text-white shadow-sm transition hover:-translate-y-0.5 hover:bg-[#E86713] active:translate-y-0 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-orange-200 disabled:cursor-not-allowed disabled:opacity-60">{save.isPending ? <LoaderCircle className="h-4 w-4 animate-spin"/> : editing ? <Save className="h-4 w-4"/> : <Plus className="h-4 w-4"/>}{save.isPending ? "Saving…" : editing ? "Save changes" : "Add resource"}</button>
        <span className="text-xs text-slate-500">Required fields are marked with <span className="font-bold text-[#E25D19]">*</span>.</span>
      </div>
    </form>

    <section className="overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-[0_2px_12px_rgba(20,45,78,0.045)]" aria-labelledby="resource-catalog-heading">
      <div className="flex flex-col gap-4 border-b border-slate-100 p-5 sm:p-6 lg:flex-row lg:items-end lg:justify-between">
        <div><div className="flex flex-wrap items-center gap-2"><h2 id="resource-catalog-heading" className="text-lg font-bold text-[#142D4E]">Resource Catalog</h2><span className="rounded-full bg-[#FFF2E9] px-2.5 py-1 text-xs font-bold text-[#D95D17]">{isLoading ? "…" : data?.length ?? 0} total</span></div><p className="mt-1 text-sm text-slate-500">Search and filter the resources available in your catalog.</p></div>
        <div className="grid gap-2 sm:grid-cols-3 lg:w-auto lg:min-w-[620px]">
          <label className="relative sm:col-span-1"><span className="sr-only">Search resource catalog</span><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"/><input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search title, skill, provider" className={`${control} pl-9`}/></label>
          <label><span className="sr-only">Filter by category</span><select aria-label="Filter by category" value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value as LearningCategory | "ALL")} className={control}><option value="ALL">All categories</option>{CATEGORY_OPTIONS.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select></label>
          <label><span className="sr-only">Filter by difficulty</span><select aria-label="Filter by difficulty" value={difficultyFilter} onChange={(event) => setDifficultyFilter(event.target.value as Difficulty | "ALL")} className={control}>{DIFFICULTIES.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select></label>
        </div>
      </div>
      {isLoading ? <div className="p-8 text-center text-sm text-slate-500">Loading resources…</div> : isError ? <div className="flex items-center gap-2 p-8 text-sm text-rose-700"><Filter className="h-4 w-4"/>The catalog could not be loaded. Refresh to try again.</div> : filteredResources.length === 0 ? <div className="p-10 text-center"><BookOpen className="mx-auto h-7 w-7 text-slate-300"/><p className="mt-3 font-semibold text-[#142D4E]">{data?.length ? "No matching resources" : "No resources yet"}</p><p className="mt-1 text-sm text-slate-500">{data?.length ? "Adjust your search or filters." : "Add a verified resource to start your student catalog."}</p></div> : <div className="grid gap-4 p-4 sm:p-5 xl:grid-cols-2">
        {filteredResources.map((resource) => {
          const usage = analyticsQuery.data?.[resource.id];
          return <article key={resource.slug} className="flex min-w-0 flex-col rounded-2xl border border-slate-200 bg-white p-4 transition hover:border-orange-200 hover:shadow-[0_8px_24px_-18px_rgba(20,45,78,0.35)] sm:p-5">
            <div className="flex items-start justify-between gap-3"><div className="flex min-w-0 flex-wrap gap-2"><span className="rounded-full bg-[#FFF2E9] px-2.5 py-1 text-[11px] font-semibold text-[#D95D17]">{categoryLabel(resource.category)}</span><span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-600">{resource.difficulty.toLowerCase()}</span><span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${resource.active ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"}`}>{resource.active ? "Published" : "Archived"}</span></div><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-50 text-[#F47721]"><BookOpen className="h-4 w-4" aria-hidden="true"/></span></div>
            <h3 className="mt-3 text-base font-bold leading-snug text-[#142D4E]">{resource.title}</h3>
            <p className="mt-1 line-clamp-2 text-sm leading-5 text-slate-600">{resource.description}</p>
            <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-xs text-slate-600"><span><span className="font-semibold text-[#34445D]">Skill:</span> {resource.skill}</span><span><span className="font-semibold text-[#34445D]">Provider:</span> {resource.provider}</span><span className="inline-flex items-center gap-1"><Clock3 className="h-3.5 w-3.5 text-slate-400"/>{resource.estimatedMinutes} min</span></div>
            <p className="mt-2 text-xs text-slate-500"><span className="font-semibold text-[#34445D]">Keywords:</span> {resource.skillKeywords.join(", ") || "—"} <span className="mx-1 text-slate-300">·</span>{resource.managedByStaff ? "Staff managed" : "Curated catalog"}</p>
            <a href={resource.url} target="_blank" rel="noopener noreferrer" className="mt-3 inline-flex max-w-full items-center gap-1.5 truncate text-xs font-medium text-blue-700 hover:underline"><span className="truncate">{resource.url}</span><ExternalLink className="h-3.5 w-3.5 shrink-0"/></a>
            <p className="mt-2 text-[11px] text-slate-500">Usage: {usage?.total ?? 0} tracked · {usage?.completed ?? 0} self-reported complete</p>
            <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-3"><button type="button" onClick={() => beginEdit(resource)} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 px-3 text-xs font-semibold text-[#34445D] transition hover:border-orange-200 hover:bg-orange-50/60 hover:text-[#D95D17]"><Pencil className="h-3.5 w-3.5"/>Edit</button>{resource.active ? <button type="button" disabled={archive.isPending} onClick={() => { if (window.confirm(`Archive “${resource.title}”?`)) archive.mutate(resource.slug); }} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 px-3 text-xs font-semibold text-rose-700 transition hover:border-rose-200 hover:bg-rose-50 disabled:opacity-50"><Archive className="h-3.5 w-3.5"/>Archive</button> : <button type="button" disabled={restore.isPending} onClick={() => restore.mutate(resource.slug)} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-emerald-200 px-3 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-50 disabled:opacity-50"><Check className="h-3.5 w-3.5"/>Restore</button>}</div>
          </article>;
        })}
      </div>}
    </section>

    <section className="overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-[0_2px_12px_rgba(20,45,78,0.045)]">
      <div className="border-b border-slate-100 p-5 sm:p-6"><div className="flex items-center gap-3"><span className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-50 text-[#F47721]"><Sparkles className="h-4 w-4"/></span><div><h2 className="font-bold text-[#142D4E]">Student learning activity</h2><p className="mt-1 text-xs text-slate-500">{progressQuery.data?.pagination.total ?? 0} persisted save, in-progress or self-reported completion records</p></div></div></div>
      {progressQuery.isError ? <p className="p-5 text-sm text-slate-500">Learning activity is unavailable.</p> : !progressQuery.data?.items.length ? <p className="p-5 text-sm text-slate-500">No student activity has been recorded yet.</p> : <div className="divide-y divide-slate-100">{progressQuery.data.items.map((entry) => <div key={entry.id} className="grid gap-1 p-4 text-sm sm:grid-cols-[minmax(0,1fr)_160px_170px]"><span className="font-semibold text-[#142D4E]">{entry.resource.title}<span className="ml-2 font-normal text-slate-500">· {entry.resource.provider}</span></span><span className="text-xs text-slate-600">Student {entry.studentId.slice(-8)}</span><span className="text-xs font-semibold text-slate-600">{entry.status === "COMPLETED" ? "Self-reported complete" : entry.status === "IN_PROGRESS" ? "In progress" : "Saved"}</span></div>)}</div>}
    </section>
  </div>;
}
