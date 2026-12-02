"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowRight, BriefcaseBusiness, CheckCircle2, Clock3, MessageCircleMore, Search, XCircle } from "lucide-react";
import { DriveRequestStatus } from "@placecampus/shared-types";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { LoadingState } from "@/components/ui/loading-state";
import { usePlacementHeadDriveRequests } from "@/features/drive-requests/hooks/use-drive-requests";
import { ApiError } from "@/lib/api-client";
import { PageHero } from "@/features/placement-head/components/head-ui";

type Filter = "ALL" | DriveRequestStatus;
const filters: { value: Filter; label: string }[] = [
  { value: "ALL", label: "All requests" }, { value: DriveRequestStatus.PENDING_REVIEW, label: "Pending review" }, { value: DriveRequestStatus.UNDER_CLARIFICATION, label: "Under clarification" }, { value: DriveRequestStatus.APPROVED, label: "Approved" }, { value: DriveRequestStatus.REJECTED, label: "Rejected" },
];
const label: Record<DriveRequestStatus, string> = { PENDING_REVIEW: "Pending review", UNDER_CLARIFICATION: "Under clarification", APPROVED: "Approved", REJECTED: "Rejected" };
const tone: Record<DriveRequestStatus, string> = { PENDING_REVIEW: "bg-amber-50 text-amber-800", UNDER_CLARIFICATION: "bg-orange-50 text-orange-800", APPROVED: "bg-emerald-50 text-emerald-800", REJECTED: "bg-rose-50 text-rose-700" };

export default function PlacementHeadRequestsPage() {
  const [filter, setFilter] = useState<Filter>("ALL");
  const [search, setSearch] = useState("");
  const query = usePlacementHeadDriveRequests(filter === "ALL" ? undefined : filter);
  const allQuery = usePlacementHeadDriveRequests();
  const rows = useMemo(() => (query.data ?? []).filter((item) => `${item.companyName} ${item.jobTitle} ${item.requestCode} ${item.recruiterName ?? ""}`.toLowerCase().includes(search.trim().toLowerCase())), [query.data, search]);
  const counts = useMemo(() => Object.fromEntries(filters.slice(1).map(({ value }) => [value, (allQuery.data ?? []).filter((item) => item.status === value).length])) as Record<DriveRequestStatus, number>, [allQuery.data]);
  const pageHeader = <PageHero eyebrow="Recruiter management" title="Recruiter" highlight="Requests" description="Review company hiring proposals, exchange clarifications, and approve requests into linked draft placement drives." icon={BriefcaseBusiness}/>;
  if (query.isLoading) return <div className="mx-auto w-full max-w-[1440px] space-y-5">{pageHeader}<LoadingState text="Loading recruiter requests…" /></div>;
  if (query.isError) {
    const description = query.error instanceof ApiError
      ? query.error.status === 0
        ? "Could not connect to the PlaceCampus API. Check that the API service is running and that NEXT_PUBLIC_API_URL points to it."
        : `The PlaceCampus API returned ${query.error.status}: ${query.error.message}`
      : query.error instanceof Error
        ? query.error.message
        : "The review queue could not be retrieved from the server.";
    return <div className="mx-auto w-full max-w-[1440px] space-y-5">{pageHeader}<ErrorState title="Could not load recruiter requests" description={description} onRetry={() => void query.refetch()} /></div>;
  }
  return <div className="mx-auto w-full max-w-[1440px] space-y-5">
    {pageHeader}
    <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{([DriveRequestStatus.PENDING_REVIEW, DriveRequestStatus.UNDER_CLARIFICATION, DriveRequestStatus.APPROVED, DriveRequestStatus.REJECTED] as const).map((status, index) => { const Icon = [Clock3, MessageCircleMore, CheckCircle2, XCircle][index]; return <button key={status} type="button" onClick={() => setFilter(filter === status ? "ALL" : status)} aria-pressed={filter === status} className={`rounded-2xl border bg-white p-4 text-left shadow-sm transition hover:border-orange-200 ${filter === status ? "border-orange-300 ring-2 ring-orange-100" : "border-slate-200"}`}><div className="flex items-center justify-between"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-50 text-orange-700"><Icon className="h-5 w-5"/></span><span className="text-2xl font-bold tabular-nums text-[#10264A]">{allQuery.isLoading ? "—" : counts[status]}</span></div><p className="mt-3 text-sm font-semibold text-[#10264A]">{label[status]}</p></button>; })}</section>
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"><div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5"><div className="flex flex-wrap gap-1">{filters.map((item) => <button key={item.value} type="button" onClick={() => setFilter(item.value)} aria-pressed={filter === item.value} className={`rounded-lg px-3 py-2 text-xs font-semibold transition ${filter === item.value ? "bg-orange-50 text-orange-800" : "text-slate-500 hover:bg-slate-50 hover:text-slate-800"}`}>{item.label}</button>)}</div><label className="relative"><span className="sr-only">Search requests</span><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"/><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search company, role, recruiter" className="h-10 w-full rounded-xl border border-slate-200 pl-9 pr-3 text-sm outline-none focus:border-orange-400 sm:w-72"/></label></div>
      {!rows.length ? <div className="p-6"><EmptyState icon={<BriefcaseBusiness className="h-8 w-8"/>} title={search ? "No matching requests" : "No requests in this view"} description={search ? "Try a different company, recruiter, role, or request ID." : "New recruiter submissions will appear here for review."}/></div> : <div className="divide-y divide-slate-100">{rows.map((item) => <article key={item.id} className="grid gap-4 p-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:px-5"><div className="flex min-w-0 items-start gap-3"><span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-orange-50 text-orange-700"><BriefcaseBusiness className="h-5 w-5"/></span><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><h2 className="font-semibold text-[#10264A]">{item.companyName} · {item.jobTitle}</h2><span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${tone[item.status]}`}>{label[item.status]}</span></div><p className="mt-1 text-xs text-slate-500">{item.requestCode} · {item.recruiterName || "Recruiter"}{item.recruiterEmail ? ` · ${item.recruiterEmail}` : ""} · {new Date(item.createdAt).toLocaleDateString()}</p><div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600"><span>{item.package || item.stipend || "Compensation not specified"}</span><span>{item.vacancies} openings</span><span>{item.eligibleDepartments.join(", ") || "All departments"}</span><span>{item.documents.length} documents</span></div></div></div><Button asChild variant="outline" className="rounded-xl"><Link href={`/placement-head/requests/${item.id}`}>Review request<ArrowRight className="ml-2 h-4 w-4"/></Link></Button></article>)}</div>}
    </section>
  </div>;
}
