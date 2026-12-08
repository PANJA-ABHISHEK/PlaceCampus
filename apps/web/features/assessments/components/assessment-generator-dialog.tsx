"use client";

import { useMemo, useState } from "react";
import { Sparkles, X, Upload, LoaderCircle, AlertCircle } from "lucide-react";
import { useGenerateAssessmentQuestions } from "@/features/assessments/hooks/use-faculty-assessments";

type GenerationQuestion = { questionText: string; type: "MCQ" | "MULTI_SELECT" | "TRUE_FALSE" | "SUBJECTIVE"; options: string[]; correctAnswer: string; correctAnswers: string[]; expectedAnswer?: string; rubric?: string[]; explanation?: string; marks: number; negativeMarks?: number; difficultyLabel: "EASY" | "MEDIUM" | "HARD"; responseKind?: "SHORT_ANSWER" | "DESCRIPTIVE"; category?: string; tags?: string[] };
type GenerationConfiguration = {
  title: string; courseTitle?: string; subject: string; topic: string; description?: string; department?: string; targetBatch?: string; targetYear?: number; semester?: string; studentGroup?: string;
  questionCount: number; marksPerQuestion: number; durationMinutes: number; negativeMarking: boolean; negativeMarksPerQuestion: number; learningObjectives?: string;
  difficulty: { easy: number; medium: number; hard: number }; questionTypes: { type: "MCQ" | "MULTI_SELECT" | "TRUE_FALSE" | "SHORT_ANSWER" | "DESCRIPTIVE"; count: number }[];
};
type GenerationResult = { questions: GenerationQuestion[]; generation: { provider: string; model: string; generatedAt: string; status: "NEEDS_REVIEW" } };

const initial = {
  title: "", courseTitle: "", subject: "", topic: "", description: "", department: "", targetBatch: "", targetYear: "", semester: "", studentGroup: "",
  questionCount: "5", durationMinutes: "30", marksPerQuestion: "2", negativeMarksPerQuestion: "0", learningObjectives: "",
  easy: "2", medium: "2", hard: "1",
  MCQ: "5", MULTI_SELECT: "0", TRUE_FALSE: "0", SHORT_ANSWER: "0", DESCRIPTIVE: "0",
};

export function AssessmentGeneratorDialog({ onClose, onGenerated }: { onClose: () => void; onGenerated: (result: GenerationResult, config: GenerationConfiguration) => void }) {
  const [form, setForm] = useState(initial);
  const [difficultyBalanced, setDifficultyBalanced] = useState(true);
  const [typesBalanced, setTypesBalanced] = useState(true);
  const [error, setError] = useState("");
  const generation = useGenerateAssessmentQuestions();
  const questionCount = Number(form.questionCount);
  const difficultyCount = Number(form.easy) + Number(form.medium) + Number(form.hard);
  const typeEntries = useMemo(() => ([
    ["MCQ", "Single correct MCQ"], ["MULTI_SELECT", "Multiple correct MCQ"], ["TRUE_FALSE", "True / false"], ["SHORT_ANSWER", "Short answer"], ["DESCRIPTIVE", "Descriptive"],
  ] as const).map(([type, label]) => ({ type, label, count: Number(form[type]) })), [form]);
  const typeCount = typeEntries.reduce((sum, item) => sum + item.count, 0);
  const update = (key: keyof typeof initial, value: string) => {
    if (key === "questionCount" && (difficultyBalanced || typesBalanced)) {
      const count = Math.max(0, Number(value) || 0);
      const distribute = (total: number, length: number) => Array.from({ length }, (_, index) => Math.floor(total / length) + (index < total % length ? 1 : 0));
      setForm((previous) => {
        const next = { ...previous, questionCount: value };
        if (difficultyBalanced) {
          const [easy, medium, hard] = distribute(count, 3);
          Object.assign(next, { easy: String(easy), medium: String(medium), hard: String(hard) });
        }
        if (typesBalanced) {
          const [MCQ, MULTI_SELECT, TRUE_FALSE, SHORT_ANSWER, DESCRIPTIVE] = distribute(count, 5);
          Object.assign(next, { MCQ: String(MCQ), MULTI_SELECT: String(MULTI_SELECT), TRUE_FALSE: String(TRUE_FALSE), SHORT_ANSWER: String(SHORT_ANSWER), DESCRIPTIVE: String(DESCRIPTIVE) });
        }
        return next;
      });
      return;
    }
    if (["easy", "medium", "hard"].includes(key)) setDifficultyBalanced(false);
    if (["MCQ", "MULTI_SELECT", "TRUE_FALSE", "SHORT_ANSWER", "DESCRIPTIVE"].includes(key)) setTypesBalanced(false);
    setForm((previous) => ({ ...previous, [key]: value }));
  };
  const submit = async () => {
    setError("");
    if (!Number.isInteger(questionCount) || questionCount < 1 || questionCount > 200) return setError("Choose between 1 and 200 questions. Larger assessments are generated in batches.");
    if (difficultyCount !== questionCount) return setError("Easy, medium, and hard counts must add up to the total question count.");
    if (typeCount !== questionCount) return setError(`Question type counts must add up to the total question count (${questionCount}).`);
    if (!form.title.trim() || !form.subject.trim() || !form.topic.trim()) return setError("Enter an assessment title, subject, and topic.");
    try {
      const payload: GenerationConfiguration = {
        title: form.title, courseTitle: form.courseTitle || undefined, subject: form.subject, topic: form.topic, description: form.description || undefined,
        department: form.department || undefined, targetBatch: form.targetBatch || undefined, targetYear: form.targetYear ? Number(form.targetYear) : undefined,
        semester: form.semester || undefined, studentGroup: form.studentGroup || undefined,
        questionCount, marksPerQuestion: Number(form.marksPerQuestion), durationMinutes: Number(form.durationMinutes),
        negativeMarking: Number(form.negativeMarksPerQuestion) > 0, negativeMarksPerQuestion: Number(form.negativeMarksPerQuestion),
        learningObjectives: form.learningObjectives || undefined,
        difficulty: { easy: Number(form.easy), medium: Number(form.medium), hard: Number(form.hard) },
        questionTypes: typeEntries.filter((item) => item.count > 0).map(({ type, count }) => ({ type, count })),
      };
      const result = await generation.mutateAsync(payload) as GenerationResult;
      onGenerated(result, payload);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Question generation failed. Please try again.");
    }
  };
  const field = (label: string, key: keyof typeof initial, props: { type?: string; required?: boolean; min?: number; max?: number; placeholder?: string } = {}) => (
    <label className="block text-sm font-semibold text-slate-700">{label}<input type={props.type ?? "text"} required={props.required} min={props.min} max={props.max} className="mt-1 w-full rounded-lg border border-slate-200 p-2.5 font-normal outline-none focus:border-orange-400" value={form[key]} onChange={(event) => update(key, event.target.value)} placeholder={props.placeholder} /></label>
  );
  return <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-3" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && !generation.isPending && onClose()}>
    <section role="dialog" aria-modal="true" aria-labelledby="assessment-ai-title" className="max-h-[94vh] w-full max-w-4xl overflow-y-auto rounded-2xl bg-white shadow-2xl">
      <header className="sticky top-0 z-10 flex items-start gap-3 border-b bg-white p-5"><span className="rounded-xl bg-orange-50 p-2.5 text-orange-600"><Sparkles className="h-5 w-5" /></span><div className="flex-1"><h2 id="assessment-ai-title" className="text-lg font-bold text-[#10264A]">Generate with AI</h2><p className="mt-1 text-sm text-slate-500">Set learning requirements, then review every generated question in the assessment editor. Department, batch, year, and semester filters apply when they match your assigned students.</p></div><button aria-label="Close generator" disabled={generation.isPending} onClick={onClose} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><X className="h-5 w-5" /></button></header>
      <div className="space-y-6 p-5">
        <section><h3 className="mb-3 font-bold text-[#10264A]">Basic information</h3><div className="grid gap-3 md:grid-cols-2">{field("Assessment title", "title", { required: true })}{field("Course title", "courseTitle")}{field("Subject", "subject", { required: true })}{field("Topic", "topic", { required: true })}{field("Department", "department")}{field("Target batch", "targetBatch")}{field("Target graduation year", "targetYear", { type: "number", min: 2000, max: 2200 })}{field("Target semester", "semester", { type: "number", min: 1, max: 12 })}{field("Student group context", "studentGroup")}<label className="text-sm font-semibold text-slate-700 md:col-span-2">Description<textarea className="mt-1 w-full rounded-lg border border-slate-200 p-2.5 font-normal" rows={2} value={form.description} onChange={(event) => update("description", event.target.value)} /></label><label className="text-sm font-semibold text-slate-700 md:col-span-2">Learning objectives<textarea className="mt-1 w-full rounded-lg border border-slate-200 p-2.5 font-normal" rows={2} value={form.learningObjectives} onChange={(event) => update("learningObjectives", event.target.value)} placeholder="One objective per line" /></label></div></section>
        <section><h3 className="mb-3 font-bold text-[#10264A]">Assessment configuration</h3><div className="grid gap-3 sm:grid-cols-3">{field("Total questions", "questionCount", { type: "number", min: 1, max: 200, required: true })}{field("Duration (minutes)", "durationMinutes", { type: "number", min: 1, max: 600 })}{field("Marks per question", "marksPerQuestion", { type: "number", min: 1, max: 100 })}{field("Negative marks per wrong answer (0 to disable)", "negativeMarksPerQuestion", { type: "number", min: 0, max: 100 })}<div className="rounded-lg bg-slate-50 p-3 text-sm"><span className="text-slate-500">Question and marks summary</span><p className="mt-1 text-xl font-bold text-[#10264A]">{questionCount} questions</p><span className="text-slate-500">{questionCount * Number(form.marksPerQuestion)} total marks</span></div></div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2"><p className="text-sm font-semibold text-slate-700">Difficulty distribution <span className={difficultyCount === questionCount ? "text-emerald-700" : "text-rose-700"}>({difficultyCount}/{questionCount})</span></p><button type="button" onClick={() => { setDifficultyBalanced(true); const count = questionCount; const distribute = (total: number, length: number) => Array.from({ length }, (_, index) => Math.floor(total / length) + (index < total % length ? 1 : 0)); const [easy, medium, hard] = distribute(count, 3); setForm((previous) => ({ ...previous, easy: String(easy), medium: String(medium), hard: String(hard) })); }} className="rounded-lg bg-orange-50 px-3 py-1.5 text-xs font-semibold text-orange-700">Balance difficulty</button></div>
          <div className="mt-3 grid gap-3 sm:grid-cols-3">{(["easy", "medium", "hard"] as const).map((key) => <label key={key} className="text-sm font-semibold capitalize text-slate-700">{key} questions<input type="number" min="0" max="200" className="mt-1 w-full rounded-lg border border-slate-200 p-2.5" value={form[key]} onChange={(event) => update(key, event.target.value)} /></label>)}</div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2"><p className="text-sm font-semibold text-slate-700">Question-type distribution <span className={typeCount === questionCount ? "text-emerald-700" : "text-rose-700"}>({typeCount}/{questionCount})</span></p><button type="button" onClick={() => { setTypesBalanced(true); const count = questionCount; const distribute = (total: number, length: number) => Array.from({ length }, (_, index) => Math.floor(total / length) + (index < total % length ? 1 : 0)); const [MCQ, MULTI_SELECT, TRUE_FALSE, SHORT_ANSWER, DESCRIPTIVE] = distribute(count, 5); setForm((previous) => ({ ...previous, MCQ: String(MCQ), MULTI_SELECT: String(MULTI_SELECT), TRUE_FALSE: String(TRUE_FALSE), SHORT_ANSWER: String(SHORT_ANSWER), DESCRIPTIVE: String(DESCRIPTIVE) })); }} className="rounded-lg bg-orange-50 px-3 py-1.5 text-xs font-semibold text-orange-700">Balance question types</button></div>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">{typeEntries.map(({ type, label }) => <label key={type} className="text-sm font-semibold text-slate-700">{label}<input type="number" min="0" max="200" className="mt-1 w-full rounded-lg border border-slate-200 p-2.5" value={form[type]} onChange={(event) => update(type, event.target.value)} /></label>)}</div>
        </section>
        <section className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4"><div className="flex items-start gap-3"><Upload className="mt-0.5 h-5 w-5 text-slate-400" /><div><h3 className="text-sm font-semibold text-slate-700">Study material upload</h3><p className="mt-1 text-sm text-slate-500">Document based generation is not connected in this first version. Questions will use the subject, topic, and learning objectives above.</p></div></div></section>
        {error && <div role="alert" className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />{error}</div>}
        <footer className="flex flex-wrap items-center justify-between gap-3 border-t pt-4"><p className="text-xs text-slate-500">Coding questions are unavailable because this platform has no secure code runner.</p><div className="flex gap-2"><button disabled={generation.isPending} onClick={onClose} className="rounded-lg border px-4 py-2 text-sm font-semibold">Cancel</button><button disabled={generation.isPending || questionCount < 1} onClick={submit} className="inline-flex items-center rounded-lg bg-[#FF6500] px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">{generation.isPending ? <><LoaderCircle className="mr-2 h-4 w-4 animate-spin" />Generating…</> : <><Sparkles className="mr-2 h-4 w-4" />Generate {questionCount} questions</>}</button></div></footer>
      </div>
    </section>
  </div>;
}
