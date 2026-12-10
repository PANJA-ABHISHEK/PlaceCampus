"use client";

import * as React from "react";
import Link from "next/link";
import { Bookmark, BookOpen, Check, ChevronLeft, ChevronRight, CircleAlert, Code2, ExternalLink, Filter, Loader2, Search, Sparkles } from "lucide-react";
import { useDrives } from "@/features/drives/hooks/use-drives";
import { LearningCategory, LearningResource, LearningStatus, useLearningProgress, useLearningResources, useUpdateLearningProgress } from "@/features/preparation/hooks/use-learning-resources";
import { cn } from "@/lib/utils";

const CATEGORIES: Array<{ value: LearningCategory | "ALL"; label: string }> = [
  { value: "ALL", label: "All Resources" }, { value: "TUTORIALS_COURSES", label: "Tutorials & Courses" },
  { value: "DSA_PRACTICE", label: "DSA Practice" }, { value: "SYSTEM_DESIGN", label: "System Design" },
  { value: "CORE_CS", label: "Core CS Fundamentals" }, { value: "APTITUDE", label: "Aptitude & Reasoning" },
  { value: "PRACTICAL_DEVELOPMENT", label: "Practical Development" }, { value: "COMPANY_SPECIFIC", label: "Company-Specific Preparation" },
];
const DSA_TOPICS = ["Arrays and Strings", "Searching and Sorting", "Binary Search", "Linked Lists", "Stacks and Queues", "Trees and Binary Search Trees", "Heaps and Priority Queues", "Graphs", "Recursion and Backtracking", "Greedy Algorithms", "Dynamic Programming", "Bit Manipulation"];
const DIFFICULTIES = [{ value: "", label: "All difficulties" }, { value: "BEGINNER", label: "Beginner" }, { value: "INTERMEDIATE", label: "Intermediate" }, { value: "ADVANCED", label: "Advanced" }];
const categoryLabel = (category: LearningCategory) => CATEGORIES.find((item) => item.value === category)?.label ?? category;
const controlClass = "h-11 rounded-xl border border-[hsl(var(--border))] bg-white px-3.5 text-sm text-[hsl(var(--foreground))] outline-none transition focus:border-[hsl(var(--primary))] focus:ring-4 focus:ring-[hsl(var(--primary)/0.12)]";

function ResourceCard({ resource, driveId, busy, onStatus }: { resource: LearningResource; driveId?: string; busy: boolean; onStatus: (slug: string, status: LearningStatus) => void }) {
  const status = resource.progress?.status;
  const completed = status === "COMPLETED";
  const primaryStatus: LearningStatus = status === "IN_PROGRESS" ? "COMPLETED" : status === "SAVED" ? "IN_PROGRESS" : "SAVED";
  return (
    <article className="flex min-w-0 flex-col rounded-2xl border border-[hsl(var(--border)/0.8)] bg-white p-5 shadow-[var(--shadow-card)] transition-shadow hover:shadow-[var(--shadow-card-hover)]">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-[hsl(var(--primary)/0.08)] px-2.5 py-1 text-[11px] font-semibold text-[hsl(var(--primary))]">{categoryLabel(resource.category)}</span>
            <span className="rounded-full bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-600 ring-1 ring-slate-200">{resource.difficulty.toLowerCase()}</span>
          </div>
          <h3 className="mt-3 text-base font-bold leading-snug text-[hsl(var(--foreground))]">{resource.title}</h3>
        </div>
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[hsl(var(--muted))] text-[hsl(var(--primary))]">
          {resource.category === "DSA_PRACTICE" ? <Code2 className="h-5 w-5" aria-hidden="true" /> : <BookOpen className="h-5 w-5" aria-hidden="true" />}
        </span>
      </div>
      <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-[hsl(var(--muted-foreground))]">{resource.description}</p>
      <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[hsl(var(--muted-foreground))]">
        <span className="font-semibold text-[hsl(var(--foreground)/0.8)]">{resource.skill}</span><span>·</span><span>{resource.provider}</span><span>·</span><span>{resource.estimatedMinutes >= 60 ? `${Math.round(resource.estimatedMinutes / 60)} hr${resource.estimatedMinutes >= 120 ? "s" : ""}` : `${resource.estimatedMinutes} min`}</span>
      </div>
      <div className="mt-4 flex min-h-[60px] items-start gap-2 rounded-xl bg-[hsl(var(--muted)/0.55)] p-3 text-xs leading-relaxed text-[hsl(var(--muted-foreground))]">
        <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[hsl(var(--primary))]" aria-hidden="true" /><span>{resource.recommendationReason}</span>
      </div>
      {status && <span className={cn("mt-3 self-start rounded-full px-2.5 py-1 text-[11px] font-semibold", status === "COMPLETED" ? "bg-emerald-50 text-emerald-700" : status === "IN_PROGRESS" ? "bg-blue-50 text-blue-700" : "bg-amber-50 text-amber-800")}>{status === "COMPLETED" ? "Completed · self-reported" : status === "IN_PROGRESS" ? "In progress" : "Saved for later"}</span>}
      {resource.category === "DSA_PRACTICE" && status && <p className="mt-3 text-xs font-semibold text-[hsl(var(--muted-foreground))]">Practice status: {status === "IN_PROGRESS" ? "Attempted · self-reported" : status === "COMPLETED" ? "Solved · self-reported" : "Pending"}</p>}
      <div className="mt-auto flex flex-wrap gap-2 pt-4">
        <a href={resource.url} target="_blank" rel="noopener noreferrer" onClick={() => { if (!completed) onStatus(resource.slug, "IN_PROGRESS"); }} className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-xl bg-[hsl(var(--primary))] px-3 text-sm font-semibold text-white transition hover:bg-[hsl(var(--color-primary-600))]">
          {status === "IN_PROGRESS" ? "Resume learning" : completed ? "Open resource" : resource.category === "DSA_PRACTICE" ? "Start practice" : "Start learning"}<ExternalLink className="h-4 w-4" aria-hidden="true" />
        </a>
        {!completed ? (
          <button type="button" onClick={() => onStatus(resource.slug, primaryStatus)} disabled={busy} aria-label={status === "IN_PROGRESS" ? `Mark ${resource.title} as completed` : `Save ${resource.title} for later`} className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-[hsl(var(--border))] px-3 text-xs font-semibold text-[hsl(var(--foreground))] hover:bg-[hsl(var(--muted))] disabled:opacity-50">
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : status === "IN_PROGRESS" ? <Check className="h-4 w-4" /> : status === "SAVED" ? <ExternalLink className="h-4 w-4" /> : <Bookmark className="h-4 w-4" />}<span className="hidden sm:inline">{status === "IN_PROGRESS" ? "Mark complete" : status === "SAVED" ? "Start learning" : "Save for later"}</span>
          </button>
        ) : <span className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-emerald-50 px-3 text-xs font-semibold text-emerald-700"><Check className="h-4 w-4" />Completed</span>}
      </div>
      {status === "IN_PROGRESS" && <button type="button" onClick={() => onStatus(resource.slug, "SAVED")} disabled={busy} className="mt-2 self-start text-xs font-semibold text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--primary))]">Save for later</button>}
      {driveId && <span className="sr-only">Recommendation ranked for selected placement drive</span>}
    </article>
  );
}

export function LearningResourcesSection() {
  const { data: drives } = useDrives();
  const [category, setCategory] = React.useState<LearningCategory | "ALL">("ALL");
  const [topic, setTopic] = React.useState("");
  const [difficulty, setDifficulty] = React.useState("");
  const [search, setSearch] = React.useState("");
  const [driveId, setDriveId] = React.useState("");
  const [page, setPage] = React.useState(1);
  const params = { q: search.trim() || undefined, topic: category === "DSA_PRACTICE" ? topic || undefined : undefined, category: category === "ALL" ? undefined : category, difficulty: difficulty || undefined, driveId: driveId || undefined, page };
  const resources = useLearningResources(params);
  const progress = useLearningProgress();
  const update = useUpdateLearningProgress();
  const [feedback, setFeedback] = React.useState("");
  const items = resources.data?.items ?? [];
  const currentCategory = category;
  const completedCount = (progress.data ?? []).filter((item) => item.status === "COMPLETED").length;
  const savedCount = (progress.data ?? []).filter((item) => item.status === "SAVED").length;
  const setStatus = (slug: string, status: LearningStatus) => {
    update.mutate({ slug, status, driveId: driveId || undefined }, { onSuccess: () => setFeedback(status === "COMPLETED" ? "Learning progress marked complete. This does not verify a skill." : status === "SAVED" ? "Saved to your learning list." : "Learning activity started."), onError: () => setFeedback("We couldn't save your progress. Please retry.") });
  };
  const difficultySelect = <select aria-label="Filter resources by difficulty" value={difficulty} onChange={(event) => { setDifficulty(event.target.value); setPage(1); }} className={cn(controlClass, "w-full sm:w-48")}>
    {DIFFICULTIES.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
  </select>;

  return (
    <section aria-labelledby="learning-resources-heading" className="space-y-5">
      <div className="flex flex-col gap-4 rounded-2xl border border-[hsl(var(--border)/0.8)] bg-white p-5 shadow-[var(--shadow-card)] sm:flex-row sm:items-end sm:justify-between sm:p-6">
        <div>
          <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.15em] text-[hsl(var(--primary))]"><Sparkles className="h-4 w-4" />Personalized learning</p>
          <h2 id="learning-resources-heading" className="mt-2 text-xl font-bold text-[hsl(var(--foreground))] sm:text-2xl">Recommended Learning Resources</h2>
          <p className="mt-1 max-w-2xl text-sm text-[hsl(var(--muted-foreground))]">Learn from published courses, documentation and practice collections. Track learning separately from your placement plan progress.</p>
        </div>
        <div className="flex shrink-0 gap-2 text-xs">
          <div className="rounded-xl bg-[hsl(var(--muted)/0.6)] px-3 py-2"><span className="block font-bold text-[hsl(var(--foreground))]">{savedCount}</span><span className="text-[hsl(var(--muted-foreground))]">Saved</span></div>
          <div className="rounded-xl bg-emerald-50 px-3 py-2"><span className="block font-bold text-emerald-800">{completedCount}</span><span className="text-emerald-700">Completed</span></div>
        </div>
      </div>

      <div className="flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Learning resource categories">
        {CATEGORIES.map((item) => <button key={item.value} role="tab" aria-selected={category === item.value} type="button" onClick={() => { setCategory(item.value); setTopic(""); setPage(1); }} className={cn("shrink-0 rounded-full px-4 py-2 text-sm font-semibold transition-colors", category === item.value ? "bg-[hsl(var(--primary))] text-white" : "border border-[hsl(var(--border))] bg-white text-[hsl(var(--foreground)/0.75)] hover:border-[hsl(var(--primary)/0.4)] hover:text-[hsl(var(--primary))]")}>{item.label}</button>)}
      </div>

      <div className="grid gap-3 rounded-2xl border border-[hsl(var(--border)/0.8)] bg-white p-3 shadow-[var(--shadow-card)] sm:grid-cols-2 sm:p-4 lg:grid-cols-[minmax(220px,1fr)_220px_minmax(240px,1fr)]">
        <label className="relative block"><span className="sr-only">Search learning resources</span><Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[hsl(var(--muted-foreground))]" /><input type="search" value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} placeholder="Search by skill, topic or provider" className={cn(controlClass, "w-full pl-10")} /></label>
        {difficultySelect}
        <label className="relative block"><span className="sr-only">Personalize for a placement drive</span><select aria-label="Personalize resources for a placement drive" value={driveId} onChange={(event) => { setDriveId(event.target.value); setPage(1); }} className={cn(controlClass, "w-full")}><option value="">General recommendations</option>{(drives ?? []).map((drive) => <option key={drive.id} value={drive.id}>{drive.companyName} · {drive.roleTitle}</option>)}</select></label>
      </div>
      {category === "DSA_PRACTICE" && <label className="block max-w-sm"><span className="sr-only">Filter DSA practice by topic</span><select aria-label="Filter DSA practice by topic" value={topic} onChange={(event) => { setTopic(event.target.value); setPage(1); }} className={cn(controlClass, "w-full")}><option value="">All DSA topics</option>{DSA_TOPICS.map((item) => <option key={item} value={item}>{item}</option>)}</select></label>}

      {driveId && resources.data?.personalization.target && <div className="flex flex-col gap-3 rounded-2xl border border-[hsl(var(--primary)/0.2)] bg-[hsl(var(--primary)/0.04)] p-4 sm:flex-row sm:items-start">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-[hsl(var(--primary))]"><Sparkles className="h-4 w-4" /></span><div><p className="text-sm font-bold">Roadmap for {resources.data.personalization.target.companyName} · {resources.data.personalization.target.roleTitle}</p><p className="mt-1 text-xs leading-relaxed text-[hsl(var(--muted-foreground))]">{resources.data.personalization.note}</p><p className="mt-2 text-sm leading-relaxed">{resources.data.personalization.explanation}</p><p className="mt-1 text-[10px] font-semibold uppercase tracking-wide text-[hsl(var(--muted-foreground))]">{resources.data.personalization.explanationSource === "AI_CONTEXTUAL" ? "AI explanation · based on the listed drive data" : "Rule-based explanation"}</p>
          {resources.data.personalization.missingSkills.length > 0 ? <p className="mt-2 text-xs"><span className="font-semibold">Unmet listed skills:</span> {resources.data.personalization.missingSkills.join(", ")}</p> : <p className="mt-2 text-xs">No unmet required skills are listed for this drive against your permanently verified profile.</p>}
        </div>
      </div>}
      {!driveId && resources.data && resources.data.personalization.verifiedSkills.length > 0 && <p className="text-xs text-[hsl(var(--muted-foreground))]">Using {resources.data.personalization.verifiedSkills.length} permanently verified skills for general recommendations. Unverified claims are excluded.</p>}

      {currentCategory === "DSA_PRACTICE" && <div className="flex items-start gap-2 rounded-xl border border-blue-100 bg-blue-50/70 p-3 text-xs leading-relaxed text-blue-900"><Code2 className="mt-0.5 h-4 w-4 shrink-0" /><span>Browse problems by topic and self-report progress. PlaceCampus does not verify solutions with LeetCode, GeeksforGeeks or Codeforces.</span></div>}
      {currentCategory === "APTITUDE" && <div className="rounded-xl border border-[hsl(var(--border))] bg-white px-4 py-3 text-sm text-[hsl(var(--muted-foreground))]">For graded assessments, continue in the existing <Link href="/student/assessments" className="font-semibold text-[hsl(var(--primary))] hover:underline">PlaceCampus Assessments</Link> module.</div>}
      {currentCategory === "PRACTICAL_DEVELOPMENT" && <div className="rounded-xl border border-[hsl(var(--border))] bg-white px-4 py-3 text-sm text-[hsl(var(--muted-foreground))]">Open <Link href="/student/assignments" className="font-semibold text-[hsl(var(--primary))] hover:underline">faculty-assigned work</Link> to see development exercises and submit completed assignments.</div>}
      {feedback && <p role="status" className="text-sm font-medium text-[hsl(var(--muted-foreground))]">{feedback}</p>}
      {resources.isLoading ? <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3" aria-busy="true">{[0, 1, 2].map((item) => <div key={item} className="h-[310px] animate-pulse rounded-2xl border bg-white" />)}</div>
        : resources.isError ? <div className="flex items-center gap-2 rounded-2xl border border-red-200 bg-red-50 p-5 text-sm text-red-800"><CircleAlert className="h-5 w-5" />Learning resources could not be loaded. Check your connection and retry.</div>
        : items.length === 0 ? <div className="flex flex-col items-center rounded-2xl border border-dashed border-[hsl(var(--border))] bg-white px-6 py-12 text-center"><Filter className="mb-3 h-7 w-7 text-[hsl(var(--muted-foreground))]" /><p className="font-semibold">No learning resources match these filters</p><p className="mt-1 text-sm text-[hsl(var(--muted-foreground))]">Try another category or search term.</p></div>
        : <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{items.map((resource) => <ResourceCard key={resource.id} resource={resource} driveId={driveId || undefined} busy={update.isPending && update.variables?.slug === resource.slug} onStatus={setStatus} />)}</div>}

      {resources.data && resources.data.pagination.totalPages > 1 && <div className="flex items-center justify-between rounded-xl border border-[hsl(var(--border))] bg-white px-4 py-3"><p className="text-sm text-[hsl(var(--muted-foreground))]">Page {resources.data.pagination.page} of {resources.data.pagination.totalPages} · {resources.data.pagination.total} resources</p><div className="flex gap-2"><button type="button" disabled={page <= 1} onClick={() => setPage((value) => value - 1)} className="inline-flex h-9 items-center gap-1 rounded-lg border px-3 text-sm font-semibold disabled:opacity-40"><ChevronLeft className="h-4 w-4" />Previous</button><button type="button" disabled={page >= resources.data.pagination.totalPages} onClick={() => setPage((value) => value + 1)} className="inline-flex h-9 items-center gap-1 rounded-lg border px-3 text-sm font-semibold disabled:opacity-40">Next<ChevronRight className="h-4 w-4" /></button></div></div>}
      {progress.isError && <p role="status" className="text-xs text-amber-700">Learning history is temporarily unavailable; resource browsing is still available.</p>}
    </section>
  );
}
