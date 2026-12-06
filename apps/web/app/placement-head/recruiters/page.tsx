"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Building2, Check, Clock3, Search, ShieldAlert, UserRound, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { LoadingState } from "@/components/ui/loading-state";
import { PageHero } from "@/features/placement-head/components/head-ui";
import { useRecruiterAccounts, useRecruiterReviewAction, type RecruiterStatus } from "@/features/recruiters/hooks/use-recruiter-management";

const tabs: Array<{ id: "ALL" | RecruiterStatus; label: string }> = [
  { id: "ALL", label: "All" }, { id: "PENDING_APPROVAL", label: "Pending" }, { id: "APPROVED", label: "Approved" }, { id: "REJECTED", label: "Rejected" }, { id: "SUSPENDED", label: "Suspended" },
];
const statusText: Record<RecruiterStatus, string> = { PENDING_APPROVAL: "Pending approval", APPROVED: "Approved", REJECTED: "Rejected", SUSPENDED: "Suspended" };

export default function RecruiterAccountsPage() {
  const [tab, setTab] = useState<(typeof tabs)[number]["id"]>("PENDING_APPROVAL");
  const [search, setSearch] = useState("");
  const query = useRecruiterAccounts(tab === "ALL" ? undefined : tab);
  const all = useRecruiterAccounts();
  const approve = useRecruiterReviewAction("approve");
  const reject = useRecruiterReviewAction("reject");
  const suspend = useRecruiterReviewAction("suspend");
  const rows = useMemo(() => (query.data ?? []).filter((r) => `${r.fullName} ${r.workEmail} ${r.companyName}`.toLowerCase().includes(search.toLowerCase())), [query.data, search]);
  const counts = useMemo(() => Object.fromEntries(tabs.slice(1).map(({ id }) => [id, (all.data ?? []).filter((r) => r.status === id).length])) as Record<RecruiterStatus, number>, [all.data]);
  const hero = <PageHero eyebrow="Recruiter management" title="Recruiter" highlight="Accounts" description="Review company and recruiter verification details, and manage account access." icon={Building2} />;
  if (query.isLoading) return <div className="mx-auto max-w-[1440px] space-y-5">{hero}<LoadingState text="Loading recruiter accounts…" /></div>;
  if (query.isError) return <div className="mx-auto max-w-[1440px] space-y-5">{hero}<ErrorState title="Could not load recruiter accounts" description={query.error instanceof Error ? query.error.message : "The recruiter review queue is unavailable."} onRetry={() => void query.refetch()} /></div>;
  return <div className="mx-auto max-w-[1440px] space-y-5">{hero}
    <section className="grid gap-3 sm:grid-cols-4">{(["PENDING_APPROVAL", "APPROVED", "REJECTED", "SUSPENDED"] as const).map((s, i) => { const Icon = [Clock3, Check, X, ShieldAlert][i]; return <button key={s} type="button" onClick={() => setTab(s)} className={`rounded-2xl border bg-white p-4 text-left ${tab === s ? "border-orange-300 ring-2 ring-orange-100" : "border-slate-200"}`}><div className="flex items-center justify-between"><Icon className="h-5 w-5 text-orange-700"/><strong className="text-2xl text-[#10264A]">{counts[s] ?? 0}</strong></div><p className="mt-3 text-sm font-semibold">{statusText[s]}</p></button>; })}</section>
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white"><div className="flex flex-col gap-3 border-b p-4 sm:flex-row sm:items-center sm:justify-between"> <div className="flex flex-wrap gap-1">{tabs.map((item) => <button key={item.id} onClick={() => setTab(item.id)} className={`rounded-lg px-3 py-2 text-xs font-semibold ${tab === item.id ? "bg-orange-50 text-orange-800" : "text-slate-500 hover:bg-slate-50"}`}>{item.label}</button>)}</div><label className="relative"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"/><input aria-label="Search recruiter accounts" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search recruiter or company" className="h-10 w-full rounded-xl border pl-9 pr-3 text-sm sm:w-72"/></label></div>
      {!rows.length ? <div className="p-6"><EmptyState icon={<UserRound className="h-8 w-8"/>} title="No recruiter accounts found" description="New recruiter registrations will appear here for review."/></div> : <div className="divide-y">{rows.map((r) => <article key={r.id} className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5"><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><h2 className="font-semibold text-[#10264A]">{r.fullName}</h2><span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold">{statusText[r.status]}</span></div><p className="mt-1 text-sm text-slate-600">{r.designation} · {r.companyName}</p><p className="text-xs text-slate-500">{r.workEmail} · Registered {new Date(r.createdAt).toLocaleDateString()}</p></div><div className="flex flex-wrap gap-2"><Button asChild variant="outline" className="rounded-xl"><Link href={`/placement-head/recruiters/${r.recruiterId.id}`}>Review details</Link></Button>{r.status === "PENDING_APPROVAL" && <><Button disabled={approve.isPending} onClick={() => { if (window.confirm(`Approve ${r.fullName} for ${r.companyName}?`)) approve.mutate({ id: r.recruiterId.id }); }} className="rounded-xl bg-emerald-700">Approve</Button><Button disabled={reject.isPending} variant="outline" onClick={() => { const reason = window.prompt("Enter a rejection reason"); if (reason?.trim()) reject.mutate({ id: r.recruiterId.id, reason }); }} className="rounded-xl text-rose-700">Reject</Button></>}{r.status === "APPROVED" && <Button disabled={suspend.isPending} variant="outline" onClick={() => { const reason = window.prompt("Enter a suspension reason"); if (reason?.trim() && window.confirm(`Suspend ${r.fullName}?`)) suspend.mutate({ id: r.recruiterId.id, reason }); }} className="rounded-xl text-rose-700">Suspend</Button>}</div></article>)}</div>}
    </section>
  </div>;
}
