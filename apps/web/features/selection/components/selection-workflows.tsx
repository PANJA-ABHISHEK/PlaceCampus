"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import { usePlacementDrives } from "@/features/drives/hooks/use-drives";
import { toast } from "sonner";
import { SelectionDecision, SelectionSubmission, useCreateSelectionSubmission, useReleaseSelectionSubmission, useReviewSelectionSubmission, useSelectionSubmissions } from "../hooks/use-selection-submissions";

const panel = "rounded-2xl border border-slate-200 bg-white p-5 shadow-sm";
const button = "rounded-xl bg-[#f15a24] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50";
const select = "rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm";

type Candidate = { applicationId: string; id?: string; status: string; studentName?: string; registrationNumber?: string; department?: string; cgpa?: number };

export function RecruiterSelectionWorkspace() {
  const drives = useQuery({ queryKey: ["recruiter", "drives"], queryFn: () => apiClient.get<any[]>("/recruiter/drives") });
  const [driveId, setDriveId] = useState("");
  const [roundName, setRoundName] = useState("");
  const [decisions, setDecisions] = useState<Record<string, SelectionDecision["decision"]>>({});
  const candidates = useQuery({ queryKey: ["recruiter", "drive-candidates", driveId], queryFn: () => apiClient.get<{ candidates: Candidate[] }>(`/recruiter/drives/${driveId}/candidates?limit=100`), enabled: Boolean(driveId) });
  const submissions = useSelectionSubmissions("recruiter");
  const create = useCreateSelectionSubmission();
  const available = candidates.data?.candidates?.filter((item) => ["FORWARDED_TO_RECRUITER", "RECRUITER_UNDER_REVIEW", "SELECTED_FOR_NEXT_ROUND"].includes(item.status)) ?? [];
  const submit = async () => {
    const selected = available.filter((item) => decisions[item.applicationId ?? item.id ?? ""]);
    if (!driveId || !roundName.trim() || !selected.length) return toast.error("Choose a drive, enter a round, and select at least one candidate.");
    try {
      await create.mutateAsync({ driveId, roundName, decisions: selected.map((item) => ({ applicationId: item.applicationId ?? item.id!, decision: decisions[item.applicationId ?? item.id!] })) });
      setDecisions({}); setRoundName(""); toast.success("Candidate decisions sent to the Placement Head.");
    } catch (error: any) { toast.error(error?.message ?? "Could not submit candidate decisions."); }
  };
  return <div className="mx-auto max-w-6xl space-y-5">
    <header><p className="text-xs font-bold uppercase tracking-widest text-orange-600">Recruiter / Hiring</p><h1 className="mt-1 text-3xl font-bold text-[#142b4a]">Recruitment round decisions</h1><p className="mt-2 text-sm text-slate-600">Record outcomes for candidates your Placement Officer shared, then send them for institutional review.</p></header>
    <section className={panel}>
      <div className="grid gap-3 md:grid-cols-3"><label className="space-y-1 text-sm font-medium">Assigned drive<select className={`${select} block w-full`} value={driveId} onChange={(e) => setDriveId(e.target.value)}><option value="">Choose drive</option>{(drives.data ?? []).map((item: any) => { const d = item.drive ?? item; return <option key={d.id ?? d._id} value={d.id ?? d._id}>{d.companyName} · {d.roleTitle}</option>; })}</select></label><label className="space-y-1 text-sm font-medium">Recruitment round<input className={`${select} block w-full`} value={roundName} onChange={(e) => setRoundName(e.target.value)} placeholder="Technical interview" /></label></div>
      <div className="mt-5 overflow-x-auto"><table className="w-full min-w-[700px] text-left text-sm"><thead><tr className="border-b text-xs uppercase text-slate-500"><th className="p-3">Candidate</th><th className="p-3">Department</th><th className="p-3">CGPA</th><th className="p-3">Decision</th></tr></thead><tbody>{available.map((candidate) => { const id = candidate.applicationId ?? candidate.id!; return <tr key={id} className="border-b last:border-0"><td className="p-3 font-medium text-slate-800">{candidate.studentName ?? candidate.registrationNumber ?? `Candidate ${id.slice(-6)}`}</td><td className="p-3">{candidate.department ?? "—"}</td><td className="p-3">{candidate.cgpa ?? "—"}</td><td className="p-3"><select className={select} value={decisions[id] ?? ""} onChange={(e) => setDecisions((prev) => ({ ...prev, [id]: e.target.value as SelectionDecision["decision"] }))}><option value="">No decision</option><option value="ADVANCE">Advance</option><option value="WAITLIST">Waitlist</option><option value="NOT_SELECTED">Not selected</option><option value="FINAL_SELECTED">Final selected</option></select></td></tr>; })}{!available.length && <tr><td colSpan={4} className="p-8 text-center text-slate-500">{candidates.isLoading ? "Loading shared candidates…" : "No candidates are available for a new decision."}</td></tr>}</tbody></table></div>
      <button className={`${button} mt-4`} disabled={create.isPending || !available.length} onClick={() => void submit()}>{create.isPending ? "Submitting…" : "Submit decisions for review"}</button>
    </section>
    <section className={panel}><h2 className="font-semibold text-[#142b4a]">Previous submissions</h2><ul className="mt-3 divide-y">{(submissions.data ?? []).map((item) => <li key={item.id} className="flex flex-wrap justify-between gap-2 py-3 text-sm"><span>{item.roundName} · {item.decisions.length} candidates</span><span className="font-semibold text-slate-600">{item.status.replaceAll("_", " ")}</span></li>)}</ul>{submissions.isLoading && <p className="text-sm text-slate-500">Loading submissions…</p>}</section>
  </div>;
}

export function PlacementHeadSelectionInbox() {
  const query = useSelectionSubmissions("placement-head");
  const drives = usePlacementDrives();
  const review = useReviewSelectionSubmission();
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const driveNames = useMemo(() => new Map((drives.data ?? []).map((d) => [d.id, `${d.companyName} · ${d.roleTitle}`])), [drives.data]);
  const act = async (item: SelectionSubmission, action: "APPROVE" | "RETURN") => {
    if (action === "RETURN" && !reasons[item.id]?.trim()) return toast.error("Enter a reason before returning this submission.");
    try { await review.mutateAsync({ id: item.id, action, reason: reasons[item.id] }); toast.success(action === "APPROVE" ? "Decisions approved for Placement Officer release." : "Submission returned to recruiter."); }
    catch (error: any) { toast.error(error?.message ?? "Review failed."); }
  };
  return <div className="mx-auto max-w-6xl space-y-5"><header><p className="text-xs font-bold uppercase tracking-widest text-orange-600">Placement Head / Selection control</p><h1 className="mt-1 text-3xl font-bold text-[#142b4a]">Recruiter decision reviews</h1><p className="mt-2 text-sm text-slate-600">Review each submitted recruitment round before its results can be released to students.</p></header>{query.isLoading && <p>Loading submissions…</p>}{query.isError && <p className="text-rose-700">Could not load recruiter submissions.</p>}{(query.data ?? []).map((item) => <article className={panel} key={item.id}><div className="flex flex-wrap justify-between gap-3"><div><h2 className="font-semibold text-[#142b4a]">{driveNames.get(item.driveId) ?? `Drive ${item.driveId.slice(-6)}`}</h2><p className="text-sm text-slate-500">{item.roundName} · {new Date(item.createdAt).toLocaleString()}</p></div><span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-bold text-amber-800">{item.status.replaceAll("_", " ")}</span></div><ul className="mt-3 space-y-1 text-sm text-slate-700">{item.decisions.map((decision) => <li key={decision.applicationId}>{decision.studentName ?? `Application ${decision.applicationId.slice(-8)}`} · {decision.decision.replaceAll("_", " ")}{decision.department ? ` · ${decision.department}` : ""}{decision.cgpa != null ? ` · CGPA ${decision.cgpa}` : ""}{decision.readinessScore != null ? ` · Readiness ${decision.readinessScore}` : ""}{decision.assessmentScore != null ? ` · Assessments ${decision.assessmentScore}` : ""}{decision.score != null ? ` · ${decision.score}/100` : ""}{decision.note ? ` · ${decision.note}` : ""}</li>)}</ul>{item.status === "PENDING_HEAD_REVIEW" && <div className="mt-4 flex flex-wrap gap-2"><input className={`${select} min-w-64 flex-1`} value={reasons[item.id] ?? ""} onChange={(e) => setReasons((prev) => ({ ...prev, [item.id]: e.target.value }))} placeholder="Reason if returning to recruiter" /><button className={button} disabled={review.isPending} onClick={() => void act(item, "APPROVE")}>Approve</button><button className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700" disabled={review.isPending} onClick={() => void act(item, "RETURN")}>Return for changes</button></div>}{item.reviewReason && <p className="mt-3 text-sm text-slate-600">Review note: {item.reviewReason}</p>}</article>)}</div>;
}

export function PlacementOfficerSelectionReleases() {
  const query = useSelectionSubmissions("placement");
  const drives = usePlacementDrives();
  const release = useReleaseSelectionSubmission();
  const names = new Map((drives.data ?? []).map((d) => [d.id, `${d.companyName} · ${d.roleTitle}`]));
  const act = async (item: SelectionSubmission) => { try { await release.mutateAsync(item.id); toast.success("Approved results released and students notified."); } catch (error: any) { toast.error(error?.message ?? "Could not release results."); } };
  return <div className="mx-auto max-w-6xl space-y-5"><header><p className="text-xs font-bold uppercase tracking-widest text-orange-600">Placement Officer / Student communication</p><h1 className="mt-1 text-3xl font-bold text-[#142b4a]">Approved results to release</h1><p className="mt-2 text-sm text-slate-600">Only Placement Head approved decisions appear here. Releasing them records each student&apos;s result and sends an in app notification.</p></header>{query.isLoading && <p>Loading approved results…</p>}{query.isError && <p className="text-rose-700">Could not load approved decisions.</p>}{(query.data ?? []).map((item) => <article className={panel} key={item.id}><div className="flex flex-wrap items-start justify-between gap-4"><div><h2 className="font-semibold text-[#142b4a]">{names.get(item.driveId) ?? `Drive ${item.driveId.slice(-6)}`}</h2><p className="text-sm text-slate-500">{item.roundName} · {item.decisions.length} candidate results</p></div><button className={button} disabled={release.isPending} onClick={() => void act(item)}>Release results</button></div><ul className="mt-3 space-y-1 text-sm text-slate-700">{item.decisions.map((decision) => <li key={decision.applicationId}>{decision.studentName ?? `Application ${decision.applicationId.slice(-8)}`} · {decision.decision.replaceAll("_", " ")}{decision.department ? ` · ${decision.department}` : ""}{decision.cgpa != null ? ` · CGPA ${decision.cgpa}` : ""}{decision.readinessScore != null ? ` · Readiness ${decision.readinessScore}` : ""}{decision.assessmentScore != null ? ` · Assessments ${decision.assessmentScore}` : ""}</li>)}</ul></article>)}{!query.isLoading && !query.data?.length && <section className={panel}><p className="text-sm text-slate-500">No approved result submissions are waiting for release.</p></section>}</div>;
}
