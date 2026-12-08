"use client";

import * as React from "react";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  BookOpen,
  CalendarCheck,
  CalendarRange,
  ChartColumn,
  GraduationCap,
  Landmark,
  Layers,
  Lock,
  TriangleAlert,
} from "lucide-react";
import { StudentProfile } from "@placecampus/shared-types";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { ProfileSectionCard } from "./profile-section-card";
import { apiClient } from "@/lib/api-client";

export function AcademicDetailsCard({
  profile,
  id,
  className,
  style,
}: {
  profile: StudentProfile | undefined;
  id?: string;
  className?: string;
  style?: React.CSSProperties;
}) {
  const [showCorrection, setShowCorrection] = React.useState(false);
  const [correctionMessage, setCorrectionMessage] = React.useState("");
  const [evidence, setEvidence] = React.useState<File | null>(null);
  const correction = useMutation({
    mutationFn: ({ message, file }: { message: string; file: File | null }) => { const form = new FormData(); form.append("message", message); if (file) form.append("file", file); return apiClient.upload("/students/me/academic-corrections", form); },
    onSuccess: () => { setCorrectionMessage(""); setEvidence(null); setShowCorrection(false); toast.success("Correction request sent to the placement office."); },
    onError: (error) => toast.error("Could not submit the correction request", { description: error instanceof Error ? error.message : "Try again." }),
  });
  const items = [
    { label: "University / College", value: profile?.university, icon: Landmark },
    { label: "Department", value: profile?.department, icon: Layers },
    { label: "Program", value: profile?.program, icon: BookOpen },
    { label: "Batch", value: profile?.batch, icon: CalendarRange },
    { label: "Graduation Year", value: profile?.graduationYear, icon: CalendarCheck },
    { label: "CGPA (0–10)", value: profile?.cgpa, icon: ChartColumn },
    { label: "Active Backlogs", value: profile?.backlogs, icon: TriangleAlert },
    { label: "10th Percentage", value: profile?.academicRecords?.tenthPercentage == null ? undefined : `${profile.academicRecords.tenthPercentage}%`, icon: GraduationCap },
    { label: "12th Percentage", value: profile?.academicRecords?.twelfthPercentage == null ? undefined : `${profile.academicRecords.twelfthPercentage}%`, icon: GraduationCap },
  ];

  return (
    <ProfileSectionCard
      id={id}
      className={className}
      style={style}
      icon={GraduationCap}
      title="Academic Details"
      description="Your academic and program information."
      action={<div className="flex flex-wrap items-center justify-end gap-2">
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[hsl(var(--color-navy-50))] px-2.5 py-1 text-xs font-semibold text-[hsl(var(--secondary))] ring-1 ring-[hsl(var(--color-navy-100))] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[hsl(var(--primary)/0.5)]"
            >
              <Lock className="h-3 w-3" aria-hidden="true" />
              Managed by institution
            </button>
          </TooltipTrigger>
          <TooltipContent side="bottom" className="max-w-64 leading-relaxed">
            These details come from your institution&apos;s records and
            can&apos;t be edited here. Contact your placement office to correct
            them.
          </TooltipContent>
        </Tooltip>
        <button type="button" onClick={() => setShowCorrection((value) => !value)} className="rounded-full border border-orange-200 bg-orange-50 px-2.5 py-1 text-xs font-semibold text-[#B94B12] transition hover:bg-orange-100">Request correction</button>
      </div>}
    >
      {profile?.academicRecords?.source && <p className="mb-3 text-xs text-slate-500">Academic source: <strong className="font-semibold text-slate-700">{profile.academicRecords.sourceLabel || profile.academicRecords.source.replaceAll("_", " ")}</strong>{profile.academicRecords.lastSyncedAt ? ` · Last updated ${new Date(profile.academicRecords.lastSyncedAt).toLocaleDateString()}` : ""}</p>}
      {showCorrection && <form className="mb-4 rounded-xl border border-[#E8EDF3] bg-white p-3" onSubmit={(event) => { event.preventDefault(); correction.mutate({ message: correctionMessage.trim(), file: evidence }); }}>
        <label className="block text-xs font-semibold text-slate-600">Describe the academic record that needs correction<textarea value={correctionMessage} onChange={(event) => setCorrectionMessage(event.target.value)} minLength={5} maxLength={1000} rows={3} className="mt-1.5 w-full rounded-xl border border-slate-200 p-3 text-sm outline-none focus:border-orange-400 focus:ring-2 focus:ring-orange-100" placeholder="For example: my 12th percentage does not match the university marksheet." /></label>
        <label className="mt-3 block text-xs font-semibold text-slate-600">Supporting document <span className="font-normal text-slate-400">(optional, PDF/JPG/PNG up to 5 MB)</span><input type="file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" onChange={(event) => setEvidence(event.target.files?.[0] ?? null)} className="mt-1.5 block w-full text-xs text-slate-500 file:mr-3 file:rounded-lg file:border-0 file:bg-orange-50 file:px-3 file:py-2 file:font-semibold file:text-[#B94B12] hover:file:bg-orange-100" /></label>
        {evidence && <p className="mt-1 truncate text-[11px] text-slate-500">Selected: {evidence.name}</p>}
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2"><span className="text-[11px] text-slate-400">Official academic records remain read-only.</span><div className="flex gap-2"><button type="button" onClick={() => { setShowCorrection(false); setCorrectionMessage(""); setEvidence(null); }} className="rounded-lg px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50">Cancel</button><button type="submit" disabled={correction.isPending || correctionMessage.trim().length < 5} className="rounded-lg bg-[#F36B21] px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">{correction.isPending ? "Sending…" : "Send request"}</button></div></div>
      </form>}
      <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {items.map(({ label, value, icon: Icon }, index) => {
          // Explicit checks so legitimate zeros (e.g. 0 backlogs) still show.
          const missing = value === undefined || value === null || value === "";
          return (
            <div
              key={label}
              className={cn(
                "group flex items-center gap-3 rounded-xl border bg-[hsl(var(--muted)/0.45)] px-3.5 py-3 transition-all duration-200 hover:-translate-y-0.5 hover:bg-white hover:shadow-[var(--shadow-card)]",
                missing
                  ? "border-dashed border-[hsl(var(--border))]"
                  : "border-[hsl(var(--border)/0.8)]",
                index === items.length - 1 && "sm:col-span-2",
              )}
            >
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white text-[hsl(var(--secondary))] shadow-[var(--shadow-xs)] ring-1 ring-[hsl(var(--border)/0.6)]">
                <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <dt className="text-xs text-[hsl(var(--muted-foreground))]">
                  {label}
                </dt>
                <dd
                  className={cn(
                    "mt-0.5 truncate text-sm",
                    missing
                      ? "flex items-center gap-1.5 font-medium text-[hsl(var(--muted-foreground))]"
                      : "font-semibold text-[hsl(var(--foreground))]",
                  )}
                >
                  {missing ? (
                    <>
                      <span
                        aria-hidden="true"
                        className="h-1.5 w-1.5 rounded-full bg-[hsl(var(--muted-foreground)/0.5)]"
                      />
                      Not provided
                    </>
                  ) : (
                    value
                  )}
                </dd>
              </div>
            </div>
          );
        })}
      </dl>
    </ProfileSectionCard>
  );
}
