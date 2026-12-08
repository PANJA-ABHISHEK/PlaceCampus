"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Building2, Globe2, MapPin, Users } from "lucide-react";
import { usePlacementCompany } from "@/features/placement-operations/hooks";
import { PlacementPageHeader, PlacementStatusBadge, placementCard } from "@/features/placement-operations/components/placement-ui";

function dateLabel(value?: string) {
  if (!value) return "Date unavailable";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Date unavailable" : date.toLocaleString();
}

export default function PlacementCompanyDetailsPage() {
  const { id } = useParams() as { id: string };
  const query = usePlacementCompany(id);
  if (query.isLoading) return <div className="mx-auto max-w-[1280px] animate-pulse space-y-4"><div className="h-24 rounded-2xl bg-white" /><div className="h-64 rounded-2xl bg-white" /></div>;
  if (query.isError || !query.data) return <section role="alert" className={`${placementCard} mx-auto max-w-xl p-8 text-center`}><h1 className="font-bold text-[#10264A]">Company details could not be loaded</h1><p className="mt-2 text-sm text-slate-600">Try again or return to the company directory.</p><button type="button" onClick={() => void query.refetch()} className="mt-4 rounded-xl bg-[#F15A24] px-4 py-2 text-sm font-semibold text-white">Try again</button></section>;

  const company = query.data;
  return <div className="mx-auto max-w-[1280px] space-y-5 pb-8">
    <Link href="/placement/companies" className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#10264A]/70 hover:text-[#F15A24]"><ArrowLeft className="h-4 w-4" />Companies & Recruiters</Link>
    <PlacementPageHeader section="Recruitment" context="Company CRM" title={company.name} description={company.description || "Company profile and recruitment activity"} icon={Building2} action={<PlacementStatusBadge status={company.status} />} />
    <section className="grid gap-4 lg:grid-cols-[minmax(0,1.25fr)_minmax(280px,.75fr)]">
      <article className={`${placementCard} p-5 sm:p-6`}><h2 className="font-bold text-[#10264A]">Overview</h2><div className="mt-4 grid gap-4 sm:grid-cols-2">
        <Detail icon={Building2} label="Industry" value={company.industry} /><Detail icon={Users} label="Company size" value={company.size} /><Detail icon={MapPin} label="Location" value={company.location} /><div className="flex items-start gap-3"><Globe2 className="mt-0.5 h-4 w-4 text-[#E85C18]"/><div><p className="text-xs text-slate-500">Website</p>{company.website ? <a href={company.website} target="_blank" rel="noreferrer" className="text-sm font-medium text-[#193354] hover:text-[#E85C18]">{company.website}</a> : <p className="text-sm text-slate-500">Not provided</p>}</div></div>
      </div></article>
      <article className={`${placementCard} p-5 sm:p-6`}><h2 className="font-bold text-[#10264A]">Recruiter accounts</h2>{company.recruiters?.length ? <ul className="mt-3 divide-y divide-slate-100">{company.recruiters.map((recruiter) => <li key={recruiter.id} className="flex items-center justify-between gap-3 py-3"><div className="min-w-0"><p className="truncate text-sm font-semibold text-[#193354]">{recruiter.fullName}</p><p className="truncate text-xs text-slate-500">{recruiter.email}</p></div><span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-700">{recruiter.status || recruiter.accountStatus}</span></li>)}</ul> : <p className="mt-3 text-sm text-slate-500">No recruiter accounts linked.</p>}</article>
    </section>
    <section className="grid gap-4 lg:grid-cols-2">
      <article className={`${placementCard} p-5 sm:p-6`}><div className="flex items-center justify-between"><h2 className="font-bold text-[#10264A]">HR contacts</h2><span className="text-xs text-slate-500">{company.hrContacts?.length ?? (company.contactName ? 1 : 0)} contacts</span></div>{company.hrContacts?.length ? <ul className="mt-3 divide-y divide-slate-100">{company.hrContacts.map((contact, index) => <li key={`${contact.email}-${index}`} className="py-3"><p className="text-sm font-semibold text-[#193354]">{contact.name}{contact.title ? ` · ${contact.title}` : ""}</p><p className="text-sm text-slate-600">{contact.email}{contact.phone ? ` · ${contact.phone}` : ""}</p></li>)}</ul> : company.contactName ? <div className="mt-3"><p className="text-sm font-semibold text-[#193354]">{company.contactName}</p><p className="text-sm text-slate-600">{company.contactEmail} {company.contactPhone ? `· ${company.contactPhone}` : ""}</p></div> : <p className="mt-3 text-sm text-slate-500">No HR contacts listed.</p>}</article>
      <article className={`${placementCard} p-5 sm:p-6`}><h2 className="font-bold text-[#10264A]">Connected drives</h2>{company.drives?.length ? <ul className="mt-3 divide-y divide-slate-100">{company.drives.map((drive) => <li key={drive.id} className="flex items-center justify-between gap-3 py-3"><Link href={`/placement/drives/${drive.id}`} className="min-w-0"><p className="truncate text-sm font-semibold text-[#193354] hover:text-[#E85C18]">{drive.roleTitle}</p><p className="text-xs text-slate-500">{drive.location || "Location not listed"} · {drive.package || "Package not listed"}</p></Link><PlacementStatusBadge status={drive.status} /></li>)}</ul> : <p className="mt-3 text-sm text-slate-500">No drives are linked to this company.</p>}</article>
    </section>
    <article className={`${placementCard} p-5 sm:p-6`}><h2 className="font-bold text-[#10264A]">Activity history</h2>{company.activity?.length ? <ol className="mt-3 divide-y divide-slate-100">{company.activity.map((event) => <li key={event.id} className="flex flex-wrap items-center justify-between gap-2 py-3"><div><p className="text-sm font-semibold text-[#193354]">{String(event.action).replaceAll("_", " ").toLocaleLowerCase()}</p><p className="text-xs text-slate-500">{event.actor}</p></div><time className="text-xs text-slate-500">{dateLabel(event.createdAt)}</time></li>)}</ol> : <p className="mt-3 text-sm text-slate-500">No recorded activity yet.</p>}</article>
  </div>;
}

function Detail({ icon: Icon, label, value }: { icon: typeof Building2; label: string; value?: string }) {
  return <div className="flex items-start gap-3"><Icon className="mt-0.5 h-4 w-4 text-[#E85C18]"/><div><p className="text-xs text-slate-500">{label}</p><p className="text-sm font-medium text-[#193354]">{value || "Not provided"}</p></div></div>;
}
