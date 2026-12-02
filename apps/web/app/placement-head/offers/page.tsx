"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Award, CalendarCheck2, Check, Search, UserRoundCheck, UsersRound } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { LoadingState } from "@/components/ui/loading-state";
import { usePlacementOffers } from "@/features/placement-operations/hooks";
import { apiClient } from "@/lib/api-client";
import { PageHero } from "@/features/placement-head/components/head-ui";

type OfferRow = { id: string; applicationId: string; driveId: string; studentId: string; companyName: string; position: string; ctc: number; currency: string; releasedAt: string; acceptanceDeadline?: string; joiningDate?: string; joinedAt?: string; status: string; notes?: string; declineReason?: string; student?: { fullName?: string; department?: string; registrationNumber?: string } | null; drive?: { roleTitle?: string } | null };

const statusTone: Record<string, string> = { RELEASED: "bg-amber-50 text-amber-800", ACCEPTED: "bg-blue-50 text-blue-800", REJECTED: "bg-rose-50 text-rose-700", JOINED: "bg-emerald-50 text-emerald-800", NOT_JOINED: "bg-slate-100 text-slate-700" };

export default function PlacementHeadOffersPage() {
  const offers = usePlacementOffers();
  const client = useQueryClient();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("ALL");
  const rows = useMemo<OfferRow[]>(() => offers.data?.items ?? [], [offers.data?.items]);
  const visible = useMemo(() => rows.filter((row) => (filter === "ALL" || row.status === filter) && `${row.companyName} ${row.position} ${row.student?.fullName ?? ""} ${row.student?.registrationNumber ?? ""}`.toLowerCase().includes(search.trim().toLowerCase())), [rows, filter, search]);
  const update = useMutation({ mutationFn: ({ id, status, notes }: { id: string; status: "JOINED" | "NOT_JOINED"; notes?: string }) => apiClient.patch(`/placement/offers/${id}`, { status, notes }), onSuccess: async () => { await Promise.all([client.invalidateQueries({ queryKey: ["placement", "offers"] }), client.invalidateQueries({ queryKey: ["placement", "overview"] }), client.invalidateQueries({ queryKey: ["analytics"] })]); toast.success("Joining outcome recorded."); } });
  const pageHeader = <PageHero eyebrow="Selection & offers" title="Offer acceptance" highlight="& joining" description="Review issued offers, student responses, and confirmed joining outcomes. Institutional placement rates count confirmed joiners." icon={Award}>
    <Link href="/placement-head/outcomes" className="inline-flex h-10 max-w-full items-center gap-2 rounded-xl border border-orange-200 bg-white/80 px-4 text-sm font-semibold text-orange-800 transition hover:bg-orange-50">Placement outcomes</Link>
  </PageHero>;
  if (offers.isLoading) return <div className="mx-auto w-full max-w-[1440px] space-y-5">{pageHeader}<LoadingState text="Loading offer outcomes…"/></div>;
  if (offers.isError) return <div className="mx-auto w-full max-w-[1440px] space-y-5">{pageHeader}<ErrorState title="Could not load offer outcomes" description="Offer and joining records could not be retrieved." onRetry={() => void offers.refetch()}/></div>;
  const count = (status: string) => rows.filter((row) => row.status === status).length;
  const summaryCards: { label: string; value: number; icon: LucideIcon }[] = [
    { label: "Offers issued", value: rows.length, icon: Award },
    { label: "Awaiting response", value: count("RELEASED"), icon: CalendarCheck2 },
    { label: "Accepted", value: count("ACCEPTED"), icon: Check },
    { label: "Joined", value: count("JOINED"), icon: UserRoundCheck },
  ];
  async function updateJoining(row: OfferRow, status: "JOINED" | "NOT_JOINED") {
    if (status === "JOINED" && !window.confirm(`Confirm that ${row.student?.fullName || "this student"} joined ${row.companyName}?`)) return;
    const notes = status === "NOT_JOINED" ? window.prompt("Record the reason for non-joining:") : undefined;
    if (status === "NOT_JOINED" && (!notes || notes.trim().length < 3)) return;
    try { await update.mutateAsync({ id: row.id, status, notes: notes?.trim() }); }
    catch (error) { toast.error(error instanceof Error ? error.message : "The joining outcome could not be saved."); }
  }
  return <div className="mx-auto w-full max-w-[1440px] space-y-5">
    {pageHeader}
    <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{summaryCards.map(({ label, value, icon: Icon }) => <article key={label} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"><div className="flex items-center justify-between"><span className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-50 text-orange-700"><Icon className="h-5 w-5"/></span><strong className="text-2xl tabular-nums text-[#10264A]">{value}</strong></div><p className="mt-3 text-sm font-semibold text-[#10264A]">{label}</p></article>)}</section>
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"><div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:justify-between"><div><h2 className="font-semibold text-[#10264A]">Offer register</h2><p className="mt-1 text-xs text-slate-500">Student acceptance is recorded by the student; joining is confirmed by placement staff.</p></div><label className="relative"><span className="sr-only">Search offer records</span><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"/><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search candidate, company, or role" className="h-10 w-full rounded-xl border border-slate-200 pl-9 pr-3 text-sm outline-none focus:border-orange-400 sm:w-72"/></label></div>
      <div className="flex flex-wrap gap-1 border-b border-slate-100 px-4 py-2">{["ALL", "RELEASED", "ACCEPTED", "REJECTED", "JOINED", "NOT_JOINED"].map((value) => <button key={value} type="button" aria-pressed={filter === value} onClick={() => setFilter(value)} className={`rounded-lg px-3 py-2 text-xs font-semibold ${filter === value ? "bg-orange-50 text-orange-800" : "text-slate-500 hover:bg-slate-50"}`}>{value === "ALL" ? "All offers" : value.replaceAll("_", " ")}</button>)}</div>
      {!visible.length ? <div className="p-6"><EmptyState icon={<UsersRound className="h-8 w-8"/>} title="No matching offer records" description="Issued offers and student decisions will appear here."/></div> : <div className="overflow-x-auto"><table className="w-full min-w-[1000px] text-left text-sm"><thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500"><tr>{["Student", "Company / role", "Package", "Issued", "Response deadline", "Joining date", "Status", "Action"].map((label) => <th key={label} className="px-4 py-3 font-semibold">{label}</th>)}</tr></thead><tbody className="divide-y divide-slate-100">{visible.map((row) => <tr key={row.id} className="hover:bg-orange-50/30"><td className="px-4 py-3"><p className="font-semibold text-[#10264A]">{row.student?.fullName || row.studentId}</p><p className="text-xs text-slate-500">{row.student?.department || "Department not recorded"}{row.student?.registrationNumber ? ` · ${row.student.registrationNumber}` : ""}</p></td><td className="px-4 py-3"><p className="font-medium text-slate-800">{row.companyName}</p><p className="text-xs text-slate-500">{row.position}</p></td><td className="px-4 py-3">{row.currency} {Number(row.ctc).toLocaleString("en-IN")} LPA</td><td className="px-4 py-3">{new Date(row.releasedAt).toLocaleDateString()}</td><td className="px-4 py-3">{row.acceptanceDeadline ? new Date(row.acceptanceDeadline).toLocaleDateString() : "—"}</td><td className="px-4 py-3">{row.joiningDate ? new Date(row.joiningDate).toLocaleDateString() : "—"}</td><td className="px-4 py-3"><span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${statusTone[row.status] || "bg-slate-100 text-slate-700"}`}>{row.status.replaceAll("_", " ")}</span></td><td className="px-4 py-3">{row.status === "ACCEPTED" ? <div className="flex gap-2"><Button size="sm" disabled={update.isPending} onClick={() => void updateJoining(row, "JOINED")} className="rounded-lg bg-emerald-700 text-white hover:bg-emerald-800">Confirm joined</Button><Button size="sm" variant="outline" disabled={update.isPending} onClick={() => void updateJoining(row, "NOT_JOINED")} className="rounded-lg">Did not join</Button></div> : row.status === "REJECTED" ? <span className="text-xs text-slate-500">Student declined</span> : row.status === "JOINED" ? <span className="text-xs text-emerald-800">Confirmed {row.joinedAt ? new Date(row.joinedAt).toLocaleDateString() : "joined"}</span> : row.status === "NOT_JOINED" ? <span className="text-xs text-slate-500" title={row.notes}>Non-joining recorded</span> : <span className="text-xs text-slate-500">Waiting for student</span>}</td></tr>)}</tbody></table></div>}
    </section>
  </div>;
}
