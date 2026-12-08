"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { ArrowLeft, Check, Eye, EyeOff, Pencil, RefreshCw } from "lucide-react";
import { FacultyPageHeader } from "@/features/faculty/components/faculty-page-header";
import { useFacultyAssessment, useFacultyAssessmentSubmissions, useEvaluateFacultyAttempt, usePublishFacultyResults, type FacultyAssessmentAttempt, type FacultyAssessmentQuestionResult, type FacultyAssessmentTarget } from "@/features/assessments/hooks/use-faculty-assessments";

export default function FacultyAssessmentDetailPage() {
  const { id } = useParams<{ id: string }>();
  const assessment = useFacultyAssessment(id);
  const submissions = useFacultyAssessmentSubmissions(id);
  const evaluate = useEvaluateFacultyAttempt();
  const publish = usePublishFacultyResults();
  const [marks, setMarks] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<Record<string, string>>({});
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [message, setMessage] = useState("");
  if (assessment.isLoading || submissions.isLoading) return <div className="p-8 text-slate-500">Loading submissions…</div>;
  if (assessment.isError || submissions.isError || !assessment.data || !submissions.data) return <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-6 text-red-800">Could not load assessment results. <button className="ml-2 underline" onClick={() => { void assessment.refetch(); void submissions.refetch(); }}>Try again</button></div>;

  const item = assessment.data;
  const data = submissions.data;
  const summary = data.summary;
  const visibleItems = data.items.filter(({ student, attempt }) => {
    const query = search.trim().toLocaleLowerCase();
    const matchesSearch = !query || `${student.name} ${student.registrationNumber} ${student.email}`.toLocaleLowerCase().includes(query);
    const status = !attempt ? "NOT_ATTEMPTED" : attempt.evaluationStatus === "PENDING_REVIEW" ? "PENDING_EVALUATION" : attempt.evaluationStatus === "PARTIALLY_EVALUATED" ? "PARTIALLY_EVALUATED" : attempt.status === "IN_PROGRESS" ? "IN_PROGRESS" : "EVALUATED";
    return matchesSearch && (!statusFilter || status === statusFilter);
  });
  const submitReview = async (attempt: FacultyAssessmentAttempt) => {
    try {
      const subjective = (attempt.questions ?? []).filter((question) => question.questionType === "SUBJECTIVE");
      const subjectiveMarks = subjective.flatMap((question) => {
        const raw = marks[`${attempt.id}:${question.questionId}`];
        return raw === undefined || raw === "" ? [] : [{ questionId: question.questionId, marks: Number(raw) }];
      });
      const questionFeedback = Object.fromEntries((attempt.questions ?? []).flatMap((question) => {
        const value = feedback[`${attempt.id}:${question.questionId}`];
        return value === undefined ? [] : [[question.questionId, value]];
      }));
      await evaluate.mutateAsync({ attemptId: attempt.id, subjectiveMarks, questionFeedback, feedback: feedback[`${attempt.id}:overall`] });
      setMessage("Submission evaluation saved.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Evaluation could not be saved."); }
  };

  return <div className="mx-auto max-w-6xl space-y-5">
    <FacultyPageHeader title={item.title} description={`${item.courseTitle || item.subject || item.category} · ${item.questions?.length ?? 0} questions · ${item.totalMarks ?? 0} marks`} />
    <div className="flex flex-wrap items-center justify-between gap-3"><Link href="/faculty/assessments?view=submissions" className="inline-flex items-center text-sm font-semibold text-slate-600"><ArrowLeft className="mr-2 h-4 w-4" />Student submissions</Link><div className="flex gap-2">{item.status === "DRAFT" && <Link href={`/faculty/assessments/new?id=${id}`} className="inline-flex items-center rounded-lg border px-3 py-2 text-sm font-semibold"><Pencil className="mr-2 h-4 w-4" />Edit draft</Link>}<button disabled={publish.isPending || !summary.submitted} onClick={async () => { if (!window.confirm("Publish reviewed results to students? Scores and feedback will become visible.")) return; try { await publish.mutateAsync(id); setMessage("Results published and students notified."); } catch (error) { setMessage(error instanceof Error ? error.message : "Could not publish results."); } }} className="inline-flex items-center rounded-lg bg-[#FF6500] px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">{item.resultsPublished ? <Eye className="mr-2 h-4 w-4" /> : <EyeOff className="mr-2 h-4 w-4" />}{item.resultsPublished ? "Results published" : "Publish results"}</button></div></div>
    {message && <div role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{message}</div>}
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{[["Assigned", summary.assigned], ["Submitted", summary.submitted], ["Pending review", summary.pendingReview], ["Average score", summary.averageScore]].map(([label, value]) => <div key={label} className="rounded-xl border bg-white p-4"><div className="text-sm text-slate-500">{label}</div><div className="mt-1 text-2xl font-bold text-[#10264A]">{value}</div></div>)}</div>
    {!item.resultsPublished && <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">Scores and written feedback remain hidden from students until you publish results.</div>}
    <div className="overflow-hidden rounded-2xl border bg-white"><div className="flex flex-col gap-3 border-b p-4 sm:flex-row sm:items-center sm:justify-between"><div><h2 className="font-bold text-[#10264A]">Assigned student submissions</h2><p className="mt-1 text-xs text-slate-500">Includes complete question responses, answer keys for faculty, per-question marks, and all attempts.</p></div><div className="flex gap-2"><input aria-label="Search students" placeholder="Search name or registration number" value={search} onChange={event => setSearch(event.target.value)} className="rounded-lg border px-3 py-2 text-sm" /><select aria-label="Filter submission status" value={statusFilter} onChange={event => setStatusFilter(event.target.value)} className="rounded-lg border px-3 py-2 text-sm"><option value="">All statuses</option><option value="NOT_ATTEMPTED">Not attempted</option><option value="IN_PROGRESS">In progress</option><option value="PENDING_EVALUATION">Pending evaluation</option><option value="PARTIALLY_EVALUATED">Partially evaluated</option><option value="EVALUATED">Evaluated</option></select><button aria-label="Refresh submissions" onClick={() => void submissions.refetch()} className="rounded-lg border p-2"><RefreshCw className="h-4 w-4" /></button></div></div>
      <div className="divide-y">{visibleItems.map(({ student, attempt }: { student: FacultyAssessmentTarget; attempt: FacultyAssessmentAttempt | null }) => <article key={student.id} className="space-y-3 p-4"><div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="font-semibold text-[#10264A]">{student.name}</h3><p className="text-sm text-slate-500">{student.registrationNumber || "No registration number"} · {student.email}</p><p className="text-xs text-slate-500">{student.department} · {student.program || student.batch || "Course not recorded"} · Semester {student.semester ?? "—"} · Graduation {student.graduationYear ?? "—"}</p></div><div className="text-right text-sm"><span className="font-semibold">{attempt ? (attempt.evaluationStatus === "PENDING_REVIEW" ? "Pending evaluation" : attempt.evaluationStatus === "PARTIALLY_EVALUATED" ? "Partially evaluated" : attempt.status === "IN_PROGRESS" ? "In progress" : "Evaluated") : "Not attempted"}</span>{attempt?.submittedAt && <p className="text-slate-500">{new Date(attempt.submittedAt).toLocaleString()}</p>}</div></div>
        {attempt && <div className="rounded-xl bg-slate-50 p-3"><div className="flex flex-wrap gap-4 text-sm"><span>Attempt {attempt.attemptNumber ?? 1}</span><span>Score: {attempt.score ?? "Pending"} / {item.totalMarks}</span><span>{attempt.percentage ?? "—"}%</span><span>Time: {attempt.durationSeconds != null ? `${Math.floor(attempt.durationSeconds / 60)}m ${attempt.durationSeconds % 60}s` : "—"}</span><span>{attempt.submittedAt ? `Submitted ${new Date(attempt.submittedAt).toLocaleString()}` : "Not submitted"}</span></div>
          {(attempt.questions ?? []).length > 0 && <div className="mt-3 space-y-3">{(attempt.questions ?? []).map((question: FacultyAssessmentQuestionResult, index: number) => <div key={question.questionId} className="rounded-lg border bg-white p-3"><div className="flex flex-wrap justify-between gap-2"><p className="font-semibold">{index + 1}. {question.questionText}</p><span className="text-xs font-semibold text-slate-500">{question.questionType === "SUBJECTIVE" ? question.responseKind : question.questionType} · {question.marksAwarded ?? "—"}/{question.marks} marks</span></div>{question.options?.length > 0 && <ul className="mt-2 grid gap-1 text-sm sm:grid-cols-2">{question.options.map((option) => <li key={option} className={option === question.correctAnswer || question.correctAnswers?.includes(option) ? "font-semibold text-emerald-700" : "text-slate-500"}>{option}{option === question.correctAnswer || question.correctAnswers?.includes(option) ? " · Correct answer" : ""}</li>)}</ul>}<p className="mt-2 text-sm"><strong>Student answer:</strong> <span className="whitespace-pre-wrap">{question.answer || "No answer"}</span></p>{question.questionType !== "SUBJECTIVE" && <p className="mt-1 text-xs text-slate-600">{question.correct ? "Correct" : "Incorrect"}{question.explanation ? ` · ${question.explanation}` : ""}</p>}{question.questionType === "SUBJECTIVE" && <><p className="mt-1 text-xs text-slate-600"><strong>Expected answer:</strong> {question.expectedAnswer || "—"}<br /><strong>Rubric:</strong> {question.rubric?.join(" · ") || "—"}</p><label className="mt-2 block text-xs font-semibold">Marks awarded (max {question.marks})<input type="number" min="0" max={question.marks} step="0.5" className="ml-2 w-24 rounded border p-1.5 text-sm" value={marks[`${attempt.id}:${question.questionId}`] ?? question.marksAwarded ?? ""} onChange={event => setMarks(state => ({ ...state, [`${attempt.id}:${question.questionId}`]: event.target.value }))} /></label></>}
              <label className="mt-2 block text-xs font-semibold">Question feedback<textarea rows={2} className="mt-1 w-full rounded-lg border p-2 text-sm font-normal" value={feedback[`${attempt.id}:${question.questionId}`] ?? question.feedback ?? ""} onChange={event => setFeedback(state => ({ ...state, [`${attempt.id}:${question.questionId}`]: event.target.value }))} /></label>
            </div>)}</div>}
          {(attempt.questions ?? []).some((question: FacultyAssessmentQuestionResult) => question.questionType === "SUBJECTIVE") && <div className="mt-3"><label className="block text-xs font-semibold">Overall feedback<textarea rows={2} className="mt-1 w-full rounded-lg border p-2 text-sm font-normal" value={feedback[`${attempt.id}:overall`] ?? attempt.facultyFeedback ?? ""} onChange={event => setFeedback(state => ({ ...state, [`${attempt.id}:overall`]: event.target.value }))} /></label><button disabled={evaluate.isPending || !["PENDING_REVIEW", "PARTIALLY_EVALUATED"].includes(attempt.evaluationStatus ?? "")} onClick={() => void submitReview(attempt)} className="mt-2 inline-flex items-center rounded-lg bg-[#10264A] px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"><Check className="mr-2 h-4 w-4" />Save evaluation</button></div>}
          {(attempt.attemptHistory ?? []).length > 1 && <details className="mt-3 rounded-lg border bg-white p-3"><summary className="cursor-pointer text-sm font-semibold">Submission history ({(attempt.attemptHistory ?? []).length} attempts)</summary><ol className="mt-2 space-y-2 text-xs text-slate-600">{(attempt.attemptHistory ?? []).map((history) => <li key={history.id} className="rounded-lg bg-slate-50 p-3"><p className="font-semibold">Attempt {history.attemptNumber ?? 1} · {history.status} · {history.submittedAt ? new Date(history.submittedAt).toLocaleString() : "Not submitted"} · Score {history.score ?? "pending"}</p><ul className="mt-2 space-y-1">{(history.questions ?? []).map((question) => <li key={question.questionId}>{question.questionText} · Student answer: {question.answer || "No answer"} · Correct answer: {question.correctAnswers?.join(", ") || question.correctAnswer || "Manual review"} · Marks: {question.marksAwarded ?? "pending"}/{question.marks}{question.feedback ? ` · ${question.feedback}` : ""}</li>)}</ul></li>)}</ol></details>}</div>}
      </article>)}{!visibleItems.length && <p className="p-10 text-center text-sm text-slate-500">No students match these filters.</p>}</div>
    </div>
  </div>;
}
