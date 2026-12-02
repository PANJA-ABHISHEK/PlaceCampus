"use client";

import * as React from "react";
import {
  BadgeIndianRupee,
  BriefcaseBusiness,
  Building2,
  CalendarCheck,
  CalendarClock,
  CalendarDays,
  ChevronDown,
  ClipboardCheck,
  GraduationCap,
  Layers,
  MapPin,
  ShieldCheck,
  Wallet,
} from "lucide-react";
import type { PlacementDrive } from "@placecampus/shared-types";
import { cn } from "@/lib/utils";

type PublishedDriveDetailsProps = {
  drive: PlacementDrive;
  audience: "student" | "placement";
  eligible?: boolean;
  showHero?: boolean;
};

const dateLabel = (value?: string) => {
  if (!value) return "Not specified";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Not specified"
    : new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric" }).format(date);
};

function SummaryCard({ icon: Icon, label, children, tone = "blue" }: {
  icon: React.ElementType;
  label: string;
  children: React.ReactNode;
  tone?: "blue" | "green" | "teal" | "red";
}) {
  const iconTone = {
    blue: "bg-blue-50 text-blue-600",
    green: "bg-emerald-50 text-emerald-600",
    teal: "bg-teal-50 text-teal-600",
    red: "bg-rose-50 text-rose-600",
  }[tone];

  return (
    <article className="flex min-h-44 flex-col items-center justify-center rounded-2xl border border-slate-100 bg-white p-5 text-center shadow-[0_12px_30px_-24px_rgba(15,23,42,0.35)] sm:min-h-52 sm:p-6">
      <span className={cn("mb-3 flex h-12 w-12 items-center justify-center rounded-2xl", iconTone)}>
        <Icon className="h-6 w-6" aria-hidden="true" />
      </span>
      <h3 className="text-sm font-semibold text-slate-500">{label}</h3>
      <div className="mt-2 text-base font-bold leading-snug text-[#10264A]">{children}</div>
    </article>
  );
}

function DetailSection({ icon: Icon, title, children, open = false }: {
  icon: React.ElementType;
  title: string;
  children: React.ReactNode;
  open?: boolean;
}) {
  return (
    <details open={open} className="group overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <summary className="flex cursor-pointer list-none items-center gap-3 bg-[#1267f5] px-5 py-4 text-white marker:hidden focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-300 sm:px-7">
        <Icon className="h-5 w-5 shrink-0 text-emerald-300" aria-hidden="true" />
        <span className="flex-1 text-base font-bold sm:text-lg">{title}</span>
        <ChevronDown className="h-5 w-5 shrink-0 transition-transform group-open:rotate-180" aria-hidden="true" />
      </summary>
      <div className="p-5 sm:p-7">{children}</div>
    </details>
  );
}

function InfoTile({ label, value }: { label: string; value?: string | number | null }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
      <p className="mt-1 break-words text-sm font-semibold text-[#10264A]">{value ?? "Any"}</p>
    </div>
  );
}

export function PublishedDriveDetails({ drive, audience, eligible, showHero = true }: PublishedDriveDetailsProps) {
  const requirements = drive.requirements ?? { skills: [] };
  const skills = requirements.skills ?? [];
  const requiredSkills = skills.filter((skill) => !skill.isOptional);
  const departments = requirements.allowedDepartments?.length
    ? requirements.allowedDepartments.join(", ")
    : "All departments";
  const cohort = [departments, requirements.graduationYear ? `${requirements.graduationYear} batch` : null]
    .filter(Boolean)
    .join(" · ");

  const eligibilityLabel = audience === "placement"
    ? `${requirements.minimumCGPA != null || requirements.maximumBacklogs != null || requirements.graduationYear || requirements.allowedDepartments?.length ? "Criteria configured" : "Open eligibility"}`
    : eligible === undefined
      ? "Checking your profile"
      : eligible
        ? "You are eligible"
        : "Review requirements";

  const eligibilityTone = eligible === false ? "red" : "blue";

  return (
    <section className="space-y-5" aria-label={`${drive.companyName} ${drive.roleTitle} published drive details`}>
      {showHero && <header className="relative overflow-hidden rounded-[24px] bg-gradient-to-r from-[#1267f5] via-[#1753a7] to-[#1d3558] px-6 py-7 text-white shadow-[0_18px_36px_-24px_rgba(15,23,42,0.55)] sm:px-9 sm:py-8">
        <div className="pointer-events-none absolute -right-14 -top-24 h-72 w-72 rounded-full bg-blue-300/15 blur-3xl" />
        <div className="relative grid gap-7 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-center">
          <div className="min-w-0">
            <span className="inline-flex max-w-full rounded-full bg-amber-400 px-4 py-2 text-sm font-bold text-slate-950">
              {drive.employmentType || "Published Opportunity"}
            </span>
            <h1 className="mt-4 break-words text-3xl font-extrabold tracking-tight sm:text-4xl">{drive.roleTitle}</h1>
            <p className="mt-1 text-lg font-medium text-blue-50 sm:text-xl">{drive.companyName}</p>
            <div className="mt-5 flex flex-col gap-2.5 text-sm text-white/95 sm:text-base">
              <p className="flex items-center gap-2"><GraduationCap className="h-5 w-5 shrink-0" aria-hidden="true" />{cohort || "Open to eligible students"}</p>
              <p className="flex items-center gap-2"><MapPin className="h-5 w-5 shrink-0" aria-hidden="true" />{[drive.location, drive.workMode].filter(Boolean).join(" · ") || "Location not specified"}</p>
            </div>
          </div>
          <div className="rounded-2xl border border-white/25 bg-white/10 p-5 text-center backdrop-blur-sm">
            <p className="text-sm font-semibold uppercase tracking-[0.15em] text-blue-100">Drive Reference</p>
            <p className="mt-3 break-all rounded-full bg-white px-4 py-3 font-mono text-lg font-bold text-slate-900">
              PC-{drive.id.slice(-8).toUpperCase()}
            </p>
            <p className="mt-3 text-xs text-blue-100">Published placement drive</p>
          </div>
        </div>
      </header>}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <SummaryCard icon={ShieldCheck} label={audience === "placement" ? "Eligibility" : "Your Eligibility"} tone={eligibilityTone}>
          <span className={cn(eligible === false && audience === "student" ? "text-rose-700" : "text-[#10264A]")}>{eligibilityLabel}</span>
        </SummaryCard>
        <SummaryCard icon={Wallet} label="Salary Package" tone="green">
          {drive.package || "Not specified"}
        </SummaryCard>
        <SummaryCard icon={BadgeIndianRupee} label="Bond Details" tone="teal">
          Not specified
        </SummaryCard>
        <SummaryCard icon={CalendarClock} label="Apply Before" tone="red">
          {dateLabel(drive.applicationDeadline)}
        </SummaryCard>
      </div>

      <div className="space-y-3">
        <DetailSection icon={BriefcaseBusiness} title="Job Profile Details" open>
          <div className="space-y-4">
            <div>
              <h3 className="text-lg font-bold text-[#10264A]">{drive.roleTitle}</h3>
              <p className="mt-2 whitespace-pre-wrap text-sm leading-7 text-slate-700 sm:text-base">
                {drive.description || "The employer has not added a role description."}
              </p>
            </div>
            {requiredSkills.length > 0 && (
              <div>
                <p className="text-sm font-bold text-[#10264A]">Skills they want</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {requiredSkills.map((skill) => (
                    <span key={skill.skillId} className="rounded-full bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-800 ring-1 ring-blue-100">
                      {skill.skillName || "Required skill"} · Level {skill.minimumLevel}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        </DetailSection>

        <DetailSection icon={Layers} title="Skills Required">
          {skills.length ? (
            <ul className="grid gap-3 sm:grid-cols-2">
              {skills.map((skill) => (
                <li key={skill.skillId} className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 p-4">
                  <span className="font-semibold text-[#10264A]">{skill.skillName || "Required skill"}</span>
                  <span className={cn("shrink-0 rounded-full px-2.5 py-1 text-xs font-bold", skill.isOptional ? "bg-slate-100 text-slate-600" : "bg-blue-50 text-blue-700")}>
                    {skill.isOptional ? "Optional" : `Level ${skill.minimumLevel}`}
                  </span>
                </li>
              ))}
            </ul>
          ) : <p className="text-sm text-slate-600">No specific skills were listed for this drive.</p>}
        </DetailSection>

        <DetailSection icon={ClipboardCheck} title="Selection Process">
          <p className="text-sm leading-6 text-slate-700">Selection steps have not been specified for this drive. Check back for updates from the placement office.</p>
        </DetailSection>

        <DetailSection icon={CalendarDays} title="Contact Details & Dates">
          <div className="grid gap-3 sm:grid-cols-3">
            <InfoTile label="Applications open" value={dateLabel(drive.applicationStart)} />
            <InfoTile label="Application deadline" value={dateLabel(drive.applicationDeadline)} />
            <InfoTile label="Drive date" value={dateLabel(drive.driveDate)} />
          </div>
          <p className="mt-4 text-sm text-slate-600">Contact information has not been added to this drive. Please contact your placement office for assistance.</p>
        </DetailSection>

        <DetailSection icon={Building2} title="Company Information">
          <div className="flex items-start gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-cyan-50 text-cyan-700">
              <Building2 className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h3 className="font-bold text-[#10264A]">{drive.companyName}</h3>
              <p className="mt-1 text-sm font-medium text-slate-500">{drive.companyIndustry || "Industry not specified"}</p>
              <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-slate-700">
                {drive.companyDescription || "Company information has not been provided for this drive."}
              </p>
            </div>
          </div>
        </DetailSection>

        <DetailSection icon={CalendarCheck} title="Pre-requirements">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <InfoTile label="Minimum CGPA" value={requirements.minimumCGPA ?? "No minimum"} />
            <InfoTile label="Maximum backlogs" value={requirements.maximumBacklogs ?? "No limit"} />
            <InfoTile label="Graduation year" value={requirements.graduationYear ?? "Any batch"} />
            <InfoTile label="Departments" value={departments} />
          </div>
          {audience === "student" && (
            <p className="mt-4 text-sm text-slate-600">Your eligibility is calculated from your saved academic profile and the criteria above.</p>
          )}
        </DetailSection>
      </div>
    </section>
  );
}
