"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, FilePenLine, SearchX } from "lucide-react";
import { DriveForm } from "@/features/drives/components/drive-form";
import { driveCardClassName } from "@/features/drives/components/drive-admin-ui";
import { usePlacementDrive } from "@/features/drives/hooks/use-drives";
import { PlacementPageHeader, PlacementStatusBadge } from "@/features/placement-operations/components/placement-ui";

export default function EditDrivePage() {
  const { id } = useParams() as { id: string };
  const { data: drive, isLoading, isError, refetch } = usePlacementDrive(id);

  return (
    <div className="space-y-5 pb-8">
      <Link
        href={`/placement/drives/${id}`}
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#10264A]/70 transition-colors hover:text-[#FF6500]"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />Back to Drive Details
      </Link>

      <PlacementPageHeader section="Recruitment" context="Recruitment Management" title="Edit Placement Drive" description={drive ? `Update the recruitment details, eligibility criteria and required skills for ${drive.companyName} · ${drive.roleTitle}.` : "Update the recruitment details, eligibility criteria and required skills."} icon={FilePenLine} action={drive ? <PlacementStatusBadge status={drive.status} /> : undefined} />

      {isLoading ? (
        <div className="space-y-5" aria-label="Loading drive">
          <div className="h-[68px] animate-pulse rounded-[20px] bg-white" />
          <div className="h-[520px] animate-pulse rounded-[20px] bg-white" />
        </div>
      ) : !drive ? (
        <div className={`${driveCardClassName} flex flex-col items-center gap-3 px-6 py-14 text-center`}>
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#FFF1E8] text-[#FF6500]">
            <SearchX className="h-6 w-6" aria-hidden="true" />
          </span>
          <h2 className="text-lg font-bold text-[#10264A]">{isError ? "Drive could not be loaded" : "Drive not found"}</h2>
          <p className="max-w-md text-sm text-slate-500">
            {isError ? "Check your connection and try again." : "This drive may have been removed, or the link is incorrect."}
          </p>
          <div className="flex gap-2 pt-1">
            {isError && (
              <button type="button" onClick={() => void refetch()} className="h-10 rounded-xl bg-[#FF6500] px-4 text-sm font-semibold text-white hover:bg-[#E85C00]">
                Try again
              </button>
            )}
            <Link href="/placement/drives" className="inline-flex h-10 items-center rounded-xl border border-slate-300 px-4 text-sm font-semibold text-[#10264A] hover:bg-slate-50">
              Back to Drives
            </Link>
          </div>
        </div>
      ) : (
        <DriveForm key={drive.id} initialData={drive} />
      )}
    </div>
  );
}
