"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowLeft, CalendarClock, Save, SearchX } from "lucide-react";
import { toast } from "sonner";
import { DriveStatus } from "@placecampus/shared-types";
import { usePlacementDrive, useUpdateDrive } from "@/features/drives/hooks/use-drives";
import { PlacementPageHeader, PlacementStatusBadge } from "@/features/placement-operations/components/placement-ui";

const dateValue = (value?: string) => value ? new Date(value).toISOString().slice(0, 10) : "";
const inputClass = "mt-1 h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-[#142E52] outline-none focus:border-[#F15A24] focus:ring-2 focus:ring-[#F15A24]/15";

export default function ManageDriveSchedulePage() {
  const { id } = useParams() as { id: string };
  const router = useRouter();
  const { data: drive, isLoading, isError } = usePlacementDrive(id);
  const update = useUpdateDrive();
  type OperationalFields = {
    applicationStart: string; applicationDeadline: string; driveDate: string;
    prePlacementTalkDate: string; resultDate: string; interviewMode: string;
    publicationInstructions: string;
  };
  const [values, setValues] = useState<OperationalFields | null>(null);

  if (isLoading) return <div className="h-72 animate-pulse rounded-2xl bg-white" aria-label="Loading drive schedule" />;
  if (isError || !drive) return <section className="rounded-2xl border bg-white p-10 text-center"><SearchX className="mx-auto h-8 w-8 text-slate-400" /><h1 className="mt-3 font-semibold text-[#142E52]">Drive could not be loaded</h1><Link className="mt-4 inline-block text-sm text-orange-600" href="/placement/drives">Back to drives</Link></section>;
  if (drive.status !== DriveStatus.DRAFT) return <section className="rounded-2xl border bg-white p-10 text-center"><h1 className="font-semibold text-[#142E52]">This drive is no longer awaiting publication</h1><p className="mt-2 text-sm text-slate-500">Recruiter-submitted details are locked after publication.</p><Link className="mt-4 inline-block text-sm text-orange-600" href={`/placement/drives/${id}`}>Back to drive</Link></section>;

  const fields: OperationalFields = values ?? {
    applicationStart: dateValue(drive.applicationStart),
    applicationDeadline: dateValue(drive.applicationDeadline),
    driveDate: dateValue(drive.driveDate),
    prePlacementTalkDate: dateValue(drive.prePlacementTalkDate),
    resultDate: dateValue(drive.resultDate),
    interviewMode: drive.interviewMode ?? "",
    publicationInstructions: drive.publicationInstructions ?? "",
  };
  const change = (key: string, value: string) => setValues((current) => ({ ...fields, ...current, [key]: value }));
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    try {
      await update.mutateAsync({ id, data: fields });
      toast.success("Operational schedule saved");
      router.push(`/placement/drives/${id}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save the schedule");
    }
  };

  return <div className="space-y-5 pb-8">
    <Link href={`/placement/drives/${id}`} className="inline-flex items-center gap-2 text-sm font-semibold text-slate-600 hover:text-orange-600"><ArrowLeft className="h-4 w-4" />Back to drive</Link>
    <PlacementPageHeader section="Recruitment" context="Recruitment Management" title="Manage recruitment schedule" description={`${drive.companyName} · ${drive.roleTitle}. Recruiter-submitted company and eligibility details stay locked.`} icon={CalendarClock} action={<PlacementStatusBadge status={drive.status} />} />
    <form onSubmit={submit} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
      <h2 className="text-lg font-semibold text-[#142E52]">Operational details</h2>
      <p className="mt-1 text-sm text-slate-500">Set application and recruitment dates before publishing the approved drive.</p>
      <div className="mt-6 grid gap-5 sm:grid-cols-2">
        {[["applicationStart", "Application opens"], ["applicationDeadline", "Application deadline"], ["driveDate", "Recruitment date"], ["prePlacementTalkDate", "Pre placement talk"], ["resultDate", "Expected result date"]].map(([key, label]) => <label key={key} className="text-sm font-medium text-[#193354]">{label}<input type="date" className={inputClass} value={fields[key as keyof OperationalFields]} onChange={(event) => change(key, event.target.value)} /></label>)}
        <label className="text-sm font-medium text-[#193354]">Interview mode<input className={inputClass} maxLength={80} value={fields.interviewMode} onChange={(event) => change("interviewMode", event.target.value)} placeholder="Online / On campus" /></label>
        <label className="text-sm font-medium text-[#193354] sm:col-span-2">Instructions for students<textarea className={`${inputClass} h-28 py-3`} maxLength={2000} value={fields.publicationInstructions} onChange={(event) => change("publicationInstructions", event.target.value)} placeholder="Share operational information for applicants" /></label>
      </div>
      <div className="mt-7 flex justify-end gap-3 border-t border-slate-100 pt-5"><Link href={`/placement/drives/${id}`} className="inline-flex h-10 items-center rounded-xl border border-slate-200 px-4 text-sm font-semibold text-[#193354]">Cancel</Link><button disabled={update.isPending} className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#F15A24] px-4 text-sm font-semibold text-white disabled:opacity-60"><Save className="h-4 w-4" />{update.isPending ? "Saving..." : "Save schedule"}</button></div>
    </form>
  </div>;
}
