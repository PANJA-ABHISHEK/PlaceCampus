/* eslint-disable @typescript-eslint/no-explicit-any */
'use client';

import Link from 'next/link';
import { format } from 'date-fns';
import {
  ArrowRight,
  BriefcaseBusiness,
  CalendarDays,
  Check,
  Clock3,
  FileText,
  GraduationCap,
  Send,
  Users,
  Zap,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { usePlacementDrives, usePlacementEligibilitySummary } from '@/features/drives/hooks/use-drives';
import { ApplicationStatus, DriveStatus } from '@placecampus/shared-types';
import { usePlacementApplicationsSummary } from '@/features/applications/hooks/use-applications';
import { usePlacementInterviews, usePlacementOffers, usePlacementOverview } from '@/features/placement-operations/hooks';
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '@/lib/api-client';
import { PlacementPageHeader } from '@/features/placement-operations/components/placement-ui';

const dateLabel = (value?: string) => {
  if (!value) return 'Date not set';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : format(date, 'MMM d, yyyy');
};

function normalizeStudentList(payload: unknown): any[] {
  if (Array.isArray(payload)) return payload;
  if (!payload || typeof payload !== 'object') return [];
  const record = payload as { items?: unknown; students?: unknown; data?: unknown };
  if (Array.isArray(record.items)) return record.items;
  if (Array.isArray(record.students)) return record.students;
  if (Array.isArray(record.data)) return record.data;
  if (record.data && typeof record.data === 'object') return normalizeStudentList(record.data);
  return [];
}

const statusStyle: Record<string, string> = {
  [DriveStatus.PUBLISHED]: 'bg-emerald-50 text-emerald-700 ring-emerald-600/15',
  [DriveStatus.DRAFT]: 'bg-orange-50 text-orange-700 ring-orange-600/15',
  [DriveStatus.CLOSED]: 'bg-slate-100 text-slate-600 ring-slate-500/15',
  [DriveStatus.CANCELLED]: 'bg-rose-50 text-rose-700 ring-rose-600/15',
};

export default function PlacementDashboardPage() {
  const { data: drives, isLoading, isError, refetch } = usePlacementDrives();
  const allDrives = drives ?? [];
  const overviewQuery = usePlacementOverview();
  const overview = overviewQuery.data;
  const applicationsQuery = usePlacementApplicationsSummary(allDrives.map((drive) => drive.id));
  const eligibleSummary = usePlacementEligibilitySummary(allDrives.filter((drive) => drive.status === DriveStatus.PUBLISHED).map((drive) => drive.id));
  const interviewsQuery = usePlacementInterviews({ status: 'SCHEDULED', limit: '100' });
  const offersQuery = usePlacementOffers({ limit: '100' });
  const studentsQuery = useQuery({ queryKey: ['placement', 'students'], queryFn: async () => normalizeStudentList(await apiClient.get<unknown>('/placement/students')), staleTime: 30_000 });
  const applicationTotalsError = isError || applicationsQuery.isError;
  const applicationCount = applicationsQuery.applications.length;
  const needsReviewCount = applicationsQuery.applications.filter(
    (application) => application.status === ApplicationStatus.APPLIED || application.status === ApplicationStatus.UNDER_REVIEW,
  ).length;
  const shortlistStatuses = new Set<string>([
    ApplicationStatus.SHORTLISTED,
    ApplicationStatus.INTERVIEW_SCHEDULED,
    ApplicationStatus.OFFER_RELEASED,
    ApplicationStatus.SELECTED,
  ]);
  const activeCount = allDrives.filter((drive) => drive.status === DriveStatus.PUBLISHED).length;
  const draftCount = allDrives.filter((drive) => drive.status === DriveStatus.DRAFT).length;
  const recentDrives = [...allDrives]
    .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
    .slice(0, 5);
  const today = format(new Date(), 'EEEE, MMMM d, yyyy');
  const cohortYear = overview?.stats?.cohortYear ?? ((studentsQuery.data ?? []).reduce((max, student) => Math.max(max, Number(student.graduationYear) || 0), 0) || null);
  const cohortStudents = cohortYear ? (studentsQuery.data ?? []).filter((student) => Number(student.graduationYear) === Number(cohortYear)) : [];
  const joinedStudentIds = new Set((offersQuery.data?.items ?? []).filter((offer: any) => offer.status === 'JOINED').map((offer: any) => String(offer.studentId)));
  const fallbackPlacementPercentage = cohortStudents.length ? Math.round((cohortStudents.filter((student) => joinedStudentIds.has(String(student.id))).length / cohortStudents.length) * 1000) / 10 : 0;

  return (
    <div className="space-y-7 pb-6">
      <PlacementPageHeader section="Overview" context="Placement Operations" title="Placement Officer Dashboard" highlight="Dashboard" description="Track recruitment activity, student readiness and hiring outcomes across your campus." icon={BriefcaseBusiness} action={<div className="flex w-full flex-wrap items-center gap-2 sm:w-auto sm:justify-end">
          <span className="mr-auto inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-600 sm:mr-1"><CalendarDays className="h-4 w-4 text-[#E85C18]" />{today}</span>
          <Button asChild variant="outline" className="h-10 rounded-xl border-slate-200 bg-white px-4 font-semibold text-[#10264A]"><Link href="/placement/drives">Manage Drives</Link></Button>
        </div>} />

      <section aria-label="Placement overview" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <MetricCard
          title="Active Drives"
          value={overviewQuery.isLoading && isLoading ? null : overview?.stats?.activeDrives ?? (isError ? '—' : activeCount)}
          description="Currently published to students"
          icon={BriefcaseBusiness}
          tone="orange"
        />
        <MetricCard
          title="Approved · Ready to Publish"
          value={overviewQuery.isLoading && isLoading ? null : overview?.stats?.draftDrives ?? (isError ? '—' : draftCount)}
          description="Approved by the Placement Head"
          icon={FileText}
          tone="slate"
        />
        <MetricCard
          title="Applications"
          value={overviewQuery.isLoading && applicationsQuery.isLoading ? null : overview?.stats?.totalApplications ?? (applicationsQuery.isError ? '—' : applicationCount)}
          description="Across all placement drives"
          icon={Send}
          tone="blue"
        />
        <MetricCard
          title="Needs Review"
          value={overviewQuery.isLoading && applicationsQuery.isLoading ? null : overview?.stats?.pendingReview ?? (applicationsQuery.isError ? '—' : needsReviewCount)}
          description="Applied or under review"
          icon={Users}
          tone="green"
        />
        <MetricCard title="Eligible Students" value={overviewQuery.isLoading && eligibleSummary.isLoading ? null : overview?.stats?.eligibleStudents ?? (eligibleSummary.isError ? '—' : eligibleSummary.count)} description="Eligible for one or more published drives" icon={Users} tone="green" />
        <MetricCard title="Shortlisted" value={overviewQuery.isLoading && applicationsQuery.isLoading ? null : overview?.stats?.shortlistedStudents ?? (applicationsQuery.isError ? '—' : new Set(applicationsQuery.applications.filter((application) => shortlistStatuses.has(application.status)).map((application) => application.studentId)).size)} description="Unique students shortlisted" icon={Check} tone="blue" />
        <MetricCard title="Interviews Scheduled" value={overviewQuery.isLoading && interviewsQuery.isLoading ? null : overview?.stats?.scheduledInterviews ?? interviewsQuery.data?.total ?? '—'} description="Scheduled placement interviews" icon={CalendarDays} tone="orange" />
        <MetricCard title="Offers Released" value={overviewQuery.isLoading && offersQuery.isLoading ? null : overview?.stats?.offersReleased ?? offersQuery.data?.total ?? '—'} description="Persisted offer records" icon={Send} tone="slate" />
        <MetricCard title="Students Selected" value={overviewQuery.isLoading && offersQuery.isLoading ? null : overview?.stats?.studentsSelected ?? (offersQuery.isError ? '—' : new Set((offersQuery.data?.items ?? []).filter((offer: any) => ['ACCEPTED', 'JOINED'].includes(offer.status)).map((offer: any) => String(offer.studentId))).size)} description="Accepted or joined offers" icon={GraduationCap} tone="green" />
        <MetricCard title="Placement Percentage" value={overviewQuery.isLoading && studentsQuery.isLoading && offersQuery.isLoading ? null : studentsQuery.isError || offersQuery.isError ? '—' : `${overview?.stats?.placementPercentage ?? fallbackPlacementPercentage}%`} description={cohortYear ? `Latest cohort (${cohortYear})` : 'No graduating cohort data'} icon={Users} tone="blue" />
      </section>

      <section className="grid gap-5 xl:grid-cols-[minmax(0,1.65fr)_minmax(290px,0.85fr)]">
        <Card className="overflow-hidden rounded-2xl border-[#e5e7eb] bg-white shadow-[0_2px_12px_rgba(23,43,77,0.045)] hover:shadow-[0_8px_24px_rgba(23,43,77,0.075)]">
          <CardHeader className="flex-row items-center justify-between gap-3 border-b border-slate-100 px-5 py-4 sm:px-6">
            <div>
              <CardTitle className="text-base">Recent Placement Drives</CardTitle>
              <p className="mt-1 text-xs text-slate-500">Latest updated recruitment drives</p>
            </div>
            <Link
              href="/placement/drives"
              className="inline-flex shrink-0 items-center gap-1 text-sm font-semibold text-[#f15a24] hover:text-[#d9440f]"
            >
              View all
              <ArrowRight className="h-4 w-4" />
            </Link>
          </CardHeader>
          <CardContent className="p-0">
            {isLoading ? (
              <div className="space-y-3 p-5" aria-label="Loading drives">
                {[0, 1, 2].map((item) => (
                  <div key={item} className="h-[58px] animate-pulse rounded-xl bg-slate-100" />
                ))}
              </div>
            ) : isError ? (
              <div className="px-6 py-10 text-center">
                <p className="text-sm text-slate-600">Drives could not be loaded.</p>
                <button
                  onClick={() => void refetch()}
                  className="mt-2 text-sm font-semibold text-[#f15a24] hover:underline"
                >
                  Try again
                </button>
              </div>
            ) : recentDrives.length === 0 ? (
              <div className="px-6 py-12 text-center">
                <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-2xl bg-orange-50 text-[#f15a24]">
                  <BriefcaseBusiness className="h-5 w-5" />
                </div>
                <p className="text-sm font-semibold text-[#172b4d]">No placement drives yet</p>
                <p className="mt-1 text-sm text-slate-500">
                  Placement Head approved recruiter requests will appear here for operational management.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {recentDrives.map((drive) => (
                  <Link
                    key={drive.id}
                    href={`/placement/drives/${drive.id}`}
                    className="group flex flex-col gap-2 px-5 py-4 transition-colors hover:bg-slate-50/70 sm:flex-row sm:items-center sm:gap-4 sm:px-6"
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-orange-50 text-[#f15a24]">
                        <BriefcaseBusiness className="h-[18px] w-[18px]" />
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-[#172b4d] group-hover:text-[#f15a24]">
                          {drive.companyName}
                        </p>
                        <p className="truncate text-xs text-slate-500">{drive.roleTitle}</p>
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-3 pl-[52px] sm:justify-end sm:pl-0">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1 ring-inset ${statusStyle[drive.status] ?? statusStyle[DriveStatus.CLOSED]}`}
                      >
                        {drive.status === DriveStatus.DRAFT ? 'Approved · Ready to publish' : drive.status.toLowerCase()}
                      </span>
                      <span className="flex min-w-[118px] items-center gap-1.5 text-xs text-slate-500">
                        <Clock3 className="h-3.5 w-3.5" />
                        Updated {dateLabel(drive.updatedAt)}
                      </span>
                      <ArrowRight className="hidden h-4 w-4 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-[#f15a24] sm:block" />
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="rounded-2xl border-[#e5e7eb] bg-white shadow-[0_2px_12px_rgba(23,43,77,0.045)] hover:shadow-[0_8px_24px_rgba(23,43,77,0.075)]">
          <CardHeader className="px-5 pb-3 pt-5 sm:px-6">
            <CardTitle className="flex items-center gap-2 text-base">
              <Zap className="h-[18px] w-[18px] text-[#f15a24]" />
              Quick Actions
            </CardTitle>
            <p className="text-xs text-slate-500">Jump back into your daily workflow</p>
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-3 px-5 pb-5 sm:px-6">
            <QuickAction href="/placement/drives" label="Manage Drives" icon={BriefcaseBusiness} />
            <QuickAction href="/placement/applications" label="Applications" icon={Send} />
            <QuickAction href="/placement/notifications" label="Notifications" icon={Check} />
          </CardContent>
        </Card>
      </section>

      <section className="grid gap-5 xl:grid-cols-3">
        <OperationalList title="Latest Applications" rows={overview?.recentApplications ?? []} isLoading={overviewQuery.isLoading} empty="No application records yet." label={(row: any) => `${row.student?.fullName || `Student ${String(row.studentId).slice(-6)}`} Â· ${String(row.status).replaceAll('_', ' ')}`} date={(row: any) => row.appliedAt ? dateLabel(row.appliedAt) : 'â€”'} href="/placement/applications" />
        <OperationalList title="Upcoming Interviews" rows={overview?.upcomingInterviews ?? []} isLoading={overviewQuery.isLoading} empty="No upcoming scheduled interviews." label={(row: any) => `${row.student?.fullName || 'Student'} Â· ${row.drive?.companyName || 'Placement drive'}`} date={(row: any) => dateLabel(row.startsAt)} href="/placement/interviews" />
        <OperationalList title="Recent Placement Activity" rows={overview?.recentActivity ?? []} isLoading={overviewQuery.isLoading} empty="No Placement Officer activity recorded." label={(row: any) => `${String(row.action).replaceAll('_', ' ')} Â· ${row.resourceType}`} date={(row: any) => row.createdAt ? dateLabel(row.createdAt) : 'â€”'} href="/placement/activity-logs" />
      </section>

      {applicationTotalsError ? (
        <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          {isError ? 'Placement drive data could not be loaded.' : 'Application totals could not be loaded.'}{' '}
          <button type="button" onClick={() => { if (isError) void refetch(); if (applicationsQuery.isError) void applicationsQuery.refetch(); }} className="font-semibold underline underline-offset-2">Retry</button>
        </p>
      ) : (
        <p className="px-1 text-xs text-slate-400">Drive and application totals reflect the latest data available from your account.</p>
      )}
    </div>
  );
}

function MetricCard({
  title,
  value,
  description,
  icon: Icon,
  tone,
}: {
  title: string;
  value: string | number | null;
  description: string;
  icon: typeof BriefcaseBusiness;
  tone: 'orange' | 'slate' | 'green' | 'blue';
}) {
  const iconTone = {
    orange: 'bg-orange-50 text-[#f15a24]',
    slate: 'bg-slate-100 text-slate-600',
    green: 'bg-emerald-50 text-emerald-600',
    blue: 'bg-sky-50 text-sky-600',
  }[tone];
  const cardTone = {
    orange: 'from-white to-orange-50/75',
    slate: 'from-white to-slate-50',
    green: 'from-white to-emerald-50/70',
    blue: 'from-white to-sky-50/70',
  }[tone];
  return (
    <Card
      className={`group rounded-2xl border-[#e9e9eb] bg-gradient-to-br ${cardTone} shadow-[0_2px_12px_rgba(23,43,77,0.045)] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_8px_24px_rgba(23,43,77,0.08)]`}
    >
      <CardContent className="p-5 sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-sm font-medium text-slate-600">{title}</p>
            <div className="mt-3 min-h-10 text-[32px] font-bold leading-none tracking-[-0.04em] text-[#172b4d]">
              {value === null ? (
                <span className="inline-block h-8 w-14 animate-pulse rounded-md bg-slate-100 align-middle" />
              ) : (
                value
              )}
            </div>
          </div>
          <span
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] transition-transform duration-200 group-hover:scale-105 ${iconTone}`}
          >
            <Icon className="h-[21px] w-[21px]" />
          </span>
        </div>
        <p className="mt-3 text-xs leading-5 text-slate-500">{description}</p>
      </CardContent>
    </Card>
  );
}

function QuickAction({
  href,
  label,
  icon: Icon,
}: {
  href: string;
  label: string;
  icon: typeof BriefcaseBusiness;
}) {
  return (
    <Link
      href={href}
      className="group flex min-h-[104px] flex-col items-start justify-between rounded-xl border border-slate-100 bg-[#fafbfc] p-3.5 transition-all duration-200 hover:-translate-y-0.5 hover:border-orange-200 hover:bg-orange-50/60"
    >
      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white text-[#f15a24] shadow-sm ring-1 ring-slate-100 transition-colors group-hover:bg-[#ff5a1f] group-hover:text-white">
        <Icon className="h-[18px] w-[18px]" />
      </span>
      <span className="flex w-full items-center justify-between gap-1 text-xs font-semibold text-[#34445e] group-hover:text-[#f15a24]">
        {label}
        <ArrowRight className="h-3.5 w-3.5 shrink-0 opacity-0 transition group-hover:translate-x-0.5 group-hover:opacity-100" />
      </span>
    </Link>
  );
}

function OperationalList({ title, rows, isLoading, empty, label, date, href }: { title: string; rows: any[]; isLoading: boolean; empty: string; label: (row: any) => string; date: (row: any) => string; href: string }) {
  return <Card className="rounded-2xl border-[#e5e7eb] bg-white shadow-[0_2px_12px_rgba(23,43,77,0.045)]"><CardHeader className="flex-row items-center justify-between"><CardTitle className="text-base">{title}</CardTitle><Link href={href} className="text-xs font-semibold text-[#f15a24]">View all</Link></CardHeader><CardContent className="space-y-1">{isLoading ? <div className="h-20 animate-pulse rounded-xl bg-slate-100" /> : rows.length === 0 ? <p className="py-5 text-center text-sm text-slate-500">{empty}</p> : rows.slice(0, 5).map((row: any) => <div key={row.id ?? `${row.action}-${row.resourceId}`} className="flex items-center justify-between gap-3 rounded-lg px-2 py-2.5 hover:bg-slate-50"><span className="min-w-0 truncate text-sm font-medium text-[#34445e]">{label(row)}</span><span className="shrink-0 text-xs text-slate-400">{date(row)}</span></div>)}</CardContent></Card>;
}
