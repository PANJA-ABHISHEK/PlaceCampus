"use client";

import Link from "next/link";
import { useState, type FormEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Building2, BriefcaseBusiness, CalendarDays, FileUp, LoaderCircle, Send, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useCreateDriveRequest, useUploadDriveRequestDocument, type CreateDriveRequestInput } from "@/features/drive-requests/hooks/use-drive-requests";
import { RecruiterPageHeader } from "@/features/recruiter/components/recruiter-page-header";
import { apiClient } from "@/lib/api-client";

const fieldClass = "mt-1 h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-orange-400 focus:ring-2 focus:ring-orange-100";
const areaClass = "mt-1 min-h-28 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-orange-400 focus:ring-2 focus:ring-orange-100";

type RecruiterCompanyProfile = {
  company?: { name?: string; website?: string; location?: string };
  companyName?: string; companyWebsite?: string; companyAddress?: string; verificationDetails?: string;
  fullName?: string; workEmail?: string; contactPhone?: string;
};

export default function NewRecruiterDriveRequestPage() {
  const router = useRouter();
  const create = useCreateDriveRequest();
  const upload = useUploadDriveRequestDocument();
  const companyProfile = useQuery({ queryKey: ["recruiter", "company-profile"], queryFn: () => apiClient.get<RecruiterCompanyProfile>("/recruiter/company/profile") });
  const registeredCompany = companyProfile.data;
  const registeredCompanyName = registeredCompany?.company?.name ?? registeredCompany?.companyName ?? "";
  const registeredWebsite = registeredCompany?.companyWebsite ?? registeredCompany?.company?.website ?? "";
  const registeredLocation = registeredCompany?.companyAddress ?? registeredCompany?.company?.location ?? "";
  const registeredContactName = registeredCompany?.fullName ?? "";
  const registeredContactEmail = registeredCompany?.workEmail ?? "";
  const registeredContactPhone = registeredCompany?.contactPhone ?? "";
  const [files, setFiles] = useState<File[]>([]);
  const [extraRoles, setExtraRoles] = useState<Array<{ jobTitle: string; jobDescription: string; vacancies: string; requiredSkills: string; minimumCGPA: string; maximumBacklogs: string; eligibleDepartments: string; graduationYear: string; experienceRequirements: string; package: string; stipend: string; selectionRounds: string }>>([]);
  const [form, setForm] = useState({
    companyName: "", companyProfile: "", industry: "", website: "", contactName: "", contactEmail: "", contactPhone: "", companyLocation: "",
    jobTitle: "", jobDescription: "", jobType: "FULL_TIME" as CreateDriveRequestInput["jobType"], jobLocation: "", workMode: "", vacancies: "1", package: "", minimumPackage: "", maximumPackage: "", stipend: "",
    requiredSkills: "", requiredQualifications: "", minimumCGPA: "", minimumPercentage: "", minimumTenthPercentage: "", minimumTwelfthPercentage: "", eligibleDepartments: "", graduationYear: "", maximumBacklogs: "0", experienceRequirements: "",
    applicationOpening: "", applicationDeadline: "", prePlacementTalkDate: "", driveDate: "", resultDate: "", selectionRounds: "Resume screening, Technical interview, HR interview", assessmentType: "", interviewMode: "",
  });
  const set = (name: keyof typeof form, value: string) => setForm((current) => ({ ...current, [name]: value }));
  const updateRole = (index: number, name: string, value: string) => setExtraRoles((items) => items.map((role, i) => i === index ? { ...role, [name]: value } : role));

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const input: CreateDriveRequestInput = {
      ...form,
      vacancies: Number(form.vacancies),
      minimumPackage: form.minimumPackage ? Number(form.minimumPackage) : undefined,
      maximumPackage: form.maximumPackage ? Number(form.maximumPackage) : undefined,
      minimumPercentage: form.minimumPercentage ? Number(form.minimumPercentage) : undefined,
      minimumTenthPercentage: form.minimumTenthPercentage ? Number(form.minimumTenthPercentage) : undefined,
      minimumTwelfthPercentage: form.minimumTwelfthPercentage ? Number(form.minimumTwelfthPercentage) : undefined,
      minimumCGPA: form.minimumCGPA ? Number(form.minimumCGPA) : undefined,
      graduationYear: form.graduationYear ? Number(form.graduationYear) : undefined,
      maximumBacklogs: form.maximumBacklogs ? Number(form.maximumBacklogs) : undefined,
      requiredSkills: list(form.requiredSkills), eligibleDepartments: list(form.eligibleDepartments), selectionRounds: list(form.selectionRounds),
      roles: [
        { jobTitle: form.jobTitle, jobDescription: form.jobDescription, vacancies: Number(form.vacancies), requiredSkills: list(form.requiredSkills), minimumCGPA: form.minimumCGPA ? Number(form.minimumCGPA) : undefined, maximumBacklogs: form.maximumBacklogs ? Number(form.maximumBacklogs) : undefined, eligibleDepartments: list(form.eligibleDepartments), graduationYear: form.graduationYear ? Number(form.graduationYear) : undefined, experienceRequirements: form.experienceRequirements || undefined, package: form.package || undefined, stipend: form.stipend || undefined, selectionRounds: list(form.selectionRounds) },
        ...extraRoles.map((role) => ({ jobTitle: role.jobTitle, jobDescription: role.jobDescription, vacancies: Number(role.vacancies), requiredSkills: list(role.requiredSkills), minimumCGPA: role.minimumCGPA ? Number(role.minimumCGPA) : undefined, maximumBacklogs: role.maximumBacklogs ? Number(role.maximumBacklogs) : undefined, eligibleDepartments: list(role.eligibleDepartments), graduationYear: role.graduationYear ? Number(role.graduationYear) : undefined, experienceRequirements: role.experienceRequirements || undefined, package: role.package || undefined, stipend: role.stipend || undefined, selectionRounds: list(role.selectionRounds) })),
      ],
      applicationOpening: form.applicationOpening || undefined, applicationDeadline: form.applicationDeadline || undefined, prePlacementTalkDate: form.prePlacementTalkDate || undefined, driveDate: form.driveDate || undefined, resultDate: form.resultDate || undefined,
      companyName: registeredCompanyName, website: registeredWebsite || undefined, contactName: registeredContactName, contactEmail: registeredContactEmail, contactPhone: registeredContactPhone || undefined, companyLocation: registeredLocation || undefined,
      companyProfile: form.companyProfile || undefined, industry: form.industry || undefined, jobLocation: form.jobLocation || undefined, workMode: form.workMode || undefined, package: form.package || undefined, stipend: form.stipend || undefined, requiredQualifications: form.requiredQualifications || undefined, experienceRequirements: form.experienceRequirements || undefined, assessmentType: form.assessmentType || undefined, interviewMode: form.interviewMode || undefined,
    } as CreateDriveRequestInput;
    try {
      const request = await create.mutateAsync(input);
      let failed = false;
      for (const file of files) {
        try { await upload.mutateAsync({ id: request.id, file }); }
        catch { failed = true; break; }
      }
      if (failed) toast.error("Request saved, but a document could not be uploaded. Add it from the request details page.");
      else toast.success("Drive request submitted for Placement Head review.");
      router.push(`/recruiter/drive-requests/${request.id}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The drive request could not be submitted.");
    }
  }

  return <div className="mx-auto max-w-5xl space-y-5">
    <Link href="/recruiter/drive-requests" className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-orange-800"><ArrowLeft className="h-4 w-4" />All drive requests</Link>
    <RecruiterPageHeader eyebrow="Recruiter / New request" title="Submit a placement" highlight="drive" description="Share the role, eligibility and hiring schedule. The Placement Head will review this request before a student facing drive is created." icon={BriefcaseBusiness} />
    <form onSubmit={submit} className="space-y-5">
      <Section icon={<Building2 className="h-4 w-4" />} title="Company information" description="Verified company and recruiter details are prefilled from your account.">
        <Grid><Field label="Company name" required><input required maxLength={160} value={registeredCompanyName} readOnly className={fieldClass} /></Field><Field label="Industry"><input maxLength={120} value={form.industry} onChange={(e) => set("industry", e.target.value)} className={fieldClass} /></Field><Field label="Website"><input type="url" placeholder="https://example.com" value={registeredWebsite} readOnly className={fieldClass} /></Field><Field label="Company location"><input value={registeredLocation} readOnly className={fieldClass} /></Field><Field label="Recruiter contact" required><input required value={registeredContactName} readOnly className={fieldClass} /></Field><Field label="Contact email" required><input required type="email" value={registeredContactEmail} readOnly className={fieldClass} /></Field><Field label="Contact phone"><input type="tel" value={registeredContactPhone} readOnly className={fieldClass} /></Field><Field label="Company profile"><textarea maxLength={3000} value={form.companyProfile} onChange={(e) => set("companyProfile", e.target.value)} className={areaClass} /></Field></Grid>
      </Section>
      <Section icon={<BriefcaseBusiness className="h-4 w-4" />} title="Job and eligibility" description="Eligibility criteria are reviewed before the approved drive is published.">
        <Grid><Field label="Job title" required><input required value={form.jobTitle} onChange={(e) => set("jobTitle", e.target.value)} className={fieldClass} /></Field><Field label="Job type" required><select required value={form.jobType} onChange={(e) => set("jobType", e.target.value)} className={fieldClass}><option value="FULL_TIME">Full time</option><option value="INTERNSHIP">Internship</option><option value="INTERNSHIP_PLUS_FULL_TIME">Internship + full time</option></select></Field><Field label="Job location"><input value={form.jobLocation} onChange={(e) => set("jobLocation", e.target.value)} className={fieldClass} /></Field><Field label="Work mode"><select value={form.workMode} onChange={(e) => set("workMode", e.target.value)} className={fieldClass}><option value="">Select work mode</option><option>On-site</option><option>Hybrid</option><option>Remote</option></select></Field><Field label="Number of openings" required><input required type="number" min="1" max="100000" value={form.vacancies} onChange={(e) => set("vacancies", e.target.value)} className={fieldClass} /></Field><Field label="Package / CTC"><input placeholder="e.g. 8 LPA" value={form.package} onChange={(e) => set("package", e.target.value)} className={fieldClass} /></Field><Field label="Minimum package (LPA)"><input type="number" min="0" step="0.01" value={form.minimumPackage} onChange={(e) => set("minimumPackage", e.target.value)} className={fieldClass} /></Field><Field label="Maximum package (LPA)"><input type="number" min="0" step="0.01" value={form.maximumPackage} onChange={(e) => set("maximumPackage", e.target.value)} className={fieldClass} /></Field><Field label="Internship stipend"><input value={form.stipend} onChange={(e) => set("stipend", e.target.value)} className={fieldClass} /></Field><Field label="Minimum CGPA (0–10)"><input type="number" min="0" max="10" step="0.01" value={form.minimumCGPA} onChange={(e) => set("minimumCGPA", e.target.value)} className={fieldClass} /></Field><Field label="Minimum academic percentage"><input type="number" min="0" max="100" step="0.01" value={form.minimumPercentage} onChange={(e) => set("minimumPercentage", e.target.value)} className={fieldClass} /></Field><Field label="Minimum 10th percentage"><input type="number" min="0" max="100" step="0.01" value={form.minimumTenthPercentage} onChange={(e) => set("minimumTenthPercentage", e.target.value)} className={fieldClass} /></Field><Field label="Minimum 12th percentage"><input type="number" min="0" max="100" step="0.01" value={form.minimumTwelfthPercentage} onChange={(e) => set("minimumTwelfthPercentage", e.target.value)} className={fieldClass} /></Field><Field label="Eligible departments (comma separated)"><input placeholder="CSE, ECE, IT" value={form.eligibleDepartments} onChange={(e) => set("eligibleDepartments", e.target.value)} className={fieldClass} /></Field><Field label="Graduation year"><input type="number" min="2000" max="2100" value={form.graduationYear} onChange={(e) => set("graduationYear", e.target.value)} className={fieldClass} /></Field><Field label="Maximum backlogs"><input type="number" min="0" value={form.maximumBacklogs} onChange={(e) => set("maximumBacklogs", e.target.value)} className={fieldClass} /></Field><Field label="Required skills (comma separated)"><input placeholder="Java, SQL, communication" value={form.requiredSkills} onChange={(e) => set("requiredSkills", e.target.value)} className={fieldClass} /></Field><Field label="Required qualifications"><input value={form.requiredQualifications} onChange={(e) => set("requiredQualifications", e.target.value)} className={fieldClass} /></Field><Field label="Experience requirements"><input value={form.experienceRequirements} onChange={(e) => set("experienceRequirements", e.target.value)} className={fieldClass} /></Field><Field label="Job description" required full><textarea required minLength={20} maxLength={10000} value={form.jobDescription} onChange={(e) => set("jobDescription", e.target.value)} className={areaClass} /></Field></Grid>
      </Section>
      <Section icon={<BriefcaseBusiness className="h-4 w-4" />} title="Additional job roles" description="Each role is saved separately under this single drive request.">
        <div className="space-y-4">{extraRoles.map((role, index) => <div key={index} className="rounded-xl border border-slate-200 p-4"><div className="mb-3 flex items-center justify-between"><h3 className="font-semibold text-[#10264A]">Role {index + 2}</h3><button type="button" onClick={() => setExtraRoles((items) => items.filter((_, i) => i !== index))} className="inline-flex items-center gap-1 text-xs font-semibold text-rose-700"><Trash2 className="h-3.5 w-3.5"/>Remove</button></div><Grid>
          <Field label="Job title" required><input required value={role.jobTitle} onChange={(e) => updateRole(index, "jobTitle", e.target.value)} className={fieldClass}/></Field><Field label="Openings" required><input required type="number" min="1" value={role.vacancies} onChange={(e) => updateRole(index, "vacancies", e.target.value)} className={fieldClass}/></Field>
          <Field label="Required skills"><input value={role.requiredSkills} onChange={(e) => updateRole(index, "requiredSkills", e.target.value)} className={fieldClass}/></Field><Field label="Minimum CGPA"><input type="number" min="0" max="10" step="0.01" value={role.minimumCGPA} onChange={(e) => updateRole(index, "minimumCGPA", e.target.value)} className={fieldClass}/></Field>
          <Field label="Maximum backlogs"><input type="number" min="0" value={role.maximumBacklogs} onChange={(e) => updateRole(index, "maximumBacklogs", e.target.value)} className={fieldClass}/></Field><Field label="Eligible departments"><input value={role.eligibleDepartments} onChange={(e) => updateRole(index, "eligibleDepartments", e.target.value)} className={fieldClass}/></Field>
          <Field label="Graduation year"><input type="number" min="2000" max="2100" value={role.graduationYear} onChange={(e) => updateRole(index, "graduationYear", e.target.value)} className={fieldClass}/></Field><Field label="Experience requirements"><input value={role.experienceRequirements} onChange={(e) => updateRole(index, "experienceRequirements", e.target.value)} className={fieldClass}/></Field>
          <Field label="Package / CTC"><input value={role.package} onChange={(e) => updateRole(index, "package", e.target.value)} className={fieldClass}/></Field><Field label="Stipend"><input value={role.stipend} onChange={(e) => updateRole(index, "stipend", e.target.value)} className={fieldClass}/></Field>
          <Field label="Selection rounds"><input value={role.selectionRounds} onChange={(e) => updateRole(index, "selectionRounds", e.target.value)} className={fieldClass}/></Field><Field label="Job description" required full><textarea required minLength={20} value={role.jobDescription} onChange={(e) => updateRole(index, "jobDescription", e.target.value)} className={areaClass}/></Field>
        </Grid></div>)}<Button type="button" variant="outline" disabled={extraRoles.length >= 19} onClick={() => setExtraRoles((items) => [...items, { jobTitle: "", jobDescription: "", vacancies: "1", requiredSkills: "", minimumCGPA: "", maximumBacklogs: "0", eligibleDepartments: "", graduationYear: "", experienceRequirements: "", package: "", stipend: "", selectionRounds: form.selectionRounds }])} className="rounded-xl"><Plus className="mr-2 h-4 w-4"/>Add another role</Button></div>
      </Section>
      <Section icon={<CalendarDays className="h-4 w-4" />} title="Hiring schedule and documents" description="Dates and files are shared with reviewers and linked to the request record.">
        <Grid><Field label="Applications open"><input type="date" value={form.applicationOpening} onChange={(e) => set("applicationOpening", e.target.value)} className={fieldClass} /></Field><Field label="Application deadline"><input type="date" value={form.applicationDeadline} onChange={(e) => set("applicationDeadline", e.target.value)} className={fieldClass} /></Field><Field label="Pre-placement talk"><input type="datetime-local" value={form.prePlacementTalkDate} onChange={(e) => set("prePlacementTalkDate", e.target.value)} className={fieldClass} /></Field><Field label="Recruitment drive date"><input type="datetime-local" value={form.driveDate} onChange={(e) => set("driveDate", e.target.value)} className={fieldClass} /></Field><Field label="Final result announcement"><input type="date" value={form.resultDate} onChange={(e) => set("resultDate", e.target.value)} className={fieldClass} /></Field><Field label="Selection rounds (comma separated)"><input value={form.selectionRounds} onChange={(e) => set("selectionRounds", e.target.value)} className={fieldClass} /></Field><Field label="Assessment type"><input value={form.assessmentType} onChange={(e) => set("assessmentType", e.target.value)} className={fieldClass} /></Field><Field label="Interview mode"><input placeholder="On campus / online" value={form.interviewMode} onChange={(e) => set("interviewMode", e.target.value)} className={fieldClass} /></Field><Field label="JD / company documents (PDF, DOC, DOCX)" full><label className="mt-1 flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border border-dashed border-slate-300 px-4 py-3 text-sm text-slate-600 transition hover:border-orange-400 hover:bg-orange-50/50"><FileUp className="h-5 w-5 text-orange-700" /><span className="min-w-0 flex-1 truncate">{files.length ? files.map((file) => file.name).join(", ") : "Choose documents · maximum 10 MB each"}</span><input type="file" multiple accept=".pdf,.doc,.docx" className="sr-only" onChange={(e) => setFiles(Array.from(e.target.files ?? []))} /></label><p className="mt-1 text-xs text-slate-500">Documents upload after the request is created. File size is limited to 10 MB.</p></Field></Grid>
      </Section>
      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end"><Button type="button" variant="outline" asChild className="rounded-xl"><Link href="/recruiter/drive-requests">Cancel</Link></Button><Button type="submit" disabled={create.isPending || upload.isPending} className="rounded-xl bg-[#FF6500] text-white hover:bg-orange-700">{create.isPending || upload.isPending ? <LoaderCircle className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" />}Submit for review</Button></div>
    </form>
  </div>;
}

function list(value: string) { return value.split(",").map((part) => part.trim()).filter(Boolean); }
function Section({ icon, title, description, children }: { icon: ReactNode; title: string; description: string; children: ReactNode }) { return <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6"><div className="mb-5 flex gap-3"><span className="flex h-9 w-9 items-center justify-center rounded-xl bg-orange-50 text-orange-700">{icon}</span><div><h2 className="font-semibold text-[#10264A]">{title}</h2><p className="mt-1 text-xs text-slate-500">{description}</p></div></div>{children}</section>; }
function Grid({ children }: { children: ReactNode }) { return <div className="grid gap-x-4 gap-y-4 sm:grid-cols-2">{children}</div>; }
function Field({ label, required, full, children }: { label: string; required?: boolean; full?: boolean; children: ReactNode }) { return <label className={`block min-w-0 text-xs font-semibold text-slate-700 ${full ? "sm:col-span-2" : ""}`}>{label}{required && <span className="ml-1 text-rose-600">*</span>}{children}</label>; }
