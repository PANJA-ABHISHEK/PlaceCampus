"use client";

import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, ArrowDownUp, BadgeCheck, CalendarDays, ChevronLeft, ChevronRight, Clock3, Database, FileUp, GraduationCap, Loader2, MessageSquareWarning, RefreshCw, Search, ShieldAlert, UsersRound, X } from "lucide-react";
import { toast } from "sonner";
import { PageHero } from "@/features/placement-head/components/head-ui";
import { apiClient } from "@/lib/api-client";
import { cn } from "@/lib/utils";

type DataStatus = "IMPORTED" | "SYNCED" | "PENDING" | "STALE" | "ATTENTION" | "DEMO";
type Student = {
  id: string; name: string; email: string; registrationNumber: string | null; department: string | null; program: string | null;
  batch: string | null; graduationYear: number | null; tenthPercentage: number | null; twelfthPercentage: number | null;
  cgpa: number | null; backlogs: number | null; dataStatus: DataStatus; isDemoData: boolean;
};
type Directory = { items: Student[]; total: number; page: number; limit: number; departments: string[]; batches: string[] };
type SyncSummary = { processed: number; synced: number; updated: number; missing: number; failed: number; mismatches: number };
type SyncRun = { id?: string; _id?: string; source: string; status: string; fileName?: string; message?: string; summary: SyncSummary; issues?: { code: string; message: string; registrationNumber?: string }[]; createdAt?: string };
type Overview = { totalStudents: number; recordsSynced: number; pendingUpdates: number; requiresAttention: number; source: { erp: { connected: boolean; configured: boolean; status: string; message: string }; csvImportAvailable: boolean }; latestRun: SyncRun | null; recentRuns: SyncRun[] };
type AcademicProfile = {
  student: { id: string; name: string; email: string; registrationNumber: string | null; department: string | null; program: string | null; batch: string | null; graduationYear: number | null };
  academic: { tenthPercentage: number | null; twelfthPercentage: number | null; aggregatePercentage: number | null; semesterResults: { semester: number; sgpa?: number; cgpa?: number; activeBacklogs?: number; historicalBacklogs?: number }[]; cgpa: number | null; activeBacklogs: number | null; historicalBacklogs: number | null };
  data: { source: string; sourceLabel: string | null; lastSyncedAt: string | null; status: DataStatus | "NOT_RECORDED"; missingFields: string[]; mismatchWarnings: string[] };
  corrections: { _id: string; message: string; status: string; requestedByRole: string; createdAt: string; evidence?: { originalName: string } | null }[];
};
type CorrectionCase = { _id: string; studentId: string; registrationNumber: string; message: string; requestedByRole: string; status: "OPEN" | "IN_REVIEW" | "RESOLVED" | "DISMISSED"; createdAt: string; evidence?: { originalName: string } | null };

function unwrapApiResponse(value: unknown): unknown {
  let current = value;
  // Some API deployments wrap successful JSON responses in a `{ data }` envelope.
  for (let depth = 0; depth < 2 && current && typeof current === "object" && !Array.isArray(current); depth += 1) {
    // Academic profiles also have a domain `data` field. Preserve that object
    // instead of mistaking it for a transport envelope and unwrapping it.
    if ("student" in current && "academic" in current) break;
    if (!("data" in current)) break;
    current = (current as { data?: unknown }).data;
  }
  return current;
}

function normalizeDirectory(value: unknown): Directory | undefined {
  const payload = unwrapApiResponse(value);
  if (payload == null) return undefined;
  if (Array.isArray(payload)) return { items: payload as Student[], total: payload.length, page: 1, limit: payload.length || 25, departments: [], batches: [] };
  if (typeof payload !== "object") return undefined;
  const record = payload as Partial<Directory> & { students?: Student[]; records?: Student[] };
  const items = Array.isArray(record.items) ? record.items : Array.isArray(record.students) ? record.students : Array.isArray(record.records) ? record.records : [];
  return {
    items,
    total: Number.isFinite(record.total) ? Number(record.total) : items.length,
    page: Number.isFinite(record.page) ? Number(record.page) : 1,
    limit: Number.isFinite(record.limit) && Number(record.limit) > 0 ? Number(record.limit) : Math.max(items.length, 25),
    departments: Array.isArray(record.departments) ? record.departments : [],
    batches: Array.isArray(record.batches) ? record.batches : [],
  };
}

function normalizeCorrectionCases(value: unknown): CorrectionCase[] | undefined {
  const payload = unwrapApiResponse(value);
  if (Array.isArray(payload)) return payload as CorrectionCase[];
  if (payload && typeof payload === "object") {
    const record = payload as { items?: unknown; corrections?: unknown };
    if (Array.isArray(record.items)) return record.items as CorrectionCase[];
    if (Array.isArray(record.corrections)) return record.corrections as CorrectionCase[];
  }
  return payload == null ? undefined : [];
}

const fieldClass = "h-10 rounded-xl border border-[#DCE3EC] bg-white px-3 text-sm text-[#142F50] outline-none transition placeholder:text-slate-400 focus:border-[#F36B21] focus:ring-4 focus:ring-[#F36B21]/10";
const buttonClass = "inline-flex h-10 items-center justify-center gap-2 rounded-xl px-3.5 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#F36B21]/20 disabled:cursor-not-allowed disabled:opacity-50";
const pageHeader = <PageHero eyebrow="Student & eligibility" title="Student database" highlight="& eligibility" description="Review the central student directory and the status of academic data from university records. Eligibility is calculated separately for each approved placement drive." icon={GraduationCap} />;
const statusText: Record<DataStatus, string> = { IMPORTED: "CSV imported", SYNCED: "ERP synced", PENDING: "Pending update", STALE: "Update due", ATTENTION: "Needs attention", DEMO: "Demo data" };

function displayPercent(value: number | null | undefined) { return value == null ? "—" : `${Number(value).toFixed(2).replace(/\.00$/, "")}%`; }
function displayNumber(value: number | null | undefined) { return value == null ? "—" : Number(value).toFixed(2).replace(/\.00$/, ""); }
function dateText(value?: string | null) { return value ? new Date(value).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }) : "Not recorded"; }
async function downloadEvidence(id: string, filename: string) {
  const blob = await apiClient.get<Blob>(`/placement/academic-records/corrections/${id}/evidence`, { responseType: "blob" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a"); anchor.href = url; anchor.download = filename; anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export default function PlacementEligibilityPage() {
  const [search, setSearch] = useState("");
  const [department, setDepartment] = useState("");
  const [batch, setBatch] = useState("");
  const [status, setStatus] = useState("");
  const [backlog, setBacklog] = useState("");
  const [sort, setSort] = useState("name");
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [correctionMessage, setCorrectionMessage] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);
  const client = useQueryClient();
  const query = useQuery({
    queryKey: ["placement", "students", { search, department, batch, status, backlog, sort, page }],
    queryFn: async () => normalizeDirectory(await apiClient.get<unknown>("/placement/students", { params: { search, department, batch, status, backlog, sort, page: String(page), limit: "25" } })),
    placeholderData: (previous) => previous,
  });
  const overview = useQuery({ queryKey: ["placement", "academic-records", "summary"], queryFn: async () => unwrapApiResponse(await apiClient.get<unknown>("/placement/academic-records/summary")) as Overview });
  const profile = useQuery({ queryKey: ["placement", "student-academic-profile", selectedId], queryFn: async () => unwrapApiResponse(await apiClient.get<unknown>(`/placement/students/${selectedId}/academic-profile`)) as AcademicProfile, enabled: !!selectedId });
  const correctionCases = useQuery({ queryKey: ["placement", "academic-records", "corrections"], queryFn: async () => normalizeCorrectionCases(await apiClient.get<unknown>("/placement/academic-records/corrections")) });
  const invalidateAcademic = async () => {
    await Promise.all([
      client.invalidateQueries({ queryKey: ["placement", "students"] }),
      client.invalidateQueries({ queryKey: ["placement", "academic-records"] }),
      client.invalidateQueries({ queryKey: ["placement", "student-academic-profile", selectedId] }),
    ]);
  };
  const importMutation = useMutation({
    mutationFn: (file: File) => { const form = new FormData(); form.append("file", file); return apiClient.upload<SyncRun>("/placement/academic-records/import", form); },
    onSuccess: async (run) => {
      await invalidateAcademic();
      if (run.status === "COMPLETED") toast.success("Academic records imported", { description: run.message });
      else toast.warning("Import completed with items to review", { description: run.message });
    },
    onError: (error) => toast.error("Academic records could not be imported", { description: error instanceof Error ? error.message : "Try again with a valid university CSV." }),
  });
  const syncMutation = useMutation({
    mutationFn: () => apiClient.post<SyncRun>("/placement/academic-records/sync", {}),
    onSuccess: async (run) => {
      await invalidateAcademic();
      toast.info(run.status === "NOT_CONFIGURED" ? "University ERP is not connected" : "Academic sync finished", { description: run.message });
    },
    onError: (error) => toast.error("Could not start academic synchronization", { description: error instanceof Error ? error.message : "Try again." }),
  });
  const correctionMutation = useMutation({
    mutationFn: (message: string) => apiClient.post(`/placement/students/${selectedId}/academic-corrections`, { message }),
    onSuccess: async () => { setCorrectionMessage(""); await client.invalidateQueries({ queryKey: ["placement", "student-academic-profile", selectedId] }); toast.success("Correction case opened for review."); },
    onError: (error) => toast.error("Could not open a correction case", { description: error instanceof Error ? error.message : "Try again." }),
  });
  const caseMutation = useMutation({
    mutationFn: (value: { id: string; status: "IN_REVIEW" | "RESOLVED" }) => apiClient.patch<CorrectionCase>(`/placement/academic-records/corrections/${value.id}`, { status: value.status }),
    onSuccess: async () => { await client.invalidateQueries({ queryKey: ["placement", "academic-records", "corrections"] }); toast.success("Correction case updated."); },
    onError: (error) => toast.error("Could not update the correction case", { description: error instanceof Error ? error.message : "Try again." }),
  });

  const data = query.data;
  const overviewData = overview.data;
  const maxPage = data ? Math.max(1, Math.ceil(data.total / data.limit)) : 1;
  const activeFilters = Boolean(search || department || batch || status || backlog || sort !== "name");
  const clearFilters = () => { setSearch(""); setDepartment(""); setBatch(""); setStatus(""); setBacklog(""); setSort("name"); setPage(1); };
  const latestRun = overviewData?.latestRun;

  return (
    <div className="mx-auto w-full max-w-[1440px] space-y-5 pb-8">
      {pageHeader}

      {overview.isError ? <ErrorNotice text="Academic data status could not be loaded." onRetry={() => void overview.refetch()} /> : (
        <section aria-label="Academic data summary" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Metric icon={UsersRound} label="Total Students" value={overviewData?.totalStudents} detail="Active student accounts" tone="navy" />
          <Metric icon={BadgeCheck} label="Records Synced" value={overviewData?.recordsSynced} detail="Official source records" tone="green" />
          <Metric icon={Clock3} label="Pending Updates" value={overviewData?.pendingUpdates} detail="Not synced or older than 30 days" tone="orange" />
          <Metric icon={ShieldAlert} label="Records Requiring Attention" value={overviewData?.requiresAttention} detail="Missing, mismatched, or failed data" tone="red" />
        </section>
      )}

      <section className="overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-[0_4px_18px_-16px_rgba(20,47,80,0.25)]">
        <div className="flex flex-col gap-4 border-b border-[#E8EDF3] p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-orange-50 text-[#F36B21]"><Database className="h-5 w-5" aria-hidden="true" /></span>
            <div><h2 className="font-bold text-[#142F50]">Student directory</h2><p className="mt-1 max-w-2xl text-xs leading-5 text-slate-500">University academic values are read-only here. Eligibility is evaluated against the criteria on each approved drive.</p></div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input ref={fileInput} type="file" accept=".csv,text/csv" className="sr-only" onChange={(event) => { const file = event.target.files?.[0]; if (file) importMutation.mutate(file); event.currentTarget.value = ""; }} />
            <button type="button" onClick={() => syncMutation.mutate()} disabled={syncMutation.isPending} className={cn(buttonClass, "border border-[#DCE3EC] bg-white text-[#142F50] hover:border-orange-200 hover:bg-orange-50/40")}><RefreshCw className={cn("h-4 w-4", syncMutation.isPending && "animate-spin")} aria-hidden="true" />Sync Academic Records</button>
            <button type="button" onClick={() => fileInput.current?.click()} disabled={importMutation.isPending} className={cn(buttonClass, "bg-[#F36B21] text-white shadow-sm hover:bg-[#DF5D19]")}>{importMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <FileUp className="h-4 w-4" aria-hidden="true" />}Import official CSV</button>
          </div>
        </div>

        <div className="flex flex-col gap-3 border-b border-[#E8EDF3] bg-[#FBFCFD] p-4 sm:p-5">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1.5 font-semibold text-amber-800 ring-1 ring-amber-200"><AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />ERP not connected</span>
            <span className="text-slate-500">{overviewData?.source.erp.message ?? "Official CSV import is available as the current source workflow."}</span>
          </div>
          {latestRun && <SyncResult run={latestRun} />}
          <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-[minmax(220px,1.3fr)_repeat(4,minmax(130px,1fr))_auto]">
            <label className="relative min-w-0"><span className="sr-only">Search by name, registration number, or department</span><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9AA6B5]" aria-hidden="true" /><input value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} placeholder="Search name, registration no. or department" className={cn(fieldClass, "w-full pl-9")} /></label>
            <select value={department} onChange={(e) => { setDepartment(e.target.value); setPage(1); }} className={fieldClass} aria-label="Filter department"><option value="">All departments</option>{(data?.departments ?? []).map((item) => <option key={item} value={item}>{item}</option>)}</select>
            <select value={batch} onChange={(e) => { setBatch(e.target.value); setPage(1); }} className={fieldClass} aria-label="Filter batch"><option value="">All batches / years</option>{(data?.batches ?? []).map((item) => <option key={item} value={item}>{item}</option>)}</select>
            <select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} className={fieldClass} aria-label="Filter data status"><option value="">All data statuses</option>{Object.entries(statusText).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>
            <select value={backlog} onChange={(e) => { setBacklog(e.target.value); setPage(1); }} className={fieldClass} aria-label="Filter backlog status"><option value="">Any backlog status</option><option value="clear">No active backlogs</option><option value="with">Has active backlogs</option></select>
            <label className="relative"><span className="sr-only">Sort students</span><ArrowDownUp className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9AA6B5]" aria-hidden="true" /><select value={sort} onChange={(e) => { setSort(e.target.value); setPage(1); }} className={cn(fieldClass, "w-full pl-9 pr-2")} aria-label="Sort students"><option value="name">Name A–Z</option><option value="registration">Registration number</option><option value="cgpa_desc">Highest CGPA</option><option value="backlogs_desc">Most active backlogs</option></select></label>
            {activeFilters && <button type="button" onClick={clearFilters} className="h-10 rounded-xl px-3 text-sm font-semibold text-[#B94B12] transition hover:bg-orange-50 sm:col-span-2 xl:col-span-1">Clear filters</button>}
          </div>
        </div>

        {query.isError ? <div className="p-5"><ErrorNotice text="Student records could not be loaded." onRetry={() => void query.refetch()} /></div> : !data ? (
          <DirectoryLoading />
        ) : data.items.length === 0 ? (
          <div className="flex flex-col items-center px-6 py-14 text-center"><span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-50 text-slate-400"><UsersRound className="h-6 w-6" aria-hidden="true" /></span><h3 className="mt-3 font-semibold text-[#142F50]">No student records found</h3><p className="mt-1 text-sm text-slate-500">Adjust the filters or import an official academic CSV.</p></div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1120px] text-left text-sm">
                <thead className="bg-[#F5F7FA] text-[10px] font-bold uppercase tracking-[0.08em] text-slate-500"><tr>
                  {["Student", "Department / programme", "Batch", "10th %", "12th %", "CGPA", "Backlogs", "Data status", "Action"].map((label) => <th key={label} scope="col" className="whitespace-nowrap px-4 py-3.5 first:pl-5 last:pr-5">{label}</th>)}
                </tr></thead>
                <tbody className="divide-y divide-[#E8EDF3]">
                  {data.items.map((student) => <tr key={student.id} className="transition-colors hover:bg-[#FFF9F5]">
                    <td className="px-5 py-3.5"><p className="font-semibold text-[#142F50]">{student.name}</p><p className="mt-0.5 text-xs text-slate-500">{student.registrationNumber || student.email}</p>{student.isDemoData && <span className="mt-1 inline-flex rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">Demo data</span>}</td>
                    <td className="px-4 py-3.5"><p className="text-[#334155]">{student.department || "Not provided"}</p><p className="mt-0.5 text-xs text-slate-500">{student.program || "Programme not recorded"}</p></td>
                    <td className="px-4 py-3.5 text-slate-600">{student.batch || student.graduationYear || "—"}</td>
                    <td className="px-4 py-3.5 font-medium tabular-nums text-[#142F50]">{displayPercent(student.tenthPercentage)}</td>
                    <td className="px-4 py-3.5 font-medium tabular-nums text-[#142F50]">{displayPercent(student.twelfthPercentage)}</td>
                    <td className="px-4 py-3.5 font-semibold tabular-nums text-[#142F50]">{displayNumber(student.cgpa)}</td>
                    <td className={cn("px-4 py-3.5 tabular-nums", student.backlogs ? "font-semibold text-red-700" : "text-slate-600")}>{student.backlogs ?? "—"}</td>
                    <td className="px-4 py-3.5"><DataBadge status={student.dataStatus} /></td>
                    <td className="px-5 py-3.5"><button type="button" onClick={() => setSelectedId(student.id)} className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#E2E8F0] bg-white px-2.5 text-xs font-semibold text-[#142F50] transition hover:border-[#F5C7AE] hover:bg-[#FFF7F2] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F36B21]/25"><GraduationCap className="h-4 w-4 text-[#F36B21]" aria-hidden="true" />View Academic Profile</button></td>
                  </tr>)}
                </tbody>
              </table>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E8EDF3] px-4 py-3 sm:px-5">
              <p className="text-sm text-slate-500">Showing {(data.page - 1) * data.limit + 1}–{Math.min(data.page * data.limit, data.total)} of {data.total} students</p>
              <div className="flex items-center gap-2"><button type="button" disabled={page <= 1} onClick={() => setPage((value) => Math.max(1, value - 1))} className={cn(buttonClass, "h-9 border border-[#DCE3EC] bg-white px-3 text-[#142F50]")}><ChevronLeft className="h-4 w-4" aria-hidden="true" />Previous</button><span className="px-1 text-xs tabular-nums text-slate-500">{data.page} / {maxPage}</span><button type="button" disabled={page >= maxPage} onClick={() => setPage((value) => Math.min(maxPage, value + 1))} className={cn(buttonClass, "h-9 border border-[#DCE3EC] bg-white px-3 text-[#142F50]")}><ChevronRight className="h-4 w-4" aria-hidden="true" />Next</button></div>
            </div>
          </>
        )}
      </section>

      <section className="overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-[0_4px_18px_-16px_rgba(20,47,80,0.25)]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E8EDF3] px-4 py-4 sm:px-5"><div><h2 className="font-bold text-[#142F50]">Academic data cases</h2><p className="mt-1 text-xs text-slate-500">Review student reported errors and source mismatches.</p></div><span className="rounded-full bg-orange-50 px-2.5 py-1 text-xs font-semibold text-[#B94B12]">{correctionCases.data?.length ?? "—"} open</span></div>
        {correctionCases.isError ? <div className="p-4"><ErrorNotice text="Academic correction cases could not be loaded." onRetry={() => void correctionCases.refetch()} /></div> : !correctionCases.data ? <DirectoryLoading /> : correctionCases.data.length === 0 ? <p className="px-5 py-8 text-center text-sm text-slate-500">No open correction cases.</p> : <ul className="divide-y divide-[#E8EDF3]">{correctionCases.data.map((caseItem) => <li key={caseItem._id} className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:px-5"><div className="min-w-0 flex-1"><p className="font-semibold text-[#142F50]">{caseItem.registrationNumber || "Student record"} <span className="ml-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800">{caseItem.status.replaceAll("_", " ")}</span></p><p className="mt-1 text-sm text-slate-600">{caseItem.message}</p><p className="mt-1 text-[11px] text-slate-400">Submitted by {caseItem.requestedByRole.replaceAll("_", " ")} · {dateText(caseItem.createdAt)}</p>{caseItem.evidence && <button type="button" onClick={() => void downloadEvidence(caseItem._id, caseItem.evidence!.originalName)} className="mt-2 text-xs font-semibold text-[#B94B12] underline">Download {caseItem.evidence.originalName}</button>}</div><div className="flex shrink-0 gap-2"><button type="button" disabled={caseMutation.isPending || caseItem.status === "IN_REVIEW"} onClick={() => caseMutation.mutate({ id: caseItem._id, status: "IN_REVIEW" })} className="rounded-lg border border-[#DCE3EC] px-3 py-2 text-xs font-semibold text-[#142F50] hover:bg-slate-50 disabled:opacity-50">Start review</button><button type="button" disabled={caseMutation.isPending} onClick={() => caseMutation.mutate({ id: caseItem._id, status: "RESOLVED" })} className="rounded-lg bg-[#F36B21] px-3 py-2 text-xs font-semibold text-white hover:bg-[#DF5D19] disabled:opacity-50">Resolve case</button></div></li>)}</ul>}
      </section>

      <AcademicProfileDialog
        key={selectedId ?? "none"}
        profile={profile.data}
        isLoading={profile.isLoading}
        isError={profile.isError}
        retry={() => void profile.refetch()}
        correctionMessage={correctionMessage}
        onCorrectionMessage={setCorrectionMessage}
        onRequestCorrection={() => correctionMutation.mutate(correctionMessage.trim())}
        correctionPending={correctionMutation.isPending}
        selected={!!selectedId}
        onClose={() => { setSelectedId(null); setCorrectionMessage(""); }}
      />
    </div>
  );
}

function Metric({ icon: Icon, label, value, detail, tone }: { icon: typeof UsersRound; label: string; value?: number; detail: string; tone: "navy" | "green" | "orange" | "red" }) {
  const styles = { navy: "bg-[#EEF3F8] text-[#29496B]", green: "bg-emerald-50 text-emerald-700", orange: "bg-orange-50 text-[#F36B21]", red: "bg-rose-50 text-rose-700" };
  return <article className="group flex min-h-[112px] items-start justify-between gap-3 rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-[0_2px_10px_-9px_rgba(20,47,80,0.25)] transition duration-200 hover:-translate-y-0.5 hover:shadow-md sm:p-5"><div><p className="text-xs font-semibold text-slate-500">{label}</p><p className="mt-2 text-2xl font-bold tabular-nums text-[#142F50]">{value?.toLocaleString() ?? "—"}</p><p className="mt-1 text-[11px] text-slate-500">{detail}</p></div><span className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-transform group-hover:scale-105", styles[tone])}><Icon className="h-5 w-5" aria-hidden="true" /></span></article>;
}

function DataBadge({ status }: { status: DataStatus }) {
  const styles: Record<DataStatus, string> = { IMPORTED: "bg-sky-50 text-sky-700 ring-sky-200", SYNCED: "bg-emerald-50 text-emerald-700 ring-emerald-200", PENDING: "bg-slate-100 text-slate-600 ring-slate-200", STALE: "bg-amber-50 text-amber-800 ring-amber-200", ATTENTION: "bg-rose-50 text-rose-700 ring-rose-200", DEMO: "bg-violet-50 text-violet-700 ring-violet-200" };
  return <span className={cn("inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1 ring-inset", styles[status])}>{statusText[status]}</span>;
}

function SyncResult({ run }: { run: SyncRun }) {
  const summary = run.summary ?? { processed: 0, synced: 0, updated: 0, missing: 0, failed: 0, mismatches: 0 };
  const notConfigured = run.status === "NOT_CONFIGURED";
  const failed = run.status === "FAILED";
  return <div className={cn("rounded-xl border p-3", notConfigured ? "border-amber-200 bg-amber-50/60" : failed ? "border-rose-200 bg-rose-50/60" : "border-[#E5EAF0] bg-white")}>
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1"><span className="text-xs font-bold text-[#142F50]">Latest synchronization</span><span className="text-xs text-slate-500">{run.source === "UNIVERSITY_CSV" ? run.fileName || "Official CSV" : "University ERP"} · {dateText(run.createdAt)}</span><span className="ml-auto rounded-full bg-white/80 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-slate-600 ring-1 ring-slate-200">{run.status.replaceAll("_", " ")}</span></div>
    {run.message && <p className="mt-1 text-xs text-slate-600">{run.message}</p>}
    {!notConfigured && <div className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-[11px] text-slate-500 sm:grid-cols-3 xl:grid-cols-6">{[["Processed", summary.processed], ["Synced", summary.synced], ["Updated", summary.updated], ["Missing", summary.missing], ["Failed", summary.failed], ["Mismatches", summary.mismatches]].map(([label, value]) => <span key={String(label)}>{label}: <strong className="tabular-nums text-[#142F50]">{value}</strong></span>)}</div>}
    {!!run.issues?.length && <details className="mt-2 text-xs"><summary className="cursor-pointer font-semibold text-[#B94B12]">Review {run.issues.length} issue(s)</summary><ul className="mt-2 max-h-32 space-y-1 overflow-auto text-slate-600">{run.issues.slice(0, 8).map((issue, index) => <li key={`${issue.code}-${index}`}>{issue.registrationNumber ? `${issue.registrationNumber}: ` : ""}{issue.message}</li>)}</ul></details>}
  </div>;
}

function ErrorNotice({ text, onRetry }: { text: string; onRetry: () => void }) {
  return <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"><span className="inline-flex items-center gap-2"><AlertCircle className="h-4 w-4" aria-hidden="true" />{text}</span><button type="button" onClick={onRetry} className="font-semibold underline">Try again</button></div>;
}

function DirectoryLoading() {
  return <div className="space-y-2 p-4" aria-busy="true" aria-label="Loading students">{Array.from({ length: 6 }, (_, i) => <div key={i} className="h-12 animate-pulse rounded-lg bg-slate-100" />)}</div>;
}

function AcademicProfileDialog({ profile, isLoading, isError, retry, correctionMessage, onCorrectionMessage, onRequestCorrection, correctionPending, selected, onClose }: {
  profile?: AcademicProfile; isLoading: boolean; isError: boolean; retry: () => void; correctionMessage: string; onCorrectionMessage: (value: string) => void;
  onRequestCorrection: () => void; correctionPending: boolean; selected: boolean; onClose: () => void;
}) {
  if (!selected) return null;
  const missing = profile?.data?.missingFields ?? [];
  const labels: Record<string, string> = { tenthPercentage: "10th percentage", twelfthPercentage: "12th percentage", cgpa: "CGPA", backlogs: "active backlog count" };
  return <div className="fixed inset-0 z-50 flex items-end justify-center bg-[#142F50]/35 sm:items-center sm:p-4" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section role="dialog" aria-modal="true" aria-labelledby="academic-profile-title" className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-t-2xl border border-[#E2E8F0] bg-white shadow-2xl sm:rounded-2xl">
      <header className="flex items-start justify-between gap-4 border-b border-[#E8EDF3] px-5 py-4 sm:px-6"><div><p className="text-[10px] font-bold uppercase tracking-[0.15em] text-[#F36B21]">Academic record</p><h2 id="academic-profile-title" className="mt-1 text-lg font-bold text-[#142F50]">{profile?.student.name ?? "Student profile"}</h2><p className="mt-0.5 text-xs text-slate-500">{profile?.student.registrationNumber || profile?.student.email || "Loading student details"}</p></div><button type="button" onClick={onClose} aria-label="Close academic profile" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F36B21]/30"><X className="h-4 w-4" aria-hidden="true" /></button></header>
      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-5 sm:p-6">
        {isLoading ? <div className="space-y-3" aria-busy="true">{[0, 1, 2].map((n) => <div key={n} className="h-20 animate-pulse rounded-xl bg-slate-100" />)}</div> : isError || !profile ? <ErrorNotice text="Academic profile could not be loaded." onRetry={retry} /> : <>
          <section><SectionTitle title="Student information" icon={UsersRound} /><div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{[["Registration number", profile.student.registrationNumber], ["Department", profile.student.department], ["Programme", profile.student.program], ["Batch", profile.student.batch], ["Graduation year", profile.student.graduationYear], ["Email", profile.student.email]].map(([label, value]) => <InfoTile key={String(label)} label={String(label)} value={value ?? "Not recorded"} />)}</div></section>
          <section><SectionTitle title="Academic information" icon={GraduationCap} /><div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3"><InfoTile label="10th percentage" value={displayPercent(profile.academic.tenthPercentage)} /><InfoTile label="12th percentage" value={displayPercent(profile.academic.twelfthPercentage)} /><InfoTile label="Aggregate percentage" value={displayPercent(profile.academic.aggregatePercentage)} /><InfoTile label="Current CGPA" value={displayNumber(profile.academic.cgpa)} /><InfoTile label="Active backlogs" value={profile.academic.activeBacklogs ?? "Not recorded"} /><InfoTile label="Historical backlogs" value={profile.academic.historicalBacklogs ?? "Not recorded"} /></div>
            <div className="mt-3 overflow-x-auto rounded-xl border border-[#E8EDF3]"><table className="w-full min-w-[500px] text-left text-xs"><thead className="bg-[#F5F7FA] text-[10px] font-bold uppercase tracking-wide text-slate-500"><tr>{["Semester", "SGPA", "CGPA", "Active backlogs", "Historical backlogs"].map((label) => <th key={label} className="px-3 py-2.5">{label}</th>)}</tr></thead><tbody className="divide-y divide-[#E8EDF3]">{profile.academic.semesterResults.map((result) => <tr key={result.semester}><td className="px-3 py-2.5 font-semibold text-[#142F50]">{result.semester}</td><td className="px-3 py-2.5">{displayNumber(result.sgpa)}</td><td className="px-3 py-2.5">{displayNumber(result.cgpa)}</td><td className="px-3 py-2.5">{result.activeBacklogs ?? "—"}</td><td className="px-3 py-2.5">{result.historicalBacklogs ?? "—"}</td></tr>)}{profile.academic.semesterResults.length === 0 && <tr><td colSpan={5} className="px-3 py-5 text-center text-slate-500">No semester records were imported.</td></tr>}</tbody></table></div>
          </section>
          <section><SectionTitle title="Source and record status" icon={CalendarDays} /><div className="mt-3 grid gap-2 sm:grid-cols-2"><InfoTile label="Source" value={profile.data.sourceLabel ? `${profile.data.source} · ${profile.data.sourceLabel}` : profile.data.source.replaceAll("_", " ")} /><InfoTile label="Last synchronization" value={dateText(profile.data.lastSyncedAt)} /><InfoTile label="Status" value={profile.data.status.replaceAll("_", " ")} /><InfoTile label="Missing information" value={missing.length ? missing.map((field) => labels[field] ?? field).join(", ") : "No required fields missing"} /></div>
            {profile.data.mismatchWarnings.map((warning, index) => <p key={index} className="mt-2 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900"><MessageSquareWarning className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />{warning}</p>)}
          </section>
          <section className="rounded-xl border border-[#E8EDF3] bg-[#FBFCFD] p-4"><SectionTitle title="Request a correction or escalation" icon={MessageSquareWarning} /><p className="mt-1 text-xs leading-5 text-slate-500">Create a review case for the registrar or data steward. Official academic values cannot be edited here.</p><textarea value={correctionMessage} onChange={(event) => onCorrectionMessage(event.target.value)} maxLength={1000} rows={3} placeholder="Describe the missing or mismatched record and the correction needed" className="mt-3 w-full rounded-xl border border-[#DCE3EC] bg-white p-3 text-sm outline-none focus:border-[#F36B21] focus:ring-4 focus:ring-[#F36B21]/10" /><div className="mt-2 flex flex-wrap items-center justify-between gap-2"><span className="text-[11px] text-slate-400">{correctionMessage.length}/1000 characters</span><button type="button" disabled={correctionPending || correctionMessage.trim().length < 5} onClick={onRequestCorrection} className={cn(buttonClass, "h-9 bg-[#F36B21] px-3 text-white hover:bg-[#DF5D19]")}>{correctionPending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}Open correction case</button></div>
            {!!profile.corrections.length && <div className="mt-4 border-t border-[#E2E8F0] pt-3"><p className="text-xs font-bold text-[#142F50]">Recent correction cases</p><ul className="mt-2 space-y-2">{profile.corrections.map((caseItem) => <li key={caseItem._id} className="rounded-lg bg-white px-3 py-2 text-xs ring-1 ring-[#E8EDF3]"><span className="font-semibold text-[#142F50]">{caseItem.status.replaceAll("_", " ")}</span><span className="ml-2 text-slate-400">{dateText(caseItem.createdAt)}</span><p className="mt-1 text-slate-600">{caseItem.message}</p>{caseItem.evidence && <button type="button" onClick={() => void downloadEvidence(caseItem._id, caseItem.evidence!.originalName)} className="mt-1 font-semibold text-[#B94B12] underline">Download {caseItem.evidence.originalName}</button>}</li>)}</ul></div>}
          </section>
        </>}
      </div>
    </section>
  </div>;
}

function SectionTitle({ title, icon: Icon }: { title: string; icon: typeof GraduationCap }) { return <h3 className="flex items-center gap-2 text-sm font-bold text-[#142F50]"><Icon className="h-4 w-4 text-[#F36B21]" aria-hidden="true" />{title}</h3>; }
function InfoTile({ label, value }: { label: string; value: React.ReactNode }) { return <div className="min-w-0 rounded-xl border border-[#E8EDF3] bg-white px-3 py-2.5"><p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">{label}</p><p className="mt-1 break-words text-sm font-semibold text-[#142F50]">{value}</p></div>; }
