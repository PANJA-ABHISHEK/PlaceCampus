"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { usePlacementDrives, usePlacementEligibilitySummary } from "@/features/drives/hooks/use-drives";
import { usePlacementApplicationsSummary } from "@/features/applications/hooks/use-applications";
import { Button } from "@/components/ui/button";
import {
  ArrowRight,
  BriefcaseBusiness,
  CalendarDays,
  ChevronDown,
  CircleCheck,
  Clock3,
  Filter,
  LockKeyhole,
  RefreshCw,
  Search,
  UsersRound,
} from "lucide-react";
import { DriveStatus } from "@placecampus/shared-types";
import { PlacementPageHeader } from '@/features/placement-operations/components/placement-ui';
import { usePlacementOfficerCorrectionRequests } from '@/features/drive-requests/hooks/use-drive-requests';

const statuses = [
  { value: "ALL", label: "All Drives" },
  { value: DriveStatus.DRAFT, label: "Awaiting Publication" },
  { value: DriveStatus.SCHEDULED, label: "Scheduled" },
  { value: DriveStatus.PUBLISHED, label: "Published" },
  { value: DriveStatus.CLOSED, label: "Closed / Completed" },
  { value: DriveStatus.CANCELLED, label: "Cancelled" },
  { value: "CHANGES_REQUESTED", label: "Rejected / Changes Requested" },
];

type SortMode = "upcoming" | "recent" | "company";

function formatDate(value?: string) {
  if (!value) return "Date not announced";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Date not announced";
  return date.toLocaleDateString(undefined, {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function driveTimestamp(value?: string) {
  if (!value) return Number.POSITIVE_INFINITY;
  const time = new Date(value).getTime();
  return Number.isNaN(time) ? Number.POSITIVE_INFINITY : time;
}

function compareDates(left?: string, right?: string, newestFirst = false) {
  const leftTime = driveTimestamp(left);
  const rightTime = driveTimestamp(right);
  const leftMissing = !Number.isFinite(leftTime);
  const rightMissing = !Number.isFinite(rightTime);
  if (leftMissing && rightMissing) return 0;
  if (leftMissing) return 1;
  if (rightMissing) return -1;
  return newestFirst ? rightTime - leftTime : leftTime - rightTime;
}

function statusStyles(status: string) {
  switch (status) {
    case DriveStatus.PUBLISHED:
      return "bg-emerald-50 text-emerald-700 ring-emerald-100";
    case DriveStatus.DRAFT:
      return "bg-[#FFF3EB] text-[#D94A08] ring-[#FFD8C2]";
    case DriveStatus.SCHEDULED:
      return "bg-blue-50 text-blue-700 ring-blue-100";
    case DriveStatus.CLOSED:
      return "bg-[#EEF2F6] text-[#536A84] ring-[#DCE4ED]";
    case DriveStatus.CANCELLED:
      return "bg-rose-50 text-rose-700 ring-rose-100";
    default:
      return "bg-[#EEF2F6] text-[#536A84] ring-[#DCE4ED]";
  }
}

function statusLabel(status: string) {
  if (status === DriveStatus.DRAFT) return "Awaiting publication";
  if (status === DriveStatus.SCHEDULED) return "Scheduled";
  return status.toLocaleLowerCase();
}

export default function PlacementDrivesPage() {
  const { data: drives, isLoading, isError, refetch, isFetching } = usePlacementDrives();
  const correctionRequests = usePlacementOfficerCorrectionRequests();
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [departmentFilter, setDepartmentFilter] = useState("ALL");
  const [dateFilter, setDateFilter] = useState("ALL");
  const [search, setSearch] = useState("");
  const [sortMode, setSortMode] = useState<SortMode>("upcoming");
  const allDrives = useMemo(() => drives ?? [], [drives]);
  const departments = useMemo(() => Array.from(new Set(allDrives.flatMap((drive) => drive.requirements?.allowedDepartments ?? []))).sort(), [allDrives]);
  const eligibleSummary = usePlacementEligibilitySummary(allDrives.map((drive) => drive.id));
  const applicationsSummary = usePlacementApplicationsSummary(allDrives.map((drive) => drive.id));
  const applicationCounts = useMemo(() => applicationsSummary.applications.reduce<Record<string, number>>((counts, application) => {
    const id = String(application.driveId);
    counts[id] = (counts[id] ?? 0) + 1;
    return counts;
  }, {}), [applicationsSummary.applications]);

  const filteredDrives = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    const result = allDrives.filter((drive) => {
      if (statusFilter !== "ALL" && drive.status !== statusFilter) return false;
      if (departmentFilter !== "ALL" && !drive.requirements?.allowedDepartments?.includes(departmentFilter)) return false;
      if (dateFilter !== "ALL") {
        const timestamp = driveTimestamp(drive.driveDate);
        const today = new Date(); today.setHours(0, 0, 0, 0);
        if (!Number.isFinite(timestamp) || (dateFilter === "UPCOMING" ? timestamp < today.getTime() : timestamp >= today.getTime())) return false;
      }
      return !query ||
        drive.companyName.toLocaleLowerCase().includes(query) ||
        drive.roleTitle.toLocaleLowerCase().includes(query);
    });

    return result.sort((a, b) => {
      if (sortMode === "recent") {
        return compareDates(a.createdAt, b.createdAt, true);
      }
      if (sortMode === "company") {
        return a.companyName.localeCompare(b.companyName) || a.roleTitle.localeCompare(b.roleTitle);
      }
      const aDate = driveTimestamp(a.driveDate);
      const bDate = driveTimestamp(b.driveDate);
      const aHasDate = Number.isFinite(aDate);
      const bHasDate = Number.isFinite(bDate);
      if (aHasDate !== bHasDate) return aHasDate ? -1 : 1;
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const aUpcoming = aDate >= today.getTime();
      const bUpcoming = bDate >= today.getTime();
      if (aUpcoming !== bUpcoming) return aUpcoming ? -1 : 1;
      return aUpcoming
        ? compareDates(a.driveDate, b.driveDate)
        : compareDates(b.driveDate, a.driveDate);
    });
  }, [allDrives, search, statusFilter, departmentFilter, dateFilter, sortMode]);

  const clearFilters = () => {
    setSearch("");
    setStatusFilter("ALL");
    setDepartmentFilter("ALL");
    setDateFilter("ALL");
    setSortMode("upcoming");
  };

  const kpis = [
    { label: "Total Drives", value: allDrives.length, icon: BriefcaseBusiness, tone: "orange" },
    { label: "Published", value: allDrives.filter((drive) => drive.status === DriveStatus.PUBLISHED).length, icon: CircleCheck, tone: "green" },
    { label: "Scheduled", value: allDrives.filter((drive) => drive.status === DriveStatus.SCHEDULED).length, icon: CalendarDays, tone: "orange" },
    { label: "Closed", value: allDrives.filter((drive) => drive.status === DriveStatus.CLOSED).length, icon: LockKeyhole, tone: "navy" },
  ] as const;

  return (
    <div className="space-y-5 pb-8 sm:space-y-6">
      <PlacementPageHeader section="Recruitment" context="Recruitment Management" title="Placement Drives" description="Manage Placement Head approved recruitment opportunities and publish them to eligible students." />

      <section aria-label="Placement drive statistics" className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {kpis.map(({ label, value, icon: Icon, tone }) => (
          <article key={label} className="flex min-h-[88px] items-center gap-3 rounded-2xl border border-[#E3E8EF] bg-white px-3.5 py-3 shadow-[0_3px_12px_rgba(20,46,82,0.045)] transition-shadow hover:shadow-[0_7px_18px_rgba(20,46,82,0.08)] sm:gap-3.5 sm:px-4">
            <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${tone === "green" ? "bg-emerald-50 text-emerald-700" : tone === "navy" ? "bg-[#EEF2F7] text-[#365273]" : "bg-[#FFF0E7] text-[#FF5A0A]"}`}>
              <Icon className="h-[19px] w-[19px]" strokeWidth={2.1} aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-medium text-[#687C96] sm:text-[13px]">{label}</p>
              <p className="mt-0.5 text-[25px] font-bold leading-none tracking-tight text-[#142E52] tabular-nums">{isLoading || isError ? "..." : value}</p>
            </div>
          </article>
        ))}
      </section>

      <section aria-label="Search and filter placement drives" className="rounded-2xl border border-[#E3E8EF] bg-white p-3.5 shadow-[0_3px_12px_rgba(20,46,82,0.045)] sm:p-4">
        <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
          <label className="relative block w-full xl:max-w-sm">
            <span className="sr-only">Search company name or job role</span>
            <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8291A5]" aria-hidden="true" />
            <input
              type="search"
              placeholder="Search by company or role..."
              className="h-11 w-full rounded-xl border border-[#E0E6ED] bg-white pl-10 pr-3 text-sm text-[#193354] outline-none transition placeholder:text-[#91A0B2] hover:border-[#C9D3DF] focus:border-[#FF5A0A] focus:ring-2 focus:ring-[#FF5A0A]/15"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </label>

          <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-center xl:justify-end">
            <div className="flex min-w-0 items-center gap-2">
              <Filter className="hidden h-4 w-4 shrink-0 text-[#687C96] sm:block" aria-hidden="true" />
              <div role="group" aria-label="Filter by status" className="flex max-w-full gap-1 overflow-x-auto rounded-xl bg-[#F2F4F7] p-1">
                {statuses.map((status) => {
                  const active = statusFilter === status.value;
                  return (
                    <button
                      key={status.value}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setStatusFilter(status.value)}
                      className={`shrink-0 rounded-lg px-3 py-2 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5A0A]/40 sm:px-3.5 sm:text-sm ${
                        active
                          ? "bg-white text-[#E94E05] shadow-sm"
                          : "text-[#193354] hover:bg-white hover:text-[#E94E05]"
                      }`}
                    >
                      {status.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <label className="flex h-11 shrink-0 items-center gap-2 rounded-xl border border-[#E0E6ED] bg-white px-3 text-sm text-[#193354]">
              <span className="sr-only">Filter by department</span>
              <select aria-label="Filter by department" value={departmentFilter} onChange={(event) => setDepartmentFilter(event.target.value)} className="max-w-40 bg-transparent outline-none">
                <option value="ALL">All departments</option>{departments.map((department) => <option key={department} value={department}>{department}</option>)}
              </select>
            </label>
            <label className="flex h-11 shrink-0 items-center gap-2 rounded-xl border border-[#E0E6ED] bg-white px-3 text-sm text-[#193354]">
              <span className="sr-only">Filter by recruitment date</span>
              <select aria-label="Filter by recruitment date" value={dateFilter} onChange={(event) => setDateFilter(event.target.value)} className="bg-transparent outline-none">
                <option value="ALL">Any recruitment date</option><option value="UPCOMING">Upcoming</option><option value="PAST">Past</option>
              </select>
            </label>

            <label className="flex h-11 shrink-0 items-center gap-2 rounded-xl border border-[#E0E6ED] bg-white px-3 text-sm text-[#193354] transition hover:border-[#C9D3DF] focus-within:border-[#FF5A0A] focus-within:ring-2 focus-within:ring-[#FF5A0A]/15">
              <span className="sr-only">Sort placement drives</span>
              <select
                aria-label="Sort placement drives"
                value={sortMode}
                onChange={(event) => setSortMode(event.target.value as SortMode)}
                className="h-full min-w-0 flex-1 appearance-none bg-transparent pr-1 outline-none"
              >
                <option value="upcoming">Upcoming first</option>
                <option value="recent">Recently created</option>
                <option value="company">Company name</option>
              </select>
              <ChevronDown className="h-4 w-4 text-[#687C96]" aria-hidden="true" />
            </label>
          </div>
        </div>
      </section>

      {statusFilter === "CHANGES_REQUESTED" ? (
        <section className="rounded-2xl border border-[#E3E8EF] bg-white p-4 shadow-[0_3px_12px_rgba(20,46,82,0.045)] sm:p-5">
          <h2 className="font-bold text-[#142E52]">Rejected and returned requests</h2>
          <p className="mt-1 text-sm text-[#687C96]">Requests from this list are not visible to students. Revised requests require Placement Head approval again.</p>
          {correctionRequests.isLoading ? <p className="py-8 text-center text-sm text-slate-500">Loading requests…</p> : correctionRequests.isError ? <p role="alert" className="py-8 text-center text-sm text-rose-700">Correction requests could not be loaded.</p> : correctionRequests.data?.length ? <ul className="mt-4 divide-y divide-slate-100">{correctionRequests.data.filter((request) => !search.trim() || `${request.companyName} ${request.jobTitle} ${request.requestCode}`.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase())).map((request) => <li key={request.id} className="py-4"><div className="flex flex-wrap items-start justify-between gap-3"><div><p className="font-semibold text-[#142E52]">{request.companyName} · {request.jobTitle}</p><p className="mt-1 text-xs text-slate-500">{request.requestCode} · {request.status === "REJECTED" ? "Rejected" : "Changes requested"} · {request.recruiterName || request.contactName}</p></div><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${request.status === "REJECTED" ? "bg-rose-50 text-rose-700" : "bg-amber-50 text-amber-800"}`}>{request.status === "REJECTED" ? "Rejected" : "Awaiting recruiter changes"}</span></div>{request.reviewReason && <p className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-700">{request.reviewReason}</p>}</li>)}</ul> : <p className="py-10 text-center text-sm text-slate-500">No rejected or returned requests.</p>}
        </section>
      ) : isError ? (
        <section role="alert" className="rounded-2xl border border-[#E3E8EF] bg-white px-6 py-12 text-center shadow-[0_3px_12px_rgba(20,46,82,0.045)]">
          <BriefcaseBusiness className="mx-auto h-9 w-9 text-[#9AA9BA]" aria-hidden="true" />
          <h2 className="mt-4 text-lg font-semibold text-[#142E52]">We couldn’t load placement drives</h2>
          <p className="mt-1 text-sm text-[#687C96]">Check your connection and try again.</p>
          <Button onClick={() => void refetch()} disabled={isFetching} className="mt-5 rounded-xl bg-[#FF5A0A] text-white hover:bg-[#E94E05]">
            <RefreshCw className={`h-4 w-4 ${isFetching ? "animate-spin" : ""}`} /> Try again
          </Button>
        </section>
      ) : isLoading ? (
        <div aria-label="Loading placement drives" aria-busy="true" className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }, (_, index) => (
            <div key={index} className="min-h-[228px] animate-pulse rounded-2xl border border-[#E3E8EF] bg-white p-5 shadow-sm">
              <div className="flex items-start justify-between gap-4"><div className="h-6 w-2/3 rounded bg-slate-100" /><div className="h-6 w-20 rounded-full bg-slate-100" /></div>
              <div className="mt-3 h-4 w-3/5 rounded bg-slate-100" />
              <div className="mt-7 space-y-3"><div className="h-4 w-1/2 rounded bg-slate-100" /><div className="h-4 w-2/3 rounded bg-slate-100" /></div>
              <div className="mt-7 border-t border-slate-100 pt-4"><div className="h-4 w-40 rounded bg-slate-100" /></div>
            </div>
          ))}
        </div>
      ) : allDrives.length === 0 ? (
        <section className="rounded-2xl border border-[#E3E8EF] bg-white px-6 py-12 text-center shadow-[0_3px_12px_rgba(20,46,82,0.045)] sm:py-14">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FFF0E7] text-[#FF5A0A]"><BriefcaseBusiness className="h-6 w-6" aria-hidden="true" /></span>
          <h2 className="mt-4 text-lg font-semibold text-[#142E52]">No placement drives yet</h2>
          <p className="mx-auto mt-1 max-w-md text-sm leading-6 text-[#687C96]">Approved recruiter requests will appear here when the Placement Head approves them.</p>
        </section>
      ) : filteredDrives.length === 0 ? (
        <section className="rounded-2xl border border-[#E3E8EF] bg-white px-6 py-12 text-center shadow-[0_3px_12px_rgba(20,46,82,0.045)]">
          <Search className="mx-auto h-8 w-8 text-[#9AA9BA]" aria-hidden="true" />
          <h2 className="mt-4 text-lg font-semibold text-[#142E52]">No matching drives found</h2>
          <p className="mt-1 text-sm text-[#687C96]">Try another company name, job role, or status filter.</p>
          <button type="button" onClick={clearFilters} className="mt-4 text-sm font-semibold text-[#FF5A0A] transition hover:text-[#D94705]">Clear filters</button>
        </section>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3 xl:gap-5">
          {filteredDrives.map((drive) => {
            const departments = drive.requirements?.allowedDepartments ?? [];
            return (
              <Link
                key={drive.id}
                href={`/placement/drives/${drive.id}`}
                aria-label={`View ${drive.companyName} ${drive.roleTitle} drive details`}
                className="group block h-full rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5A0A] focus-visible:ring-offset-2"
              >
                <article className="flex h-full min-h-[228px] flex-col rounded-2xl border border-[#E3E8EF] bg-white p-4 shadow-[0_3px_12px_rgba(20,46,82,0.045)] transition-all duration-200 group-hover:-translate-y-0.5 group-hover:border-[#FFC9AA] group-hover:shadow-[0_10px_24px_rgba(20,46,82,0.09)] sm:p-5">
                  <div className="flex min-h-[52px] items-start justify-between gap-3">
                    <div className="flex min-w-0 items-start gap-3"><span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-[#FFF0E7] text-[#FF5A0A]">{drive.companyLogo ? <img src={drive.companyLogo} alt="" className="h-full w-full object-contain" /> : <BriefcaseBusiness className="h-5 w-5" aria-hidden="true" />}</span><h2 className="line-clamp-2 text-lg font-bold leading-6 text-[#142E52] transition-colors group-hover:text-[#D94705] sm:text-xl">{drive.companyName}</h2></div>
                    <span className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold capitalize ring-1 ring-inset ${statusStyles(drive.status)}`}>
                      {statusLabel(drive.status)}
                    </span>
                  </div>
                  <p className="mt-1 line-clamp-2 min-h-10 text-sm font-medium leading-5 text-[#526985]">{drive.roleTitle}</p>
                  <p className="mt-1 text-sm font-semibold text-[#193354]">{drive.package || (drive.minimumPackage != null ? `${drive.minimumPackage}${drive.maximumPackage != null ? `–${drive.maximumPackage}` : "+"}` : "Package not specified")}</p>

                  <div className="mt-4 space-y-2.5 text-sm text-[#687C96]">
                    <div className="flex items-start gap-2.5">
                      <CalendarDays className="mt-0.5 h-4 w-4 shrink-0 text-[#687C96]" aria-hidden="true" />
                      <span>{formatDate(drive.driveDate)}</span>
                    </div>
                    {drive.applicationDeadline && (
                      <div className="flex items-start gap-2.5">
                        <Clock3 className="mt-0.5 h-4 w-4 shrink-0 text-[#687C96]" aria-hidden="true" />
                        <span>Apply by {formatDate(drive.applicationDeadline)}</span>
                      </div>
                    )}
                    {drive.approvedAt && <div className="text-xs text-slate-500">Placement Head approval: {formatDate(drive.approvedAt)}{drive.approvedBy && typeof drive.approvedBy === "object" ? ` · ${drive.approvedBy.fullName}` : ""}</div>}
                    <div className="flex items-start gap-2.5">
                      <UsersRound className="mt-0.5 h-4 w-4 shrink-0 text-[#687C96]" aria-hidden="true" />
                      <span className="line-clamp-2">{departments.length ? departments.join(", ") : "All departments"}</span>
                    </div>
                    <div className="flex items-center justify-between border-t border-[#EDF0F4] pt-2 text-xs">
                      <span>Eligible students: {eligibleSummary.isLoading ? "…" : eligibleSummary.byDrive[drive.id] ?? 0}</span>
                      <span>Applications: {applicationsSummary.isLoading ? "…" : applicationCounts[drive.id] ?? 0}</span>
                    </div>
                  </div>

                  <div className="mt-auto border-t border-[#EDF0F4] pt-3.5">
                    <span className="inline-flex items-center gap-2 text-sm font-semibold text-[#FF5A0A] transition-colors group-hover:text-[#D94705]">
                      View Drive Details <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                    </span>
                  </div>
                </article>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
