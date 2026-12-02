"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowUpRight, BriefcaseBusiness, CalendarDays, CheckCircle2, LoaderCircle, Search, UsersRound } from "lucide-react";
import { toast } from "sonner";
import { DriveStatus, type PlacementDrive } from "@placecampus/shared-types";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { LoadingState } from "@/components/ui/loading-state";
import { usePlacementDrives, usePublishDrive } from "@/features/drives/hooks/use-drives";
import { PageHero } from "@/features/placement-head/components/head-ui";

type StatusFilter = "ALL" | DriveStatus;
const chip: Record<DriveStatus, string> = { DRAFT: "bg-slate-100 text-slate-700", PUBLISHED: "bg-emerald-50 text-emerald-800", CLOSED: "bg-blue-50 text-blue-800", CANCELLED: "bg-rose-50 text-rose-700" };

export default function PlacementHeadDrivesPage() {
  const query = usePlacementDrives();
  const publish = usePublishDrive();
  const [status, setStatus] = useState<StatusFilter>("ALL");
  const [search, setSearch] = useState("");
  const drives = useMemo(() => (query.data ?? []).filter((drive) => (status === "ALL" || drive.status === status) && `${drive.companyName} ${drive.roleTitle} ${drive.location ?? ""}`.toLowerCase().includes(search.toLowerCase().trim())), [query.data, status, search]);
  const pageHeader = <PageHero eyebrow="Recruiter management" title="Placement" highlight="Drives" description="Manage shared drive records. Approved recruiter requests become linked draft drives, ready for scheduling and publication." icon={BriefcaseBusiness}>
    <Link href="/placement-head/requests" className="inline-flex h-10 max-w-full items-center justify-center gap-2 rounded-xl border border-orange-200 bg-white/80 px-4 text-sm font-semibold text-orange-800 transition hover:bg-orange-50">Review recruiter requests<ArrowUpRight className="h-4 w-4 shrink-0"/></Link>
  </PageHero>;
  if (query.isLoading) return <div className="mx-auto w-full max-w-[1440px] space-y-5">{pageHeader}<LoadingState text="Loading placement drives…"/></div>;
  if (query.isError) return <div className="mx-auto w-full max-w-[1440px] space-y-5">{pageHeader}<ErrorState title="Could not load placement drives" description="Drive data could not be retrieved from the placement service." onRetry={() => void query.refetch()}/></div>;
  async function publishDrive(drive: PlacementDrive) {
    if (!window.confirm(`Publish ${drive.companyName} — ${drive.roleTitle} to eligible students?`)) return;
    try { await publish.mutateAsync(drive.id); toast.success("Placement drive published to students."); }
    catch (error) { toast.error(error instanceof Error ? error.message : "The drive could not be published."); }
  }
  const counts = (query.data ?? []).reduce((result, drive) => { result[drive.status] += 1; return result; }, { DRAFT: 0, PUBLISHED: 0, CLOSED: 0, CANCELLED: 0 } as Record<DriveStatus, number>);
  return <div className="mx-auto w-full max-w-[1440px] space-y-5">
    {pageHeader}
    <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{(["DRAFT", "PUBLISHED", "CLOSED", "CANCELLED"] as DriveStatus[]).map((key) => <button key={key} type="button" onClick={() => setStatus(status === key ? "ALL" : key)} aria-pressed={status === key} className={`rounded-2xl border bg-white p-4 text-left shadow-sm ${status === key ? "border-orange-300 ring-2 ring-orange-100" : "border-slate-200"}`}><div className="flex items-center justify-between"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-50 text-orange-700"><BriefcaseBusiness className="h-5 w-5"/></span><span className="text-2xl font-bold tabular-nums text-[#10264A]">{counts[key]}</span></div><p className="mt-3 text-sm font-semibold text-[#10264A]">{key === "DRAFT" ? "Drafts" : `${key[0]}${key.slice(1).toLowerCase()} drives`}</p></button>)}</section>
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"><div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:justify-between"><h2 className="font-semibold text-[#10264A]">Drive directory <span className="ml-2 text-xs font-normal text-slate-500">{drives.length} records</span></h2><label className="relative"><span className="sr-only">Search drives</span><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"/><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search company, role, location" className="h-10 w-full rounded-xl border border-slate-200 pl-9 pr-3 text-sm outline-none focus:border-orange-400 sm:w-72"/></label></div>
      {!drives.length ? <div className="p-6"><EmptyState icon={<BriefcaseBusiness className="h-8 w-8"/>} title="No drives found" description="Approved recruiter submissions create draft drives here, alongside existing placement records."/></div> : <div className="divide-y divide-slate-100">{drives.map((drive) => <article key={drive.id} className="grid gap-4 p-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:px-5"><div className="flex min-w-0 items-start gap-3"><span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-orange-50 text-orange-700"><BriefcaseBusiness className="h-5 w-5"/></span><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><h3 className="font-semibold text-[#10264A]">{drive.companyName} · {drive.roleTitle}</h3><span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${chip[drive.status]}`}>{drive.status}</span></div><p className="mt-1 text-xs text-slate-500">{drive.package || "Compensation not specified"} · {drive.location || "Location not specified"}{drive.driveRequestId ? ` · Request ${drive.driveRequestId}` : ""}</p><div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600"><span className="inline-flex items-center gap-1"><UsersRound className="h-3.5 w-3.5"/>Eligible: {drive.requirements.allowedDepartments?.join(", ") || "All departments"}</span><span className="inline-flex items-center gap-1"><CalendarDays className="h-3.5 w-3.5"/>Applications: {drive.applicationStart || "TBD"} – {drive.applicationDeadline || "TBD"}</span></div></div></div><div className="flex flex-wrap gap-2">{drive.status === DriveStatus.DRAFT && <Button type="button" disabled={publish.isPending} onClick={() => void publishDrive(drive)} className="rounded-xl bg-[#FF6500] text-white hover:bg-orange-700">{publish.isPending ? <LoaderCircle className="mr-2 h-4 w-4 animate-spin"/> : <CheckCircle2 className="mr-2 h-4 w-4"/>}Publish drive</Button>}<Link href={`/placement-head/requests${drive.driveRequestId ? `/${drive.driveRequestId}` : ""}`} aria-label={drive.driveRequestId ? "Open source request" : "Open recruiter requests"} className="inline-flex h-10 items-center rounded-xl border border-slate-200 px-3 text-sm font-semibold text-[#10264A] hover:bg-slate-50">{drive.driveRequestId ? "Source request" : "Requests"}</Link></div></article>)}</div>}
    </section>
  </div>;
}
