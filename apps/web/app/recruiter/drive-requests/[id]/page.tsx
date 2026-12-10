"use client";

import Link from "next/link";
import { useState } from "react";
import { useParams } from "next/navigation";
import { ArrowLeft, Building2, Download, FileText, LoaderCircle, MessageSquareReply, Upload } from "lucide-react";
import { toast } from "sonner";
import { DriveRequestStatus } from "@placecampus/shared-types";
import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/error-state";
import { LoadingState } from "@/components/ui/loading-state";
import { downloadDriveRequestDocument, useRecruiterDriveRequest, useReplyToDriveRequest, useResubmitDriveRequest, useUploadDriveRequestDocument } from "@/features/drive-requests/hooks/use-drive-requests";
import { RecruiterPageHeader } from "@/features/recruiter/components/recruiter-page-header";

export default function RecruiterDriveRequestDetailPage() {
  const { id } = useParams<{ id: string }>();
  const query = useRecruiterDriveRequest(id);
  const reply = useReplyToDriveRequest();
  const resubmit = useResubmitDriveRequest();
  const upload = useUploadDriveRequestDocument();
  const [message, setMessage] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [revisionTitle, setRevisionTitle] = useState("");
  const [revisionDescription, setRevisionDescription] = useState("");
  const [revisionCgpa, setRevisionCgpa] = useState("");
  const [revisionBacklogs, setRevisionBacklogs] = useState("");
  const [revisionTenth, setRevisionTenth] = useState("");
  const [revisionTwelfth, setRevisionTwelfth] = useState("");
  if (query.isLoading) return <LoadingState text="Loading request details…" />;
  if (query.isError || !query.data) return <ErrorState title="Could not load this request" description="It may have been removed or does not belong to your account." onRetry={() => void query.refetch()} />;
  const item = query.data;
  const primaryRole = item.roles?.[0];
  const prepareRevision = () => {
    setRevisionTitle(primaryRole?.jobTitle ?? item.jobTitle);
    setRevisionDescription(primaryRole?.jobDescription ?? item.jobDescription);
    setRevisionCgpa(String(primaryRole?.minimumCGPA ?? item.minimumCGPA ?? ""));
    setRevisionBacklogs(String(primaryRole?.maximumBacklogs ?? item.maximumBacklogs ?? ""));
    setRevisionTenth(String(item.minimumTenthPercentage ?? ""));
    setRevisionTwelfth(String(item.minimumTwelfthPercentage ?? ""));
  };
  const dateText = (date?: string) => date ? new Date(date).toLocaleString() : "Not scheduled";
  async function sendReply() {
    if (!message.trim()) return;
    try { await reply.mutateAsync({ id, message }); setMessage(""); toast.success("Clarification sent to the Placement Head."); }
    catch (error) { toast.error(error instanceof Error ? error.message : "Could not send your response."); }
  }
  async function addDocument() {
    if (!file) return;
    try { await upload.mutateAsync({ id, file }); setFile(null); toast.success("Document added to the request."); }
    catch (error) { toast.error(error instanceof Error ? error.message : "Could not upload the document."); }
  }
  async function resubmitRevision() {
    const roles = (item.roles?.length ? item.roles : [{ jobTitle: item.jobTitle, jobDescription: item.jobDescription, vacancies: item.vacancies, requiredSkills: item.requiredSkills, minimumCGPA: item.minimumCGPA, maximumBacklogs: item.maximumBacklogs, eligibleDepartments: item.eligibleDepartments, eligiblePrograms: item.eligiblePrograms, graduationYear: item.graduationYear, experienceRequirements: item.experienceRequirements, package: item.package, stipend: item.stipend, selectionRounds: item.selectionRounds }]).map((role, index) => ({
      jobTitle: index === 0 ? revisionTitle.trim() : role.jobTitle,
      jobDescription: index === 0 ? revisionDescription.trim() : role.jobDescription,
      vacancies: role.vacancies,
      requiredSkills: role.requiredSkills ?? [],
      minimumCGPA: index === 0 ? (revisionCgpa ? Number(revisionCgpa) : undefined) : role.minimumCGPA,
      maximumBacklogs: index === 0 ? (revisionBacklogs ? Number(revisionBacklogs) : undefined) : role.maximumBacklogs,
      eligibleDepartments: role.eligibleDepartments ?? [], eligiblePrograms: role.eligiblePrograms ?? [],
      graduationYear: role.graduationYear, experienceRequirements: role.experienceRequirements,
      package: role.package, stipend: role.stipend, selectionRounds: role.selectionRounds ?? [],
    }));
    const input = { companyName: item.companyName, companyProfile: item.companyProfile, industry: item.industry, website: item.website, contactName: item.contactName, contactEmail: item.contactEmail, contactPhone: item.contactPhone, companyLocation: item.companyLocation, jobTitle: roles[0].jobTitle, jobDescription: roles[0].jobDescription, jobType: item.jobType, jobLocation: item.jobLocation, workMode: item.workMode, vacancies: roles[0].vacancies, package: item.package, minimumPackage: item.minimumPackage, maximumPackage: item.maximumPackage, stipend: item.stipend, requiredSkills: item.requiredSkills, requiredQualifications: item.requiredQualifications, minimumCGPA: roles[0].minimumCGPA, minimumPercentage: item.minimumPercentage, minimumTenthPercentage: revisionTenth ? Number(revisionTenth) : undefined, minimumTwelfthPercentage: revisionTwelfth ? Number(revisionTwelfth) : undefined, eligibleDepartments: item.eligibleDepartments, eligiblePrograms: item.eligiblePrograms, graduationYear: item.graduationYear, maximumBacklogs: roles[0].maximumBacklogs, experienceRequirements: item.experienceRequirements, applicationOpening: item.applicationOpening, applicationDeadline: item.applicationDeadline, prePlacementTalkDate: item.prePlacementTalkDate, driveDate: item.driveDate, resultDate: item.resultDate, selectionRounds: item.selectionRounds, assessmentType: item.assessmentType, interviewMode: item.interviewMode, roles };
    try { await resubmit.mutateAsync({ id, input }); toast.success("Revised request submitted. The previous version remains in its review history."); }
    catch (error) { toast.error(error instanceof Error ? error.message : "Could not resubmit the revised request."); }
  }
  const statusLabel: Record<DriveRequestStatus, string> = { PENDING_REVIEW: "Pending review", UNDER_CLARIFICATION: "Needs your response", APPROVED: "Approved", REJECTED: "Rejected" };
  return <div className="mx-auto max-w-5xl space-y-5">
    <Link href="/recruiter/drive-requests" className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-orange-800"><ArrowLeft className="h-4 w-4" />All drive requests</Link>
    <RecruiterPageHeader eyebrow={`Recruiter / ${item.requestCode}`} title={item.companyName} highlight={item.jobTitle} description={`Submitted ${dateText(item.createdAt)}. Follow the review, clarification and approval status for this request.`} icon={Building2} action={<span className="w-fit rounded-full bg-orange-50 px-3 py-1.5 text-sm font-semibold text-orange-800">{statusLabel[item.status]}</span>} />
    {!!item.roles?.length && <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><h2 className="font-semibold text-[#10264A]">Requested job roles ({item.roles.length})</h2><div className="mt-3 grid gap-3 md:grid-cols-2">{item.roles.map((role, index) => <article key={`${role.jobTitle}-${index}`} className="rounded-xl bg-slate-50 p-4"><h3 className="font-semibold text-slate-800">{role.jobTitle}</h3><p className="mt-1 text-xs text-slate-600">{role.vacancies} openings · {role.package || role.stipend || "Compensation not specified"}</p><p className="mt-2 text-xs text-slate-600">Skills: {role.requiredSkills.join(", ") || "Not specified"} · Departments: {role.eligibleDepartments.join(", ") || "All"}</p><p className="mt-2 line-clamp-3 whitespace-pre-wrap text-xs leading-5 text-slate-600">{role.jobDescription}</p></article>)}</div></section>}
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(260px,.8fr)]">
      <div className="space-y-5">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><h2 className="font-semibold text-[#10264A]">Job and eligibility</h2><dl className="mt-4 grid gap-4 text-sm sm:grid-cols-2">{[["Job type", item.jobType.replaceAll("_", " ")], ["Location", item.jobLocation || item.companyLocation || "Not specified"], ["Openings", String(item.vacancies)], ["Compensation", item.package || item.stipend || "Not specified"], ["Eligible departments", item.eligibleDepartments.join(", ") || "All departments"], ["Graduation year", item.graduationYear || "Not specified"], ["Minimum percentage", item.minimumPercentage != null ? `${item.minimumPercentage}%` : "Not specified"], ["Maximum backlogs", item.maximumBacklogs ?? "Not specified"], ["Required skills", item.requiredSkills.join(", ") || "Not specified"], ["Recruitment date", dateText(item.driveDate)]].map(([label, value]) => <div key={String(label)}><dt className="text-xs text-slate-500">{label}</dt><dd className="mt-1 font-medium text-slate-800">{value}</dd></div>)}</dl><div className="mt-5 border-t border-slate-100 pt-4"><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Job description</p><p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-700">{item.jobDescription}</p></div></section>
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><div className="flex items-center gap-2"><MessageSquareReply className="h-4 w-4 text-orange-700"/><h2 className="font-semibold text-[#10264A]">Review conversation</h2></div>{item.messages.length ? <ol className="mt-4 space-y-3">{item.messages.map((entry) => <li key={entry.id} className="rounded-xl bg-slate-50 p-3"><div className="flex flex-wrap justify-between gap-2"><span className="text-xs font-semibold text-slate-700">{entry.authorRole === "RECRUITER" ? "You" : entry.authorRole === "PLACEMENT_OFFICER" ? "Placement Officer" : "Placement Head"}</span><time className="text-[11px] text-slate-500">{dateText(entry.createdAt)}</time></div><p className="mt-2 whitespace-pre-wrap text-sm text-slate-700">{entry.message}</p></li>)}</ol> : <p className="mt-3 text-sm text-slate-500">No clarification messages yet.</p>}{item.status === DriveRequestStatus.UNDER_CLARIFICATION && <div className="mt-4 space-y-3"><label className="block text-xs font-semibold text-slate-700">Your response<textarea value={message} onChange={(e) => setMessage(e.target.value)} maxLength={2000} className="mt-1 min-h-24 w-full rounded-xl border border-slate-200 p-3 text-sm outline-none focus:border-orange-400 focus:ring-2 focus:ring-orange-100" placeholder="Answer the Placement Head's questions…" /></label><Button type="button" disabled={reply.isPending || !message.trim()} onClick={() => void sendReply()} className="rounded-xl bg-[#FF6500] text-white hover:bg-orange-700">{reply.isPending && <LoaderCircle className="mr-2 h-4 w-4 animate-spin" />}Send response</Button></div>}{item.reviewReason && item.status === DriveRequestStatus.REJECTED && <p className="mt-4 rounded-xl bg-rose-50 p-3 text-sm text-rose-800"><strong>Review reason:</strong> {item.reviewReason}</p>}</section>
        {item.status === DriveRequestStatus.UNDER_CLARIFICATION && <section className="rounded-2xl border border-orange-200 bg-orange-50/50 p-5"><h2 className="font-semibold text-[#10264A]">Revise primary role and resubmit</h2><p className="mt-1 text-xs leading-5 text-slate-600">Change the primary role details requested by the Placement Head. Other roles remain as submitted, and the previous version is retained.</p><div className="mt-3 grid gap-3 sm:grid-cols-2"><label className="text-xs font-semibold text-slate-700">Role title<input onFocus={() => { if (!revisionTitle) prepareRevision(); }} value={revisionTitle} onChange={(e) => setRevisionTitle(e.target.value)} className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm font-normal" placeholder={primaryRole?.jobTitle ?? item.jobTitle} /></label><label className="text-xs font-semibold text-slate-700">Minimum CGPA<input type="number" min="0" max="10" step="0.1" onFocus={() => { if (!revisionTitle) prepareRevision(); }} value={revisionCgpa} onChange={(e) => setRevisionCgpa(e.target.value)} className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm font-normal" placeholder="No minimum" /></label><label className="text-xs font-semibold text-slate-700">Minimum 10th percentage<input type="number" min="0" max="100" step="0.1" onFocus={() => { if (!revisionTitle) prepareRevision(); }} value={revisionTenth} onChange={(e) => setRevisionTenth(e.target.value)} className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm font-normal" placeholder="No minimum" /></label><label className="text-xs font-semibold text-slate-700">Minimum 12th percentage<input type="number" min="0" max="100" step="0.1" onFocus={() => { if (!revisionTitle) prepareRevision(); }} value={revisionTwelfth} onChange={(e) => setRevisionTwelfth(e.target.value)} className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm font-normal" placeholder="No minimum" /></label></div><label className="mt-3 block text-xs font-semibold text-slate-700">Role description<textarea onFocus={() => { if (!revisionTitle) prepareRevision(); }} value={revisionDescription} onChange={(e) => setRevisionDescription(e.target.value)} minLength={20} maxLength={10000} className="mt-1 min-h-24 w-full rounded-lg border border-slate-200 bg-white p-3 text-sm font-normal" placeholder="Revised role description" /></label><Button type="button" disabled={resubmit.isPending} onClick={() => { if (!revisionTitle) prepareRevision(); else void resubmitRevision(); }} className="mt-3 rounded-xl bg-[#FF6500] text-white hover:bg-orange-700">{resubmit.isPending ? "Submitting revision…" : "Save revision and resubmit"}</Button></section>}
      </div>
      <aside className="space-y-5">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><h2 className="font-semibold text-[#10264A]">Company and recruiter</h2><dl className="mt-4 space-y-3 text-sm"><Detail label="Company profile" value={item.companyProfile || "Not provided"}/><Detail label="Industry" value={item.industry || "Not specified"}/><Detail label="Website" value={item.website || "Not specified"}/><Detail label="Contact" value={`${item.contactName} · ${item.contactEmail}`}/><Detail label="Phone" value={item.contactPhone || "Not provided"}/></dl></section>
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><div className="flex items-center justify-between gap-2"><h2 className="font-semibold text-[#10264A]">Documents</h2><span className="text-xs text-slate-500">{item.documents.length} files</span></div><ul className="mt-3 space-y-2">{item.documents.map((doc) => <li key={doc.id} className="flex items-center gap-2 rounded-xl bg-slate-50 p-3"><FileText className="h-4 w-4 shrink-0 text-orange-700"/><span className="min-w-0 flex-1 truncate text-xs font-medium text-slate-700">{doc.originalName}</span><button type="button" aria-label={`Download ${doc.originalName}`} onClick={() => void downloadDriveRequestDocument(id, doc.id, doc.originalName, "recruiter").catch(() => toast.error("Could not download this file."))} className="rounded-lg p-1.5 text-slate-500 hover:bg-white hover:text-orange-800"><Download className="h-4 w-4"/></button></li>)}</ul>{item.status !== DriveRequestStatus.APPROVED && item.status !== DriveRequestStatus.REJECTED && <div className="mt-4"><label className="block text-xs font-semibold text-slate-700">Add a review document<input type="file" accept=".pdf,.doc,.docx" onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="mt-2 block w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-orange-50 file:px-3 file:py-2 file:font-semibold file:text-orange-800"/></label><Button type="button" variant="outline" disabled={!file || upload.isPending} onClick={() => void addDocument()} className="mt-3 w-full rounded-xl">{upload.isPending ? <LoaderCircle className="mr-2 h-4 w-4 animate-spin"/> : <Upload className="mr-2 h-4 w-4"/>}Upload document</Button></div>}</section>
        {item.placementDriveId && <section className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900"><p className="font-semibold">Approved and converted</p><p className="mt-1 text-xs leading-5">A linked placement drive is ready for institutional scheduling and publication.</p></section>}
      </aside>
    </div>
  </div>;
}

function Detail({ label, value }: { label: string; value: string }) { return <div><dt className="text-xs text-slate-500">{label}</dt><dd className="mt-0.5 break-words font-medium text-slate-700">{value}</dd></div>; }
