"use client";

import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BadgeCheck, BriefcaseBusiness, CalendarClock, Check, CircleDollarSign, LoaderCircle, X } from "lucide-react";
import { toast } from "sonner";
import type { PlacementOffer } from "@placecampus/shared-types";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { LoadingState } from "@/components/ui/loading-state";
import { apiClient } from "@/lib/api-client";

type StudentOffer = PlacementOffer & { drive?: { roleTitle?: string; location?: string; driveDate?: string } | null };

export default function StudentOffersPage() {
  const [now, setNow] = useState(0);
  const [declining, setDeclining] = useState<StudentOffer | null>(null);
  const [reason, setReason] = useState("");
  const client = useQueryClient();
  const query = useQuery({ queryKey: ["student", "offers"], queryFn: () => apiClient.get<StudentOffer[]>("/student/offers") });
  useEffect(() => {
    const timer = window.setTimeout(() => setNow(Date.now()), 0);
    return () => window.clearTimeout(timer);
  }, []);
  const response = useMutation({
    mutationFn: ({ offer, status, declineReason }: { offer: StudentOffer; status: "ACCEPTED" | "REJECTED"; declineReason?: string }) => apiClient.post(`/student/offers/${offer.id}/response`, { status, declineReason }),
    onSuccess: async (_data, variables) => {
      await Promise.all([client.invalidateQueries({ queryKey: ["student", "offers"] }), client.invalidateQueries({ queryKey: ["student", "applications"] }), client.invalidateQueries({ queryKey: ["notifications"] })]);
      setDeclining(null); setReason(""); toast.success(variables.status === "ACCEPTED" ? "You accepted this offer." : "You declined this offer.");
    },
  });
  if (query.isLoading) return <LoadingState text="Loading your offers…"/>;
  if (query.isError) return <ErrorState title="Could not load offers" description="Your private offer records could not be retrieved." onRetry={() => void query.refetch()}/>;
  const offers = query.data ?? [];
  return <div className="mx-auto max-w-5xl space-y-5">
    <header className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7"><p className="text-xs font-bold uppercase tracking-[.16em] text-orange-700">Student workspace · outcomes</p><h1 className="mt-2 text-3xl font-extrabold tracking-tight text-[#10264A]">Offers & joining</h1><p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">Review offers issued to you, respond before their deadlines, and follow confirmed joining updates.</p></header>
    {!offers.length ? <section className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm"><EmptyState icon={<BadgeCheck className="h-8 w-8"/>} title="No offers yet" description="Offers from placement drives you have applied to will appear here."/></section> : <section className="space-y-4">{offers.map((offer) => {
      const expired = offer.acceptanceDeadline ? now > new Date(offer.acceptanceDeadline).getTime() : false;
      const statusText = offer.status === "REJECTED" ? "Declined" : offer.status === "JOINED" ? "Joined" : offer.status;
      const statusClass = offer.status === "JOINED" || offer.status === "ACCEPTED" ? "bg-emerald-50 text-emerald-800" : offer.status === "REJECTED" ? "bg-rose-50 text-rose-700" : "bg-amber-50 text-amber-800";
      return <article key={offer.id} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"><div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-start sm:justify-between sm:p-6"><div className="flex min-w-0 gap-3"><span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-orange-50 text-orange-700"><BriefcaseBusiness className="h-5 w-5"/></span><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><h2 className="font-bold text-[#10264A]">{offer.companyName} · {offer.position}</h2><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${statusClass}`}>{statusText}</span></div><p className="mt-1 text-sm text-slate-600">{offer.drive?.roleTitle || offer.position}{offer.drive?.location ? ` · ${offer.drive.location}` : ""}</p><p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500"><span className="inline-flex items-center gap-1"><CircleDollarSign className="h-3.5 w-3.5"/>{offer.currency} {Number(offer.ctc).toLocaleString("en-IN")} LPA</span><span className="inline-flex items-center gap-1"><CalendarClock className="h-3.5 w-3.5"/>Issued {new Date(offer.releasedAt).toLocaleDateString()}</span>{offer.joiningDate && <span>Joining date {new Date(offer.joiningDate).toLocaleDateString()}</span>}</p></div></div><div className="sm:text-right"><p className="text-xs text-slate-500">Acceptance deadline</p><p className={`mt-1 text-sm font-semibold ${expired && offer.status === "RELEASED" ? "text-rose-700" : "text-slate-700"}`}>{offer.acceptanceDeadline ? new Date(offer.acceptanceDeadline).toLocaleDateString() : "Not specified"}</p>{offer.status === "RELEASED" && <p className="mt-1 text-xs text-slate-500">{expired ? "Deadline passed" : "Your response is requested"}</p>}</div></div>
        {offer.status === "RELEASED" && !expired && <div className="flex flex-col gap-2 border-t border-slate-100 bg-slate-50/70 p-4 sm:flex-row sm:justify-end"><Button type="button" variant="outline" disabled={response.isPending} onClick={() => { setDeclining(offer); setReason(""); }} className="rounded-xl border-rose-200 text-rose-700 hover:bg-rose-50"><X className="mr-2 h-4 w-4"/>Decline offer</Button><Button type="button" disabled={response.isPending} onClick={() => { if (window.confirm(`Accept the ${offer.position} offer from ${offer.companyName}?`)) response.mutate({ offer, status: "ACCEPTED" }); }} className="rounded-xl bg-[#FF6500] text-white hover:bg-orange-700">{response.isPending ? <LoaderCircle className="mr-2 h-4 w-4 animate-spin"/> : <Check className="mr-2 h-4 w-4"/>}Accept offer</Button></div>}
        {offer.declineReason && <p className="border-t border-slate-100 px-5 py-3 text-sm text-slate-600"><strong>Decline reason:</strong> {offer.declineReason}</p>}
      </article>;
    })}</section>}
    {declining && <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/35 p-4"><section role="dialog" aria-modal="true" aria-labelledby="decline-offer-title" className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-xl"><h2 id="decline-offer-title" className="text-lg font-bold text-[#10264A]">Decline this offer?</h2><p className="mt-1 text-sm text-slate-600">Your response is shared with the placement office.</p><label className="mt-4 block text-xs font-semibold text-slate-700">Reason for declining<textarea value={reason} onChange={(e) => setReason(e.target.value)} maxLength={1000} className="mt-1 min-h-24 w-full rounded-xl border border-slate-200 p-3 text-sm outline-none focus:border-orange-400" placeholder="Let the placement office know why…"/></label><div className="mt-4 flex justify-end gap-2"><Button type="button" variant="outline" onClick={() => setDeclining(null)} className="rounded-xl">Cancel</Button><Button type="button" disabled={response.isPending || reason.trim().length < 3} onClick={() => response.mutate({ offer: declining, status: "REJECTED", declineReason: reason.trim() })} className="rounded-xl bg-rose-600 text-white hover:bg-rose-700">{response.isPending ? "Saving…" : "Confirm decline"}</Button></div></section></div>}
    {response.isError && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{response.error instanceof Error ? response.error.message : "Your offer response could not be saved."}</p>}
  </div>;
}
