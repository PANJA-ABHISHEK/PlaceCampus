"use client";

import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  Ban,
  Building2,
  CalendarDays,
  Check,
  CheckCircle2,
  CircleHelp,
  LoaderCircle,
  RotateCcw,
  Target,
  TrendingUp,
  X,
} from "lucide-react";
import { ApplicationStatus, EligibilityCheckStatus } from "@placecampus/shared-types";
import type { Application } from "@placecampus/shared-types";
import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/error-state";
import { useMyApplication, useWithdrawApplication } from "@/features/applications/hooks/use-applications";
import { useDrive } from "@/features/drives/hooks/use-drives";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

type ProgressState = "complete" | "current" | "upcoming" | "error";

function formatDateTime(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Date unavailable"
    : date.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

function statusLabel(status: ApplicationStatus) {
  return status.replaceAll("_", " ").toLocaleLowerCase().replace(/\b\w/g, (letter) => letter.toLocaleUpperCase());
}

function CompanyMark({ src }: { src?: string }) {
  const [failed, setFailed] = useState(false);
  return (
    <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-white/80 bg-white/80 text-[#142B4A] shadow-sm sm:h-[76px] sm:w-[76px]">
      {src && !failed ? (
        <Image src={src} alt="" width={76} height={76} unoptimized onError={() => setFailed(true)} className="h-full w-full object-contain p-2" />
      ) : <Building2 className="h-8 w-8 sm:h-9 sm:w-9" aria-hidden="true" />}
    </div>
  );
}

function ProgressTracker({ status }: { status: ApplicationStatus }) {
  const steps = [
    { label: "Applied" },
    { label: "Under Review" },
    { label: status === ApplicationStatus.REJECTED ? "Rejected" : "Shortlisted" },
  ];
  const activeIndex: Record<ApplicationStatus, number> = {
    [ApplicationStatus.APPLIED]: 0,
    [ApplicationStatus.UNDER_REVIEW]: 1,
    [ApplicationStatus.SHORTLISTED]: 2,
    [ApplicationStatus.FORWARDED_TO_RECRUITER]: 2,
    [ApplicationStatus.RECRUITER_UNDER_REVIEW]: 2,
    [ApplicationStatus.PENDING_HEAD_REVIEW]: 2,
    [ApplicationStatus.APPROVED_BY_HEAD]: 2,
    [ApplicationStatus.SELECTED_FOR_NEXT_ROUND]: 2,
    [ApplicationStatus.WAITLISTED]: 2,
    [ApplicationStatus.NOT_SELECTED]: 2,
    [ApplicationStatus.INTERVIEW_SCHEDULED]: 2,
    [ApplicationStatus.OFFER_RELEASED]: 2,
    [ApplicationStatus.SELECTED]: 2,
    [ApplicationStatus.REJECTED]: 2,
    [ApplicationStatus.WITHDRAWN]: 0,
  };
  const current = activeIndex[status];
  const hasAdvanced = new Set<ApplicationStatus>([ApplicationStatus.FORWARDED_TO_RECRUITER, ApplicationStatus.RECRUITER_UNDER_REVIEW, ApplicationStatus.PENDING_HEAD_REVIEW, ApplicationStatus.APPROVED_BY_HEAD, ApplicationStatus.SELECTED_FOR_NEXT_ROUND, ApplicationStatus.WAITLISTED, ApplicationStatus.NOT_SELECTED, ApplicationStatus.INTERVIEW_SCHEDULED, ApplicationStatus.OFFER_RELEASED, ApplicationStatus.SELECTED]).has(status);
  const terminal = status === ApplicationStatus.REJECTED || status === ApplicationStatus.NOT_SELECTED || status === ApplicationStatus.WITHDRAWN;
  const progressWidth = status === ApplicationStatus.WITHDRAWN ? "w-0" : current === 0 && !hasAdvanced ? "w-0" : current === 1 ? "w-[33.3%]" : "w-[66.6%]";
  const stepState = (index: number): ProgressState => {
    if (status === ApplicationStatus.WITHDRAWN) return index === 0 ? "complete" : "upcoming";
    if (status === ApplicationStatus.REJECTED || status === ApplicationStatus.NOT_SELECTED) {
      if (index === 0) return "complete";
      return index === 2 ? "error" : "complete";
    }
    if (hasAdvanced) return "complete";
    if (index < current) return "complete";
    return index === current ? "current" : "upcoming";
  };
  const stepColors: Record<ProgressState, string> = {
    complete: "border-emerald-600 bg-emerald-600 text-white",
    current: "border-[#FF6900] bg-[#FF6900] text-white shadow-[0_0_0_5px_rgba(255,105,0,.12)]",
    upcoming: "border-slate-200 bg-white text-slate-400",
    error: "border-rose-600 bg-rose-600 text-white",
  };
  const currentStatusText = status === ApplicationStatus.WITHDRAWN
    ? "Application withdrawn"
    : status === ApplicationStatus.REJECTED || status === ApplicationStatus.NOT_SELECTED
      ? "Application not selected"
      : statusLabel(status);

  return (
    <section aria-label="Application progress" className="rounded-[22px] border border-slate-200 bg-white px-4 py-5 shadow-[0_4px_14px_rgba(20,43,74,0.05)] sm:px-8 sm:py-6">
      <div className="relative grid grid-cols-3 gap-2 sm:gap-4">
        <div aria-hidden="true" className="absolute left-[16.66%] right-[16.66%] top-5 h-1 -translate-y-1/2 rounded-full bg-slate-100 sm:top-6" />
        <div aria-hidden="true" className={`absolute left-[16.66%] top-5 h-1 -translate-y-1/2 rounded-full transition-all duration-500 sm:top-6 ${progressWidth} ${status === ApplicationStatus.REJECTED ? "bg-rose-500" : "bg-[#FF6900]"}`} />
        {steps.map((step, index) => {
          const state = stepState(index);
          return <div key={step.label} className="relative z-10 flex min-w-0 flex-col items-center gap-2.5 text-center">
            <span className={`flex h-10 w-10 items-center justify-center rounded-full border-2 text-sm font-bold transition-colors sm:h-12 sm:w-12 ${stepColors[state]}`}>
              {state === "complete" ? <Check className="h-5 w-5" aria-hidden="true" /> : state === "error" ? <X className="h-5 w-5" aria-hidden="true" /> : index + 1}
            </span>
            <span className={`text-[11px] font-semibold leading-tight sm:text-sm ${state === "upcoming" ? "text-slate-400" : state === "error" ? "text-rose-700" : "text-[#142B4A]"}`}>{step.label}</span>
          </div>;
        })}
      </div>
      {(hasAdvanced || terminal) && <div className={`mt-5 flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold ${status === ApplicationStatus.REJECTED ? "bg-rose-50 text-rose-700" : status === ApplicationStatus.WITHDRAWN ? "bg-slate-100 text-slate-700" : "bg-orange-50 text-[#a94300]"}`}>
        {status === ApplicationStatus.REJECTED ? <X className="h-4 w-4" aria-hidden="true" /> : status === ApplicationStatus.WITHDRAWN ? <Ban className="h-4 w-4" aria-hidden="true" /> : <CheckCircle2 className="h-4 w-4" aria-hidden="true" />}
        Current status: {currentStatusText}
      </div>}
    </section>
  );
}

function SnapshotCard({ badge, children, icon: Icon, title, tone }: { badge: ReactNode; children: ReactNode; icon: typeof CheckCircle2; title: string; tone: "green" | "blue" | "orange" }) {
  const tones = {
    green: { box: "bg-emerald-50 text-emerald-700", border: "border-emerald-100", progress: "bg-emerald-500" },
    blue: { box: "bg-blue-50 text-[#2878E5]", border: "border-blue-100", progress: "bg-[#2878E5]" },
    orange: { box: "bg-orange-50 text-[#e95f00]", border: "border-orange-100", progress: "bg-[#FF6900]" },
  }[tone];
  return <article className={`flex min-w-0 flex-col rounded-[20px] border ${tones.border} bg-white p-5 shadow-[0_3px_12px_rgba(20,43,74,0.04)] sm:p-6`}>
    <header className="mb-5 flex items-center justify-between gap-3">
      <div className="flex min-w-0 items-center gap-3">
        <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${tones.box}`}><Icon className="h-5 w-5" aria-hidden="true" /></span>
        <h3 className="truncate text-base font-bold text-[#142B4A] sm:text-lg">{title}</h3>
      </div>
      {badge}
    </header>
    <div className="flex flex-1 flex-col">{children}</div>
  </article>;
}

function getEligibilityBadge(eligible?: boolean) {
  if (eligible === true) return { text: "Eligible", className: "bg-emerald-50 text-emerald-800" };
  if (eligible === false) return { text: "Not eligible", className: "bg-rose-50 text-rose-700" };
  return { text: "Not recorded", className: "bg-slate-100 text-slate-600" };
}

export default function StudentApplicationDetailPage() {
  const { id } = useParams() as { id: string };
  const applicationQuery = useMyApplication(id);
  const application = applicationQuery.data;
  const { data: drive, isError: driveError } = useDrive(application?.driveId ?? "");
  const withdrawMutation = useWithdrawApplication();
  const queryClient = useQueryClient();
  const [confirmingWithdrawal, setConfirmingWithdrawal] = useState(false);

  useEffect(() => {
    if (!confirmingWithdrawal || typeof window === "undefined") return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !withdrawMutation.isPending) setConfirmingWithdrawal(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [confirmingWithdrawal, withdrawMutation.isPending]);

  const eligibilitySnapshot = application?.eligibilitySnapshot;
  const eligibilityChecks = Array.isArray(eligibilitySnapshot?.checks) ? eligibilitySnapshot.checks : [];
  const matchSnapshot = application?.matchSnapshot;
  const matchSkills = Array.isArray(matchSnapshot?.skills) ? matchSnapshot.skills : [];
  const gapSkills = matchSkills.filter((skill) => ["GAP", "MISSING", "OPTIONAL_GAP", "OPTIONAL_MISSING"].includes(skill.status));
  const coverageValue = typeof matchSnapshot?.requiredSkillCoverage === "number" && Number.isFinite(matchSnapshot.requiredSkillCoverage)
    ? Math.max(0, Math.min(100, matchSnapshot.requiredSkillCoverage))
    : null;
  const satisfiedCount = typeof matchSnapshot?.satisfiedCount === "number"
    ? matchSnapshot.satisfiedCount
    : matchSkills.filter((skill) => skill.status === "SATISFIED").length;
  const satisfiedLabel = matchSkills.length
    ? `${satisfiedCount} / ${matchSkills.length}`
    : typeof matchSnapshot?.satisfiedCount === "number" ? String(matchSnapshot.satisfiedCount) : "Not recorded";
  const gapsCount = typeof matchSnapshot?.gapCount === "number" ? matchSnapshot.gapCount : gapSkills.length;
  const readinessScore = typeof application?.readinessSnapshot?.overallScore === "number"
    ? `${Math.round(application.readinessSnapshot.overallScore)}/100`
    : null;
  const eligibilityBadge = getEligibilityBadge(eligibilitySnapshot?.eligible);

  if (applicationQuery.isLoading) {
    return <main className="mx-auto max-w-[1440px] space-y-5" aria-label="Loading application details">
      <div className="flex justify-between"><div className="h-11 w-48 animate-pulse rounded-xl bg-slate-200" /><div className="h-11 w-44 animate-pulse rounded-xl bg-slate-200" /></div>
      <div className="h-36 animate-pulse rounded-[24px] bg-orange-50" />
      <div className="h-32 animate-pulse rounded-[22px] bg-white" />
      <div className="grid gap-4 md:grid-cols-3">{[0, 1, 2].map((item) => <div key={item} className="h-64 animate-pulse rounded-[20px] border border-slate-200 bg-white" />)}</div>
      <span className="sr-only">Loading application details…</span>
    </main>;
  }
  if (applicationQuery.isError) {
    return <main className="mx-auto max-w-[1440px] rounded-2xl border border-slate-200 bg-white"><ErrorState title="Could not load application" description="The application details could not be retrieved." onRetry={() => void applicationQuery.refetch()} /></main>;
  }
  if (!application) {
    return <main className="mx-auto max-w-[1440px] rounded-2xl border border-slate-200 bg-white p-6 text-center">
      <ErrorState title="Application not found" description="This application may have been removed or is not available to your account." />
      <Link href="/student/applications" className="inline-flex items-center gap-2 text-sm font-semibold text-[#142B4A] hover:text-[#FF6900]"><ArrowLeft className="h-4 w-4" />Back to applications</Link>
    </main>;
  }

  const handleWithdraw = async () => {
    try {
      const updatedApplication = await withdrawMutation.mutateAsync(id) as Application;
      queryClient.setQueryData(["my-application", id], updatedApplication);
      setConfirmingWithdrawal(false);
      toast.success("Application withdrawn.");
    } catch (error) {
      const message = error instanceof Error ? error.message : "Your application could not be withdrawn. Please try again.";
      toast.error(message);
    }
  };

  const eligibilityStatus = (status: EligibilityCheckStatus) => {
    if (status === EligibilityCheckStatus.PASS) return "text-emerald-700 bg-emerald-50";
    if (status === EligibilityCheckStatus.FAIL) return "text-rose-700 bg-rose-50";
    return "text-slate-600 bg-slate-100";
  };
  const isWithdrawing = application.status === ApplicationStatus.APPLIED;

  return (
    <main className="mx-auto max-w-[1440px] space-y-5 pb-8 text-[#142B4A]">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Link href="/student/applications" className="inline-flex min-h-11 w-fit items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-[#142B4A] shadow-sm transition hover:border-orange-200 hover:bg-orange-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6900]">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />Back to Applications
        </Link>
        {isWithdrawing && <Button type="button" variant="outline" onClick={() => setConfirmingWithdrawal(true)} disabled={withdrawMutation.isPending} className="min-h-11 rounded-xl border-rose-200 bg-white px-4 font-semibold text-rose-700 hover:border-rose-300 hover:bg-rose-50">
          <RotateCcw className="mr-2 h-4 w-4" aria-hidden="true" />Withdraw application
        </Button>}
      </div>

      <section className="relative isolate overflow-hidden rounded-[24px] border border-[#ffdec6] bg-gradient-to-r from-[#fffaf6] via-[#fff2e8] to-[#ffe1c9] p-5 shadow-[0_5px_18px_rgba(20,43,74,0.05)] sm:p-7 lg:flex lg:min-h-[158px] lg:items-center lg:gap-5">
        <div aria-hidden="true" className="pointer-events-none absolute -right-14 -top-24 -z-10 h-64 w-64 rounded-full border-[32px] border-white/25" />
        <CompanyMark src={drive?.companyLogo} />
        <div className="mt-4 min-w-0 flex-1 lg:mt-0">
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#d84e00]">Application details</p>
          <h1 className="mt-1 truncate text-2xl font-extrabold tracking-tight text-[#142B4A] sm:text-3xl" title={drive?.companyName ?? undefined}>{drive?.companyName ?? `Drive ${application.driveId.slice(-6)}`}</h1>
          <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-[#52657d] sm:text-base">
            <span>{drive?.roleTitle ?? "Placement role"}</span><span aria-hidden="true">·</span><span>Application #{application.id.slice(-6)}</span>
          </p>
          {driveError && <p className="mt-1 text-xs text-amber-800">Company details are temporarily unavailable.</p>}
        </div>
        <div className="mt-4 shrink-0 lg:mt-0 lg:text-right">
          <span className="inline-flex rounded-full border border-white/80 bg-white/75 px-3 py-1.5 text-xs font-bold text-[#142B4A] shadow-sm">{statusLabel(application.status)}</span>
          <p className="mt-2 text-xs text-[#52657d]">Applied {formatDateTime(application.appliedAt)}</p>
        </div>
      </section>

      <ProgressTracker status={application.status} />

      <section className="rounded-[24px] border border-slate-200 bg-white p-4 shadow-[0_4px_16px_rgba(20,43,74,0.05)] sm:p-6">
        <header className="mb-5 flex items-start gap-3 sm:mb-6">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-orange-50 text-[#e95f00]"><TrendingUp className="h-5 w-5" aria-hidden="true" /></span>
          <div>
            <h2 className="text-lg font-bold tracking-tight text-[#142B4A] sm:text-xl">Application Snapshot</h2>
            <p className="mt-1 text-sm leading-5 text-slate-600">This represents your profile state at the exact time you applied.</p>
            <p className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-slate-500"><CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />{formatDateTime(application.appliedAt)}</p>
          </div>
        </header>

        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          <SnapshotCard icon={CheckCircle2} title="Eligibility" tone="green" badge={<span className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide sm:text-xs ${eligibilityBadge.className}`}>{eligibilityBadge.text}</span>}>
            <div className="flex-1">
              {eligibilityChecks.length ? <div className="space-y-2.5">
                {eligibilityChecks.slice(0, 5).map((check, index) => <div key={`${check.type}-${index}`} className="flex items-center justify-between gap-3 border-b border-slate-100 pb-2 last:border-0">
                  <span className="text-sm text-slate-600">{check.type.replaceAll("_", " ")}</span>
                  <span className={`rounded-full px-2 py-1 text-[10px] font-semibold ${eligibilityStatus(check.result)}`}>{check.result.replaceAll("_", " ")}</span>
                </div>)}
              </div> : <p className="text-sm leading-6 text-slate-600">Requirement details were not saved with this application.</p>}
              {eligibilitySnapshot?.eligible === true && <p className="mt-4 flex items-start gap-2 rounded-xl bg-emerald-50 px-3 py-2.5 text-sm leading-5 text-emerald-800"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />You were eligible for this role when you applied.</p>}
              {eligibilitySnapshot?.eligible === false && <p className="mt-4 flex items-start gap-2 rounded-xl bg-rose-50 px-3 py-2.5 text-sm leading-5 text-rose-800"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />This snapshot recorded you as not eligible.</p>}
            </div>
          </SnapshotCard>

          <SnapshotCard icon={Target} title="Skill Match" tone="blue" badge={<span className="shrink-0 rounded-full bg-blue-50 px-2.5 py-1 text-sm font-extrabold text-[#2878E5]">{coverageValue === null ? "Not recorded" : `${coverageValue}%`}</span>}>
            <div className="flex-1">
              <div className="mb-4 space-y-3">
                <div className="flex items-center justify-between gap-3 text-sm"><span className="text-slate-600">Satisfied skills</span><span className="font-semibold text-[#142B4A]">{satisfiedLabel}</span></div>
                <div className="flex items-center justify-between gap-3 text-sm"><span className="text-slate-600">Gaps</span><span className={`font-bold ${gapsCount ? "text-rose-600" : "text-[#142B4A]"}`}>{typeof matchSnapshot?.gapCount === "number" || matchSkills.length ? gapsCount : "Not recorded"}</span></div>
              </div>
              {coverageValue !== null && <div role="progressbar" aria-label="Skill match coverage" aria-valuemin={0} aria-valuemax={100} aria-valuenow={coverageValue} className="mb-4 h-2 overflow-hidden rounded-full bg-blue-50"><div className="h-full rounded-full bg-[#2878E5] transition-[width] duration-500" style={{ width: `${coverageValue}%` }} /></div>}
              {gapSkills.length ? <div className="space-y-2">
                {gapSkills.slice(0, 5).map((skill) => <div key={skill.skillId} className="flex items-center justify-between gap-2 rounded-xl border border-rose-100 bg-rose-50/70 px-3 py-2 text-sm">
                  <span className="truncate font-semibold text-rose-800">{skill.skillName} gap</span>
                  <span className="shrink-0 text-[10px] font-semibold uppercase text-rose-600">{skill.status.replaceAll("_", " ")}</span>
                </div>)}
              </div> : <p className="text-sm leading-6 text-slate-600">{matchSkills.length ? "No skill gaps were recorded." : "Skill match details were not saved with this application."}</p>}
            </div>
          </SnapshotCard>

          <SnapshotCard icon={TrendingUp} title="Readiness" tone="orange" badge={<span className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-bold sm:text-xs ${readinessScore ? "bg-orange-50 text-[#c95000]" : "bg-slate-100 text-slate-600"}`}>{readinessScore ?? "Not recorded"}</span>}>
            <div className="flex-1">
              <p className="text-sm leading-6 text-slate-600">Recorded at time of application.</p>
              {readinessScore && <p className="mt-4 rounded-xl bg-orange-50 px-3 py-2.5 text-sm font-semibold text-[#a94300]">Readiness score: {readinessScore}</p>}
              {!readinessScore && <p className="mt-4 flex items-start gap-2 rounded-xl bg-orange-50 px-3 py-2.5 text-sm leading-5 text-[#a94300]"><CircleHelp className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />No readiness score was saved in this application snapshot.</p>}
            </div>
          </SnapshotCard>
        </div>
      </section>

      {(application.reviewerComment || application.rejectionReason) && <section className="rounded-[20px] border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <h2 className="mb-4 flex items-center gap-2 text-base font-bold text-[#142B4A]"><AlertCircle className="h-5 w-5 text-[#2878E5]" aria-hidden="true" />Application feedback</h2>
        {application.rejectionReason && <div className="mb-3 rounded-xl border border-rose-100 bg-rose-50 p-4 text-rose-900"><p className="text-xs font-bold uppercase tracking-wide">Rejection reason</p><p className="mt-1 text-sm leading-6">{application.rejectionReason}</p></div>}
        {application.reviewerComment && <div className="rounded-xl border border-blue-100 bg-blue-50 p-4 text-blue-900"><p className="text-xs font-bold uppercase tracking-wide">Reviewer note</p><p className="mt-1 text-sm leading-6">{application.reviewerComment}</p></div>}
      </section>}

      {confirmingWithdrawal && <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4" onMouseDown={(event) => { if (event.target === event.currentTarget && !withdrawMutation.isPending) setConfirmingWithdrawal(false); }}>
        <section role="alertdialog" aria-modal="true" aria-labelledby="withdraw-title" aria-describedby="withdraw-description" className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl sm:p-6">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-rose-50 text-rose-700"><RotateCcw className="h-5 w-5" aria-hidden="true" /></span>
          <h2 id="withdraw-title" className="mt-4 text-lg font-bold text-[#142B4A]">Withdraw this application?</h2>
          <p id="withdraw-description" className="mt-2 text-sm leading-6 text-slate-600">The placement team will no longer consider you for this drive. This action cannot be undone.</p>
          {withdrawMutation.isError && <p role="alert" className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800">{withdrawMutation.error instanceof Error ? withdrawMutation.error.message : "Your application could not be withdrawn."}</p>}
          <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button type="button" variant="outline" disabled={withdrawMutation.isPending} onClick={() => setConfirmingWithdrawal(false)} className="min-h-10 rounded-xl">Cancel</Button>
            <Button type="button" disabled={withdrawMutation.isPending} onClick={() => void handleWithdraw()} className="min-h-10 rounded-xl bg-rose-600 font-semibold text-white hover:bg-rose-700">
              {withdrawMutation.isPending ? <LoaderCircle className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" /> : <RotateCcw className="mr-2 h-4 w-4" aria-hidden="true" />}
              {withdrawMutation.isPending ? "Withdrawing…" : "Confirm withdrawal"}
            </Button>
          </div>
        </section>
      </div>}
    </main>
  );
}
