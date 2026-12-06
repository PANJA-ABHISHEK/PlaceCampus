"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Building2, Check, Clock3, Mail, MapPin, Phone, ShieldCheck, UserRound, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/error-state";
import { LoadingState } from "@/components/ui/loading-state";
import { useRecruiterAccount, useRecruiterReviewAction } from "@/features/recruiters/hooks/use-recruiter-management";

export default function RecruiterReviewPage() {
  const params = useParams<{ id: string }>();
  const query = useRecruiterAccount(params.id);
  const approve = useRecruiterReviewAction("approve");
  const reject = useRecruiterReviewAction("reject");
  const suspend = useRecruiterReviewAction("suspend");
  if (query.isLoading) return <LoadingState text="Loading recruiter profile…"/>;
  if (query.isError || !query.data) return <ErrorState title="Recruiter profile unavailable" description={query.error instanceof Error ? query.error.message : "This recruiter could not be found."} onRetry={() => void query.refetch()}/>;
  const r = query.data;
  const action = (kind: "approve" | "reject" | "suspend") => {
    if (kind === "approve") { if (window.confirm(`Approve ${r.fullName} for ${r.companyName}?`)) approve.mutate({ id: params.id }); return; }
    const reason = window.prompt(kind === "reject" ? "Enter the rejection reason" : "Enter the suspension reason");
    if (reason?.trim() && (kind === "reject" || window.confirm(`Suspend ${r.fullName}?`))) (kind === "reject" ? reject : suspend).mutate({ id: params.id, reason });
  };
  return <div className="mx-auto max-w-4xl space-y-5">
    <Link href="/placement-head/recruiters" className="inline-flex items-center gap-2 text-sm text-slate-600 hover:text-orange-800"><ArrowLeft className="h-4 w-4"/>Recruiter accounts</Link>
    <header className="rounded-2xl border border-slate-200 bg-white p-6"><div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between"><div><p className="text-xs font-bold uppercase tracking-wider text-orange-700">Recruiter review</p><h1 className="mt-2 text-2xl font-bold text-[#10264A]">{r.fullName}</h1><p className="mt-1 text-sm text-slate-500">{r.designation} · {r.status.replaceAll("_", " ")}</p></div><div className="flex gap-2">{r.status === "PENDING_APPROVAL" && <><Button onClick={() => action("approve")} className="rounded-xl bg-emerald-700"><Check className="mr-2 h-4 w-4"/>Approve</Button><Button variant="outline" onClick={() => action("reject")} className="rounded-xl text-rose-700"><X className="mr-2 h-4 w-4"/>Reject</Button></>}{r.status === "APPROVED" && <Button variant="outline" onClick={() => action("suspend")} className="rounded-xl text-rose-700"><ShieldCheck className="mr-2 h-4 w-4"/>Suspend</Button>}</div></div></header>
    <section className="grid gap-4 md:grid-cols-2">{[
      { title: "Recruiter details", icon: UserRound, rows: [["Work email", r.workEmail, Mail], ["Contact number", r.contactPhone, Phone], ["Registered", new Date(r.createdAt).toLocaleString(), Clock3]] },
      { title: "Company details", icon: Building2, rows: [["Company", r.companyName, Building2], ["Website", r.companyWebsite || "Not provided", Building2], ["Address", r.companyAddress, MapPin], ["Company record", r.company?.status ?? "Linked", ShieldCheck]] },
    ].map((section) => <article key={section.title} className="rounded-2xl border border-slate-200 bg-white p-5"><h2 className="flex items-center gap-2 font-semibold text-[#10264A]"><section.icon className="h-4 w-4 text-orange-700"/>{section.title}</h2><dl className="mt-4 space-y-3">{section.rows.map(([label, value, Icon]: any) => <div key={label} className="flex gap-3"><Icon className="mt-0.5 h-4 w-4 shrink-0 text-slate-400"/><div><dt className="text-xs text-slate-500">{label}</dt><dd className="text-sm text-slate-800">{value}</dd></div></div>)}</dl></article>)}</section>
    <section className="rounded-2xl border border-slate-200 bg-white p-5"><h2 className="font-semibold text-[#10264A]">Verification details</h2><p className="mt-2 whitespace-pre-wrap text-sm text-slate-700">{r.verificationDetails || "No additional verification notes were submitted."}</p>{r.rejectionReason && <p className="mt-3 rounded-xl bg-rose-50 p-3 text-sm text-rose-800">Rejection reason: {r.rejectionReason}</p>}</section>
    <section className="rounded-2xl border border-slate-200 bg-white p-5"><h2 className="font-semibold text-[#10264A]">Approval history</h2><ol className="mt-4 space-y-3">{r.approvalHistory.map((event, i) => <li key={`${event.action}-${i}`} className="border-l-2 border-orange-200 pl-4"><p className="text-sm font-semibold">{event.action.replaceAll("_", " ")}</p><p className="text-xs text-slate-500">{new Date(event.occurredAt).toLocaleString()}</p>{event.reason && <p className="mt-1 text-sm text-slate-600">{event.reason}</p>}</li>)}</ol></section>
  </div>;
}
