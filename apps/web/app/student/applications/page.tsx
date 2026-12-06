"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  ArrowRight,
  BriefcaseBusiness,
  Building2,
  CalendarDays,
  CheckCircle2,
  CircleDashed,
  Search,
  Star,
  Video,
} from "lucide-react";
import { ApplicationStatus } from "@placecampus/shared-types";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { LoadingState } from "@/components/ui/loading-state";
import { useMyApplications } from "@/features/applications/hooks/use-applications";
import { useDrives } from "@/features/drives/hooks/use-drives";

const STATUS_OPTIONS: { value: ApplicationStatus; label: string }[] = [
  { value: ApplicationStatus.APPLIED, label: "Applied" },
  { value: ApplicationStatus.UNDER_REVIEW, label: "Under Review" },
  { value: ApplicationStatus.SHORTLISTED, label: "Shortlisted" },
  { value: ApplicationStatus.FORWARDED_TO_RECRUITER, label: "Shared with recruiter" },
  { value: ApplicationStatus.RECRUITER_UNDER_REVIEW, label: "Recruiter review" },
  { value: ApplicationStatus.SELECTED_FOR_NEXT_ROUND, label: "Advanced to next round" },
  { value: ApplicationStatus.PENDING_HEAD_REVIEW, label: "Awaiting Placement Head" },
  { value: ApplicationStatus.APPROVED_BY_HEAD, label: "Approved for release" },
  { value: ApplicationStatus.WAITLISTED, label: "Waitlisted" },
  { value: ApplicationStatus.NOT_SELECTED, label: "Not selected" },
  { value: ApplicationStatus.INTERVIEW_SCHEDULED, label: "Interview Scheduled" },
  { value: ApplicationStatus.OFFER_RELEASED, label: "Offer Released" },
  { value: ApplicationStatus.SELECTED, label: "Selected" },
  { value: ApplicationStatus.REJECTED, label: "Rejected" },
  { value: ApplicationStatus.WITHDRAWN, label: "Withdrawn" },
];

const statusStyles: Record<ApplicationStatus, string> = {
  [ApplicationStatus.APPLIED]: "bg-blue-50 text-blue-700 ring-blue-100",
  [ApplicationStatus.UNDER_REVIEW]: "bg-orange-50 text-orange-800 ring-orange-100",
  [ApplicationStatus.SHORTLISTED]: "bg-emerald-50 text-emerald-800 ring-emerald-100",
  [ApplicationStatus.FORWARDED_TO_RECRUITER]: "bg-cyan-50 text-cyan-800 ring-cyan-100",
  [ApplicationStatus.RECRUITER_UNDER_REVIEW]: "bg-indigo-50 text-indigo-800 ring-indigo-100",
  [ApplicationStatus.SELECTED_FOR_NEXT_ROUND]: "bg-violet-50 text-violet-800 ring-violet-100",
  [ApplicationStatus.PENDING_HEAD_REVIEW]: "bg-amber-50 text-amber-800 ring-amber-100",
  [ApplicationStatus.APPROVED_BY_HEAD]: "bg-teal-50 text-teal-800 ring-teal-100",
  [ApplicationStatus.WAITLISTED]: "bg-yellow-50 text-yellow-800 ring-yellow-100",
  [ApplicationStatus.NOT_SELECTED]: "bg-rose-50 text-rose-700 ring-rose-100",
  [ApplicationStatus.INTERVIEW_SCHEDULED]: "bg-violet-50 text-violet-800 ring-violet-100",
  [ApplicationStatus.OFFER_RELEASED]: "bg-emerald-50 text-emerald-800 ring-emerald-100",
  [ApplicationStatus.SELECTED]: "bg-[#eaf4ee] text-[#236343] ring-[#d5e9dc]",
  [ApplicationStatus.REJECTED]: "bg-rose-50 text-rose-700 ring-rose-100",
  [ApplicationStatus.WITHDRAWN]: "bg-slate-100 text-slate-600 ring-slate-200",
};

const displayStatus = (status: ApplicationStatus) =>
  statusOptionsLabel(status);

function statusOptionsLabel(status: ApplicationStatus) {
  return STATUS_OPTIONS.find((option) => option.value === status)?.label ?? status.replaceAll("_", " ");
}

function formatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Date unavailable"
    : date.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

function CompanyMark({ src }: { src?: string }) {
  const [imageFailed, setImageFailed] = useState(false);
  return (
    <span className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-slate-100 bg-[#f4f7fb] text-[#142B4A]">
      {src && !imageFailed ? (
        <Image src={src} alt="" width={48} height={48} unoptimized onError={() => setImageFailed(true)} className="h-full w-full object-contain p-1.5" />
      ) : <Building2 className="h-6 w-6" aria-hidden="true" />}
    </span>
  );
}

function Stat({ icon: Icon, label, value }: { icon: typeof BriefcaseBusiness; label: string; value: number }) {
  return (
    <div className="flex min-w-0 flex-col items-start gap-2 px-2 sm:flex-row sm:items-center sm:gap-3 sm:px-5">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/75 text-[#142B4A] shadow-sm sm:h-10 sm:w-10 sm:rounded-xl">
        <Icon className="h-5 w-5" aria-hidden="true" />
      </span>
      <div className="min-w-0">
        <p className="text-[10px] font-medium leading-tight text-[#52657d] sm:whitespace-nowrap sm:text-xs">{label}</p>
        <p className="mt-0.5 text-xl font-bold leading-none text-[#142B4A] sm:text-2xl">{value}</p>
      </div>
    </div>
  );
}

export default function StudentApplicationsPage() {
  const applicationsQuery = useMyApplications();
  const drivesQuery = useDrives();
  const [statusFilter, setStatusFilter] = useState<ApplicationStatus | "ALL">("ALL");
  const [searchTerm, setSearchTerm] = useState("");
  const applications = applicationsQuery.data ?? [];
  const driveById = useMemo(
    () => new Map((drivesQuery.data ?? []).map((drive) => [drive.id, drive])),
    [drivesQuery.data],
  );

  const availableStatuses = STATUS_OPTIONS.filter(({ value }) =>
    applications.some((application) => application.status === value),
  );
  const filteredApplications = applications.filter((application) => {
    if (statusFilter !== "ALL" && application.status !== statusFilter) return false;
    const drive = driveById.get(application.driveId);
    const needle = searchTerm.trim().toLocaleLowerCase();
    return !needle || [application.driveId, drive?.companyName ?? "", drive?.roleTitle ?? ""]
      .some((value) => value.toLocaleLowerCase().includes(needle));
  });
  const interviewCount = applications.filter((application) =>
    application.status === ApplicationStatus.INTERVIEW_SCHEDULED,
  ).length;
  const shortlistedCount = applications.filter((application) =>
    application.status === ApplicationStatus.SHORTLISTED,
  ).length;

  if (applicationsQuery.isLoading) {
    return <div className="mx-auto max-w-[1440px] px-1"><LoadingState text="Loading your applications…" /></div>;
  }
  if (applicationsQuery.isError) {
    return <div className="mx-auto max-w-[1440px] rounded-2xl border border-slate-200 bg-white"><ErrorState title="Could not load applications" description="Your application records could not be retrieved." onRetry={() => void applicationsQuery.refetch()} /></div>;
  }

  return (
    <main className="mx-auto max-w-[1440px] space-y-5 pb-8 text-[#142B4A]">
      <section className="relative isolate overflow-hidden rounded-[24px] border border-[#ffdec6] bg-gradient-to-r from-[#fffaf6] via-[#fff2e8] to-[#ffe1c9] px-5 py-6 shadow-[0_5px_18px_rgba(20,43,74,0.05)] sm:px-8 sm:py-7 lg:flex lg:min-h-[172px] lg:items-center lg:justify-between lg:gap-8">
        <div className="pointer-events-none absolute -right-16 -top-28 -z-10 h-72 w-72 rounded-full border-[36px] border-white/25" />
        <div className="max-w-2xl">
          <p className="text-[11px] font-bold uppercase tracking-[0.19em] text-[#d84e00]">Student workspace <span aria-hidden="true">·</span> Application tracker</p>
          <h1 className="mt-2 text-3xl font-extrabold tracking-tight sm:text-[38px] sm:leading-tight">My <span className="text-[#FF6900]">Applications</span></h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-[#52657d] sm:text-base">Track your placement applications, review snapshots, and manage your progress.</p>
        </div>
        <div className="mt-6 grid grid-cols-3 divide-x divide-orange-200/80 rounded-2xl bg-white/45 py-3 lg:mt-0 lg:w-auto lg:shrink-0 lg:bg-transparent lg:py-0">
          <Stat icon={BriefcaseBusiness} label="Total applications" value={applications.length} />
          <Stat icon={Video} label="Interviews" value={interviewCount} />
          <Stat icon={Star} label="Shortlisted" value={shortlistedCount} />
        </div>
      </section>

      <section aria-label="Search and filter applications" className="rounded-2xl border border-slate-200 bg-white p-3 shadow-[0_3px_12px_rgba(20,43,74,0.04)] sm:p-4">
        <div className="flex flex-col gap-3 xl:flex-row xl:items-center">
          <label className="relative block min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-slate-500" aria-hidden="true" />
            <span className="sr-only">Search companies or roles</span>
            <input value={searchTerm} onChange={(event) => setSearchTerm(event.target.value)} placeholder="Search companies or roles…" className="h-12 w-full rounded-full border border-slate-200 bg-white pl-11 pr-4 text-sm text-[#142B4A] outline-none transition placeholder:text-slate-500 focus:border-[#FF6900] focus:ring-2 focus:ring-orange-100" />
          </label>
          <div className="flex max-w-full gap-2 overflow-x-auto pb-1 xl:pb-0" role="group" aria-label="Filter applications by status">
            <button type="button" onClick={() => setStatusFilter("ALL")} aria-pressed={statusFilter === "ALL"} className={`shrink-0 rounded-full px-4 py-2.5 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6900] ${statusFilter === "ALL" ? "bg-[#FF6900] text-white shadow-sm" : "border border-slate-200 bg-white text-[#142B4A] hover:border-orange-300 hover:bg-orange-50"}`}>All <span className={statusFilter === "ALL" ? "text-white/80" : "text-slate-500"}>{applications.length}</span></button>
            {availableStatuses.map(({ value, label }) => (
              <button key={value} type="button" onClick={() => setStatusFilter(value)} aria-pressed={statusFilter === value} className={`shrink-0 rounded-full px-4 py-2.5 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6900] ${statusFilter === value ? "bg-[#FF6900] text-white shadow-sm" : "border border-slate-200 bg-white text-[#142B4A] hover:border-orange-300 hover:bg-orange-50"}`}>{label}</button>
            ))}
          </div>
        </div>
      </section>

      {drivesQuery.isError && <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">Some company details are temporarily unavailable. Your applications are still shown.</p>}

      {filteredApplications.length === 0 ? (
        <section className="rounded-2xl border border-slate-200 bg-white px-5 shadow-sm">
          <EmptyState icon={<CircleDashed className="h-8 w-8 text-[#FF6900]" />} title={applications.length ? "No matching applications" : "No applications yet"} description={applications.length ? "Try another search or clear the selected status filter." : "Applications for placement drives you join will appear here."} action={applications.length ? <Button type="button" variant="outline" onClick={() => { setSearchTerm(""); setStatusFilter("ALL"); }}>Clear filters</Button> : <Link href="/student/drives"><Button className="bg-[#FF6900] text-white hover:bg-[#e95f00]">Browse placement drives</Button></Link>} />
        </section>
      ) : (
        <section aria-label="Your applications" className="grid grid-cols-1 gap-4 md:grid-cols-2 2xl:grid-cols-3">
          {filteredApplications.map((application) => {
            const drive = driveById.get(application.driveId);
            const rawCoverage = application.matchSnapshot?.requiredSkillCoverage;
            const coverage = typeof rawCoverage === "number" && Number.isFinite(rawCoverage)
              ? Math.min(100, Math.max(0, rawCoverage))
              : null;
            return (
              <article key={application.id} className="group flex min-w-0 flex-col rounded-[20px] border border-slate-200 bg-white p-5 shadow-[0_3px_12px_rgba(20,43,74,0.05)] transition duration-200 hover:border-orange-200 hover:shadow-[0_8px_22px_rgba(20,43,74,0.09)] sm:p-5">
                <div className="flex items-start justify-between gap-3">
                  <CompanyMark src={drive?.companyLogo} />
                  <span className={`inline-flex max-w-[65%] items-center rounded-full px-3 py-1.5 text-[11px] font-bold leading-4 ring-1 ring-inset ${statusStyles[application.status]}`}>
                    {displayStatus(application.status)}
                  </span>
                </div>
                <h2 className="mt-4 truncate text-lg font-bold tracking-tight text-[#142B4A]" title={drive?.companyName ?? undefined}>{drive?.companyName ?? `Drive ${application.driveId.slice(-6)}`}</h2>
                <p className="mt-1 min-h-5 truncate text-sm text-slate-600">{drive?.roleTitle ?? "Placement role"}</p>

                <div className="mt-4 space-y-3">
                  <p className="flex items-center gap-2 text-sm text-slate-600"><CalendarDays className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />Applied {formatDate(application.appliedAt)}</p>
                  <div>
                    <div className="mb-2 flex items-center justify-between gap-2 text-sm">
                      <span className="flex items-center gap-2 text-slate-600"><CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden="true" />Match coverage</span>
                      <span className="font-semibold text-[#142B4A]">{coverage === null ? "Not recorded" : `${coverage}%`}</span>
                    </div>
                    {coverage !== null && <div role="progressbar" aria-label="Match coverage" aria-valuemin={0} aria-valuemax={100} aria-valuenow={coverage} className="h-2 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-emerald-600 transition-[width] duration-500" style={{ width: `${coverage}%` }} /></div>}
                  </div>
                </div>
                <Link href={`/student/applications/${application.id}`} className="mt-5 inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 px-4 text-sm font-semibold text-[#142B4A] transition hover:border-orange-300 hover:bg-orange-50 hover:text-[#d84e00] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6900]">
                  View details <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                </Link>
              </article>
            );
          })}
        </section>
      )}
    </main>
  );
}
