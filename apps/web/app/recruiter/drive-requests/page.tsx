"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowRight, BriefcaseBusiness, Clock3, FileText, Plus, Search } from "lucide-react";
import { toast } from "sonner";
import { DriveRequestStatus, type DriveRequest } from "@placecampus/shared-types";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { LoadingState } from "@/components/ui/loading-state";
import { useRecruiterDriveRequests } from "@/features/drive-requests/hooks/use-drive-requests";

const statusLabel: Record<DriveRequestStatus, string> = {
  PENDING_REVIEW: "Pending review", UNDER_CLARIFICATION: "Needs your response", APPROVED: "Approved", REJECTED: "Rejected",
};
const statusTone: Record<DriveRequestStatus, string> = {
  PENDING_REVIEW: "bg-amber-50 text-amber-800", UNDER_CLARIFICATION: "bg-orange-50 text-orange-800", APPROVED: "bg-emerald-50 text-emerald-800", REJECTED: "bg-rose-50 text-rose-700",
};
const dateText = (date: string) => new Date(date).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });

export default function RecruiterDriveRequestsPage() {
  const query = useRecruiterDriveRequests();
  const [search, setSearch] = useState("");
  const requests = useMemo(() => (query.data ?? []).filter((item) => `${item.companyName} ${item.jobTitle} ${item.requestCode}`.toLowerCase().includes(search.toLowerCase().trim())), [query.data, search]);

  if (query.isLoading) return <LoadingState text="Loading drive requests…" />;
  if (query.isError) return <ErrorState title="Could not load drive requests" description="The server did not return your request history." onRetry={() => void query.refetch()} />;

  return <div className="mx-auto max-w-6xl space-y-6">
    <header className="flex flex-col gap-4 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:flex-row sm:items-end sm:justify-between sm:p-7">
      <div><p className="text-xs font-bold uppercase tracking-[.16em] text-orange-700">Recruiter workspace · approvals</p><h1 className="mt-2 text-3xl font-extrabold tracking-tight text-[#10264A]">Drive requests</h1><p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">Submit a campus hiring request and follow institutional review, questions, and approval in one place.</p></div>
      <Button asChild className="h-11 rounded-xl bg-[#FF6500] text-white hover:bg-orange-700"><Link href="/recruiter/drive-requests/new"><Plus className="mr-2 h-4 w-4" />Submit a drive request</Link></Button>
    </header>
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5"><div><h2 className="font-semibold text-[#10264A]">Your submissions</h2><p className="mt-1 text-xs text-slate-500">{requests.length} request{requests.length === 1 ? "" : "s"}</p></div><label className="relative"><span className="sr-only">Search requests</span><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search company, job or ID" className="h-10 w-full rounded-xl border border-slate-200 pl-9 pr-3 text-sm outline-none focus:border-orange-400 sm:w-72" /></label></div>
      {!requests.length ? <div className="p-6"><EmptyState icon={<BriefcaseBusiness className="h-8 w-8" />} title={search ? "No matching requests" : "No drive requests yet"} description={search ? "Try another company, role, or request ID." : "Submit your first hiring request to begin the Placement Head review process."} /></div> : <div className="divide-y divide-slate-100">{requests.map((request) => <RequestRow key={request.id} request={request} />)}</div>}
    </section>
  </div>;
}

function RequestRow({ request }: { request: DriveRequest }) {
  return <article className="grid gap-4 p-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:px-5">
    <div className="flex min-w-0 items-start gap-3"><span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-orange-50 text-orange-700"><BriefcaseBusiness className="h-5 w-5" /></span><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><h3 className="font-semibold text-[#10264A]">{request.companyName} · {request.jobTitle}</h3><span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${statusTone[request.status]}`}>{statusLabel[request.status]}</span></div><p className="mt-1 text-xs text-slate-500">{request.requestCode} · submitted {dateText(request.createdAt)}</p><div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600"><span>{request.vacancies} opening{request.vacancies === 1 ? "" : "s"}</span><span>{request.package || request.stipend || "Package not specified"}</span><span className="inline-flex items-center gap-1"><FileText className="h-3.5 w-3.5" />{request.documents.length} document{request.documents.length === 1 ? "" : "s"}</span>{request.status === DriveRequestStatus.UNDER_CLARIFICATION && <span className="inline-flex items-center gap-1 font-medium text-orange-800"><Clock3 className="h-3.5 w-3.5" />Action needed</span>}</div>{request.reviewReason && <p className="mt-2 line-clamp-2 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">{request.status === DriveRequestStatus.REJECTED ? "Review outcome: " : "Latest note: "}{request.reviewReason}</p>}</div></div>
    <Button asChild variant="outline" className="rounded-xl"><Link href={`/recruiter/drive-requests/${request.id}`}>Open request<ArrowRight className="ml-2 h-4 w-4" /></Link></Button>
  </article>;
}
