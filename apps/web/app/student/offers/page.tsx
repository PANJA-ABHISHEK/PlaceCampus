"use client";

import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowUpRight,
  BadgeCheck,
  BriefcaseBusiness,
  CalendarDays,
  CalendarClock,
  Check,
  CircleDollarSign,
  Clock3,
  Download,
  LoaderCircle,
  MapPin,
} from "lucide-react";
import { toast } from "sonner";
import type { PlacementOffer } from "@placecampus/shared-types";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { apiClient } from "@/lib/api-client";

type StudentOffer = PlacementOffer & {
  drive?: { roleTitle?: string; location?: string; driveDate?: string } | null;
};

function formatDate(value?: string) {
  if (!value) return "Not specified";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Not specified"
    : date.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

function downloadOfferLetter(offer: StudentOffer) {
  const ascii = (value: string) => value.normalize("NFKD").replace(/[^\x20-\x7e]/g, "").replace(/[\\()]/g, "\\$&");
  const wrap = (value: string, max = 78) => {
    const words = value.split(/\s+/);
    const lines: string[] = [];
    let line = "";
    for (const word of words) {
      if (line && `${line} ${word}`.length > max) {
        lines.push(line);
        line = word;
      } else line = line ? `${line} ${word}` : word;
    }
    if (line) lines.push(line);
    return lines;
  };
  const details = [
    `Company: ${offer.companyName}`,
    `Position: ${offer.position}`,
    `Compensation: ${offer.currency} ${Number(offer.ctc).toLocaleString("en-IN")} LPA`,
    `Offer issued: ${formatDate(offer.releasedAt)}`,
    `Acceptance deadline: ${formatDate(offer.acceptanceDeadline)}`,
    `Joining date: ${formatDate(offer.joiningDate)}`,
    `Current status: ${offer.status.replaceAll("_", " ")}`,
  ].flatMap((line) => wrap(line));
  const disclaimer = wrap("This PlaceCampus-generated copy summarizes offer details currently recorded in your account. It is not a substitute for an original signed company offer letter. Contact your placement office for the official document.");
  const commands = [
    "q 1 0.96 0.92 rg 0 686 612 106 re f Q",
    `BT /F2 10 Tf 64 756 Td (${ascii("PLACECAMPUS - STUDENT COPY")}) Tj ET`,
    `BT /F2 22 Tf 64 716 Td (${ascii("OFFER LETTER")}) Tj ET`,
    `BT /F1 11 Tf 64 650 Td (${ascii(details[0] ?? "")}) Tj ET`,
    ...details.slice(1).map((line, index) => `BT /F1 11 Tf 64 ${630 - index * 22} Td (${ascii(line)}) Tj ET`),
  ];
  const disclaimerStart = 630 - Math.max(0, details.length - 1) * 22 - 34;
  commands.push("0.82 0.86 0.9 RG 64 160 m 548 160 l S");
  disclaimer.forEach((line, index) => {
    commands.push(`BT /F1 9 Tf 64 ${Math.max(70, disclaimerStart - index * 14)} Td (${ascii(line)}) Tj ET`);
  });
  const stream = commands.join("\n");
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>",
    `<< /Length ${new TextEncoder().encode(stream).length} >>\nstream\n${stream}\nendstream`,
  ];
  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  objects.forEach((object, index) => {
    offsets.push(new TextEncoder().encode(pdf).length);
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });
  const xrefOffset = new TextEncoder().encode(pdf).length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.slice(1).map((offset) => `${String(offset).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
  const blobUrl = URL.createObjectURL(new Blob([pdf], { type: "application/pdf" }));
  const anchor = document.createElement("a");
  const filename = `${offer.companyName}-${offer.position}`.normalize("NFKD").replace(/[^a-zA-Z0-9-]+/g, "-").replace(/^-|-$/g, "").toLowerCase();
  anchor.href = blobUrl;
  anchor.download = `${filename || "placement"}-offer-letter.pdf`;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
}

function OfferStatus({ status }: { status: StudentOffer["status"] }) {
  const styles: Record<StudentOffer["status"], string> = {
    RELEASED: "bg-amber-50 text-amber-800 ring-amber-200",
    ACCEPTED: "bg-emerald-50 text-emerald-800 ring-emerald-200",
    REJECTED: "bg-rose-50 text-rose-700 ring-rose-200",
    JOINED: "bg-[#eaf4ee] text-[#236343] ring-[#d5e9dc]",
    NOT_JOINED: "bg-slate-100 text-slate-700 ring-slate-200",
  };
  const labels: Record<StudentOffer["status"], string> = {
    RELEASED: "Pending response",
    ACCEPTED: "Accepted",
    REJECTED: "Declined",
    JOINED: "Joined",
    NOT_JOINED: "Not joined",
  };
  return <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold ring-1 ring-inset ${styles[status]}`}><span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" />{labels[status]}</span>;
}

function Summary({ icon: Icon, label, value, tone = "orange" }: { icon: typeof BriefcaseBusiness; label: string; value: number; tone?: "orange" | "green" | "navy" }) {
  const tones = {
    orange: "bg-[#fff2e8] text-[#d84e00]",
    green: "bg-emerald-50 text-emerald-700",
    navy: "bg-[#eef3f9] text-[#142B4A]",
  };
  return <div className="flex items-center gap-3 rounded-2xl border border-white/80 bg-white/60 px-3 py-3 sm:min-w-[145px] sm:px-4">
    <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${tones[tone]}`}><Icon className="h-5 w-5" aria-hidden="true" /></span>
    <div><p className="text-xs font-medium text-slate-600">{label}</p><p className="mt-0.5 text-xl font-bold leading-none text-[#142B4A]">{value}</p></div>
  </div>;
}

function OfferDetail({ icon: Icon, label, value, alert = false }: { icon: typeof BriefcaseBusiness; label: string; value: string; alert?: boolean }) {
  return <div className="min-w-0">
    <p className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wide text-slate-500"><Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />{label}</p>
    <p className={`mt-1 truncate text-sm font-semibold ${alert ? "text-rose-700" : "text-[#142B4A]"}`} title={value}>{value}</p>
  </div>;
}

export default function StudentOffersPage() {
  const [now, setNow] = useState(0);
  const [declining, setDeclining] = useState<StudentOffer | null>(null);
  const [reason, setReason] = useState("");
  const client = useQueryClient();
  const query = useQuery({
    queryKey: ["student", "offers"],
    queryFn: () => apiClient.get<StudentOffer[]>("/student/offers"),
  });

  useEffect(() => {
    const timer = window.setTimeout(() => setNow(Date.now()), 0);
    return () => window.clearTimeout(timer);
  }, []);

  const response = useMutation({
    mutationFn: ({ offer, status, declineReason }: { offer: StudentOffer; status: "ACCEPTED" | "REJECTED"; declineReason?: string }) =>
      apiClient.post(`/student/offers/${offer.id}/response`, { status, declineReason }),
    onSuccess: async (_data, variables) => {
      await Promise.all([
        client.invalidateQueries({ queryKey: ["student", "offers"] }),
        client.invalidateQueries({ queryKey: ["my-applications"] }),
        client.invalidateQueries({ queryKey: ["student", "applications"] }),
        client.invalidateQueries({ queryKey: ["notifications"] }),
      ]);
      setDeclining(null);
      setReason("");
      toast.success(variables.status === "ACCEPTED" ? "You accepted this offer." : "You declined this offer.");
    },
  });

  if (query.isLoading) {
    return <main className="mx-auto max-w-[1440px] space-y-5 pb-8" aria-label="Loading offers">
      <div className="h-44 animate-pulse rounded-[24px] border border-orange-100 bg-gradient-to-r from-orange-50 to-white" />
      <div className="space-y-4">{[0, 1].map((item) => <div key={item} className="h-48 animate-pulse rounded-2xl border border-slate-200 bg-white" />)}</div>
      <span className="sr-only">Loading your offers…</span>
    </main>;
  }
  if (query.isError) {
    return <main className="mx-auto max-w-[1440px] rounded-2xl border border-slate-200 bg-white"><ErrorState title="Could not load offers" description="Your private offer records could not be retrieved." onRetry={() => void query.refetch()} /></main>;
  }

  const offers = query.data ?? [];
  const pendingCount = offers.filter((offer) => offer.status === "RELEASED").length;
  const acceptedCount = offers.filter((offer) => offer.status === "ACCEPTED").length;

  return (
    <main className="mx-auto max-w-[1440px] space-y-5 pb-8 text-[#142B4A]">
      <section className="relative isolate overflow-hidden rounded-[24px] border border-[#ffdec6] bg-gradient-to-r from-[#fffaf6] via-[#fff2e8] to-[#ffe1c9] px-5 py-6 shadow-[0_5px_18px_rgba(20,43,74,0.05)] sm:px-8 sm:py-7 lg:flex lg:min-h-[160px] lg:items-center lg:justify-between lg:gap-8">
        <div className="pointer-events-none absolute -right-16 -top-24 -z-10 h-64 w-64 rounded-full border-[34px] border-white/25" />
        <div className="max-w-2xl">
          <p className="text-[11px] font-bold uppercase tracking-[0.19em] text-[#d84e00]">Student workspace <span aria-hidden="true">·</span> Outcomes</p>
          <h1 className="mt-2 text-3xl font-extrabold tracking-tight sm:text-[38px] sm:leading-tight">Offers <span className="text-[#FF6900]">&amp; Joining</span></h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-[#52657d] sm:text-base">Review offers issued to you, respond before their deadlines, and follow confirmed joining updates.</p>
        </div>
        <div className="mt-5 grid grid-cols-1 gap-2 sm:grid-cols-3 lg:mt-0 lg:shrink-0">
          <Summary icon={BriefcaseBusiness} label="Total offers" value={offers.length} tone="navy" />
          <Summary icon={Clock3} label="Awaiting response" value={pendingCount} />
          <Summary icon={BadgeCheck} label="Accepted" value={acceptedCount} tone="green" />
        </div>
      </section>

      {!offers.length ? (
        <section className="rounded-2xl border border-slate-200 bg-white px-5 shadow-sm">
          <EmptyState icon={<BadgeCheck className="h-8 w-8 text-[#FF6900]" />} title="No offers yet" description="Offers from placement drives you have applied to will appear here." />
        </section>
      ) : (
        <section aria-label="Your offers" className="space-y-4">
          {offers.map((offer) => {
            const deadlineTime = offer.acceptanceDeadline ? new Date(offer.acceptanceDeadline).getTime() : null;
            const expired = deadlineTime !== null && now > deadlineTime;
            const isActionable = offer.status === "RELEASED" && !expired;
            const location = offer.drive?.location?.trim() || "Not specified";
            const role = offer.position?.trim() || offer.drive?.roleTitle?.trim() || "Placement role";
            const packageValue = `${offer.currency} ${Number(offer.ctc).toLocaleString("en-IN")} LPA`;
            return (
              <article key={offer.id} className="overflow-hidden rounded-[20px] border border-slate-200 bg-white shadow-[0_3px_12px_rgba(20,43,74,0.05)] transition duration-200 hover:border-orange-200 hover:shadow-[0_8px_22px_rgba(20,43,74,0.08)]">
                <div className="grid gap-5 p-5 sm:p-6 lg:grid-cols-[minmax(220px,1.2fr)_minmax(0,2fr)_minmax(210px,.9fr)] lg:items-center lg:gap-6">
                  <div className="flex min-w-0 items-start gap-3">
                    <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-orange-100 bg-[#fff5ed] text-[#d84e00]"><BriefcaseBusiness className="h-5 w-5" aria-hidden="true" /></span>
                    <div className="min-w-0">
                      <div className="mb-2"><OfferStatus status={offer.status} /></div>
                      <h2 className="truncate text-lg font-bold tracking-tight text-[#142B4A]" title={offer.companyName}>{offer.companyName}</h2>
                      <p className="mt-1 truncate text-sm text-slate-600" title={role}>{role}</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-x-4 gap-y-4 sm:grid-cols-4 lg:border-x lg:border-slate-100 lg:px-5">
                    <OfferDetail icon={MapPin} label="Location" value={location} />
                    <OfferDetail icon={CircleDollarSign} label="Package / CTC" value={packageValue} />
                    <OfferDetail icon={CalendarDays} label="Offer issued" value={formatDate(offer.releasedAt)} />
                    <OfferDetail icon={CalendarDays} label="Joining date" value={formatDate(offer.joiningDate)} />
                  </div>

                  <div className="flex min-w-0 flex-col gap-3 rounded-2xl bg-[#f8fafc] p-4 lg:bg-transparent lg:p-0">
                    <div>
                      <p className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wide text-slate-500"><CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />Acceptance deadline</p>
                      <p className={`mt-1 text-sm font-bold ${expired && offer.status === "RELEASED" ? "text-rose-700" : "text-[#142B4A]"}`}>{formatDate(offer.acceptanceDeadline)}</p>
                      {offer.status === "RELEASED" && <p className={`mt-1 text-xs ${expired ? "text-rose-700" : "text-slate-500"}`}>{expired ? "Response deadline has passed" : "Please respond before the deadline"}</p>}
                    </div>
                    {isActionable && <Button type="button" disabled={response.isPending} onClick={() => { if (window.confirm(`Accept the ${offer.position} offer from ${offer.companyName}?`)) response.mutate({ offer, status: "ACCEPTED" }); }} className="min-h-10 w-full rounded-xl bg-[#FF6900] font-semibold text-white hover:bg-[#e95f00]">
                      {response.isPending ? <LoaderCircle className="mr-2 h-4 w-4 animate-spin" /> : <Check className="mr-2 h-4 w-4" />}Accept offer
                    </Button>}
                    {isActionable && <Button type="button" variant="outline" disabled={response.isPending} onClick={() => { setDeclining(offer); setReason(""); }} className="min-h-10 w-full rounded-xl border-rose-200 font-semibold text-rose-700 hover:bg-rose-50 hover:text-rose-800">
                      Reject offer <ArrowUpRight className="ml-2 h-4 w-4" aria-hidden="true" />
                    </Button>}
                    {!isActionable && offer.status !== "RELEASED" && <p className="text-xs leading-5 text-slate-500">{offer.status === "ACCEPTED" ? "You accepted this offer. Your placement office will update your joining outcome here." : offer.status === "REJECTED" ? "You declined this offer. Your response has been recorded." : offer.status === "JOINED" ? "Your joining has been confirmed." : "Your placement office recorded that you did not join."}</p>}
                    {!isActionable && offer.status === "RELEASED" && expired && <p className="text-xs leading-5 text-slate-500">Contact your placement office if you need help with this offer.</p>}
                    <div className="border-t border-slate-200 pt-2 lg:border-0 lg:pt-0">
                      <button type="button" onClick={() => downloadOfferLetter(offer)} className="inline-flex min-h-8 items-center gap-1.5 text-xs font-medium text-slate-500 underline-offset-2 hover:text-[#142B4A] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6900]">
                        <Download className="h-3.5 w-3.5" aria-hidden="true" />Download offer letter
                      </button>
                      <p className="text-[10px] leading-4 text-slate-400">Generated from your saved offer details.</p>
                    </div>
                  </div>
                </div>
                {offer.declineReason && <p className="border-t border-slate-100 bg-slate-50/70 px-5 py-3 text-sm text-slate-600 sm:px-6"><strong className="text-[#142B4A]">Decline reason:</strong> {offer.declineReason}</p>}
              </article>
            );
          })}
        </section>
      )}

      {response.isError && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{response.error instanceof Error ? response.error.message : "Your offer response could not be saved."}</p>}

      {declining && <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4" onMouseDown={(event) => { if (event.target === event.currentTarget && !response.isPending) setDeclining(null); }}>
        <section role="dialog" aria-modal="true" aria-labelledby="decline-offer-title" className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-xl">
          <h2 id="decline-offer-title" className="text-lg font-bold text-[#142B4A]">Decline this offer?</h2>
          <p className="mt-1 text-sm text-slate-600">Your response is shared with the placement office.</p>
          <label className="mt-4 block text-sm font-semibold text-slate-700">Reason for declining
            <textarea value={reason} onChange={(event) => setReason(event.target.value)} maxLength={1000} className="mt-1 min-h-24 w-full rounded-xl border border-slate-200 p-3 text-sm font-normal outline-none focus:border-orange-400 focus:ring-2 focus:ring-orange-100" placeholder="Share a brief reason…" />
          </label>
          <p className="mt-1 text-xs text-slate-500">Enter at least 3 characters.</p>
          <div className="mt-4 flex justify-end gap-2">
            <Button type="button" variant="outline" disabled={response.isPending} onClick={() => setDeclining(null)} className="rounded-xl">Cancel</Button>
            <Button type="button" disabled={response.isPending || reason.trim().length < 3} onClick={() => response.mutate({ offer: declining, status: "REJECTED", declineReason: reason.trim() })} className="rounded-xl bg-rose-600 text-white hover:bg-rose-700">
              {response.isPending && <LoaderCircle className="mr-2 h-4 w-4 animate-spin" />}{response.isPending ? "Saving…" : "Confirm decline"}
            </Button>
          </div>
        </section>
      </div>}
    </main>
  );
}
