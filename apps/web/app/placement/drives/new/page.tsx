import { BriefcaseBusiness, FileEdit } from "lucide-react";
import { DriveForm } from "@/features/drives/components/drive-form";
import { PlacementPageHeader } from '@/features/placement-operations/components/placement-ui';

export default function NewDrivePage() {
  return (
    <div className="mx-auto w-full max-w-[1280px] space-y-5 pb-8">
      <PlacementPageHeader section="Recruitment" context="Recruitment Management" title="Create Placement Drive" description="Configure recruitment details, eligibility criteria and required skills for a new placement opportunity." icon={BriefcaseBusiness} action={<span className="inline-flex h-9 items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 text-xs font-semibold text-amber-800"><FileEdit className="h-3.5 w-3.5" aria-hidden="true" />Draft</span>} />

      <DriveForm />
    </div>
  );
}
