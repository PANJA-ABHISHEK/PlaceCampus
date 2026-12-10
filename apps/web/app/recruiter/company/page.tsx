"use client";

import { useQuery } from "@tanstack/react-query";
import { Building2, BriefcaseBusiness, MapPin, Globe2, Mail, Phone } from "lucide-react";
import { LoadingState } from "@/components/ui/loading-state";
import { ErrorState } from "@/components/ui/error-state";
import { RecruiterPageHeader } from "@/features/recruiter/components/recruiter-page-header";
import { apiClient } from "@/lib/api-client";

export default function RecruiterCompanyPage() {
  const profile = useQuery({ queryKey: ["recruiter", "company-profile"], queryFn: () => apiClient.get<any>("/recruiter/company/profile") });
  const companyData = useQuery({ queryKey: ["recruiter", "company-drives"], queryFn: () => apiClient.get<any>("/recruiter/company/drives") });
  if (profile.isLoading) return <LoadingState text="Loading company profile…"/>;
  if (profile.isError || !profile.data) return <ErrorState title="Company profile unavailable" description={profile.error instanceof Error ? profile.error.message : "Approved recruiter profile is not available."} onRetry={() => void profile.refetch()}/>;
  const p = profile.data;
  const company = p.company ?? {};
  return <div className="mx-auto max-w-6xl space-y-5"><RecruiterPageHeader eyebrow="Recruiter / Company" title="Company" highlight="profile" description="Verified employer details and company-owned placement activity." icon={Building2}/>
    <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-7"><div className="flex items-start gap-4"><span className="flex h-12 w-12 items-center justify-center rounded-xl bg-orange-50 text-orange-700"><Building2 className="h-6 w-6"/></span><div><h2 className="text-xl font-bold text-[#10264A]">{company.name ?? p.companyName}</h2><p className="mt-1 text-sm text-slate-500">Verified recruiter company</p></div></div><dl className="mt-6 grid gap-4 sm:grid-cols-2">{[["Website", p.companyWebsite ?? company.website, Globe2], ["Address", p.companyAddress ?? company.location, MapPin], ["Recruiter email", p.workEmail, Mail], ["Contact number", p.contactPhone, Phone], ["Designation", p.designation, BriefcaseBusiness]].map(([label, value, Icon]: any) => <div key={label} className="flex gap-3 rounded-xl bg-slate-50 p-3"><Icon className="mt-0.5 h-4 w-4 text-orange-700"/><div><dt className="text-xs text-slate-500">{label}</dt><dd className="text-sm font-medium text-slate-800">{value || "—"}</dd></div></div>)}</dl></section>
    <section className="grid gap-4 md:grid-cols-2"><article className="rounded-2xl border border-slate-200 bg-white p-5"><h2 className="font-semibold text-[#10264A]">Company placement drives</h2>{companyData.isLoading ? <p className="mt-3 text-sm text-slate-500">Loading…</p> : <div className="mt-3 space-y-2">{(companyData.data?.drives ?? []).length ? companyData.data.drives.map((drive: any) => <div key={drive._id} className="rounded-xl bg-slate-50 p-3"><p className="text-sm font-semibold">{drive.roleTitle}</p><p className="mt-1 text-xs text-slate-500">{drive.companyName} · {drive.status}</p></div>) : <p className="text-sm text-slate-500">Approved placement drives will appear here.</p>}</div>}</article><article className="rounded-2xl border border-slate-200 bg-white p-5"><h2 className="font-semibold text-[#10264A]">Drive requests</h2><div className="mt-3 space-y-2">{(companyData.data?.requests ?? []).length ? companyData.data.requests.map((request: any) => <div key={request._id} className="rounded-xl bg-slate-50 p-3"><p className="text-sm font-semibold">{request.requestCode}</p><p className="mt-1 text-xs text-slate-500">{request.roles?.length || 1} job role(s) · {request.status.replaceAll("_", " ")}</p></div>) : <p className="text-sm text-slate-500">No drive requests are awaiting approval.</p>}</div></article></section>
  </div>;
}
