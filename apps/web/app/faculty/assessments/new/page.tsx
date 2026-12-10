"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { ArrowDown, ArrowUp, Plus, Save, Search, Send, Sparkles, Trash2 } from "lucide-react";
import { FacultyPageHeader } from "@/features/faculty/components/faculty-page-header";
import { useFacultyAssessment, useFacultyAssessmentTargets, usePublishFacultyAssessment, useRegenerateAssessmentQuestion, useSaveFacultyAssessmentDraft } from "@/features/assessments/hooks/use-faculty-assessments";
import { AssessmentGeneratorDialog } from "@/features/assessments/components/assessment-generator-dialog";

type Question = { id: string; questionText: string; type: "MCQ" | "MULTI_SELECT" | "TRUE_FALSE" | "SUBJECTIVE"; responseKind?: "SHORT_ANSWER" | "DESCRIPTIVE"; options: string[]; correctAnswer: string; correctAnswers: string[]; expectedAnswer?: string; rubric?: string[]; explanation?: string; category?: string; tags?: string[]; difficultyLabel?: "EASY" | "MEDIUM" | "HARD"; marks: number; negativeMarks: number; reviewed?: boolean };
const newQuestion = (): Question => ({ id: crypto.randomUUID(), questionText: "", type: "MCQ", options: ["", "", "", ""], correctAnswer: "", correctAnswers: [], marks: 1, negativeMarks: 0, difficultyLabel: "MEDIUM", reviewed: true });

function assessmentPayload(form: any) {
  const { id: _id, ...assessment } = form;
  return {
    ...assessment,
    startDate: assessment.startDate || undefined,
    endDate: assessment.endDate || undefined,
    publicationDate: assessment.publicationDate || undefined,
    durationMinutes: Number(assessment.durationMinutes),
    passingMarks: Number(assessment.passingMarks),
    maximumAttempts: Number(assessment.maximumAttempts),
    questions: assessment.questions.map((q: Question) => {
      const { id: _questionId, reviewed: _reviewed, difficulty, topic, ...question } = q as Question & { difficulty?: string; topic?: string };
      return {
        questionText: question.questionText,
        type: question.type,
        category: question.category ?? topic,
        difficultyLabel: question.difficultyLabel ?? difficulty,
        responseKind: question.responseKind,
        expectedAnswer: question.expectedAnswer,
        rubric: question.rubric,
        tags: question.tags,
        explanation: question.explanation,
        marks: Number(question.marks),
        negativeMarks: Number(question.negativeMarks),
        options: question.type === "TRUE_FALSE" ? ["True", "False"] : question.options.filter(Boolean),
        correctAnswer: question.correctAnswer,
        correctAnswers: question.correctAnswers,
      };
    }),
  };
}

function assessmentErrorMessage(error: any) {
  const validationErrors = error?.errors && Object.values(error.errors).flatMap((value: any) => Array.isArray(value) ? value : []);
  return validationErrors?.length ? validationErrors.join(" ") : error?.message ?? "Could not save assessment.";
}

export default function FacultyAssessmentEditorPage() {
  const params = useSearchParams(); const router = useRouter(); const id = params.get("id") ?? "";
  const existing = useFacultyAssessment(id); const targets = useFacultyAssessmentTargets(); const save = useSaveFacultyAssessmentDraft(); const publish = usePublishFacultyAssessment();
  const [form, setForm] = useState<any>({ title: "", description: "", instructions: "", subject: "", courseTitle: "", topic: "", category: "Technical", difficultyLabel: "MEDIUM", durationMinutes: 30, passingMarks: 0, maximumAttempts: 1, negativeMarking: false, startDate: "", endDate: "", publicationDate: "", targetDepartments: [], targetGraduationYears: [], targetPrograms: [], targetBatches: [], targetSemesters: [], targetStudentIds: [], questions: [] });
  const [message, setMessage] = useState("");
  const [studentSearch, setStudentSearch] = useState("");
  const [showGenerator, setShowGenerator] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [creationMethod, setCreationMethod] = useState<"choose" | "manual">(id ? "manual" : "choose");
  const [generationConfiguration, setGenerationConfiguration] = useState<any>(null);
  const regenerate = useRegenerateAssessmentQuestion();
  useEffect(() => { const item: any = existing.data; if (item) { setGenerationConfiguration(item.aiGeneration?.configuration ?? null); setCreationMethod("manual"); setForm((prev: any) => ({ ...prev, ...item, startDate: item.startDate?.slice(0, 16) ?? "", endDate: item.endDate?.slice(0, 16) ?? "", publicationDate: item.publicationDate?.slice(0, 16) ?? "", questions: (item.questions ?? []).map((q: any) => ({ ...newQuestion(), ...q, options: q.options ?? [], correctAnswers: q.correctAnswers ?? [], rubric: q.rubric ?? [], reviewed: item.aiGeneration ? item.aiGeneration.status === "REVIEWED" : true })) })); } }, [existing.data]);
  const students = targets.data ?? [];
  const departments = useMemo(() => [...new Set(students.map(s => s.department).filter(Boolean))].sort(), [students]);
  const programs = useMemo(() => [...new Set(students.map(s => s.program).filter(Boolean))].sort(), [students]);
  const years = useMemo(() => [...new Set(students.map(s => s.graduationYear).filter((v): v is number => Boolean(v)))].sort(), [students]);
  const batches = useMemo(() => [...new Set(students.map(s => s.batch).filter(Boolean))].sort(), [students]);
  const semesters = useMemo(() => [...new Set(students.map(s => s.semester).filter((v): v is number => Boolean(v)))].sort(), [students]);
  const eligible = students.filter(s => (!form.targetDepartments.length || form.targetDepartments.includes(s.department)) && (!form.targetPrograms.length || form.targetPrograms.includes(s.program)) && (!form.targetGraduationYears.length || form.targetGraduationYears.includes(s.graduationYear)) && (!form.targetBatches.length || form.targetBatches.includes(s.batch)) && (!form.targetSemesters.length || form.targetSemesters.includes(s.semester)));
  const visibleStudents = eligible.filter(student => `${student.name} ${student.registrationNumber} ${student.department} ${student.program}`.toLocaleLowerCase().includes(studentSearch.trim().toLocaleLowerCase()));
  const selectedEligibleCount = eligible.filter(student => form.targetStudentIds.includes(student.id)).length;
  const selectedVisibleCount = visibleStudents.filter(student => form.targetStudentIds.includes(student.id)).length;
  const marks = form.questions.reduce((sum: number, q: Question) => sum + Number(q.marks || 0), 0);
  const aiDifficultyCounts = (form.questions as Question[]).reduce((counts: Record<string, number>, question: Question) => { const key = question.difficultyLabel ?? "MEDIUM"; counts[key] = (counts[key] ?? 0) + 1; return counts; }, {} as Record<string, number>);
  const aiTypeCounts = (form.questions as Question[]).reduce((counts: Record<string, number>, question: Question) => { const key = question.responseKind ?? question.type; counts[key] = (counts[key] ?? 0) + 1; return counts; }, {} as Record<string, number>);
  const update = (key: string, value: any) => setForm((state: any) => ({ ...state, [key]: value }));
  const setQuestion = (index: number, key: string, value: any) => { update("questions", form.questions.map((q: Question, i: number) => i === index ? { ...q, [key]: value, ...(form.aiGeneration && key !== "reviewed" ? { reviewed: false } : {}) } : q)); if (form.aiGeneration && key !== "reviewed") update("aiGeneration", { ...form.aiGeneration, status: "NEEDS_REVIEW" }); };
  const acceptGeneratedDraft = (result: any, configuration: any) => {
    const questions = result.questions.map((generated: any) => {
      const { difficulty, topic, ...question } = generated;
      return {
        ...newQuestion(),
        ...question,
        id: crypto.randomUUID(),
        category: question.category ?? topic,
        difficultyLabel: question.difficultyLabel ?? difficulty,
        options: question.options ?? [],
        correctAnswers: question.correctAnswers ?? [],
        rubric: question.rubric ?? [],
        reviewed: false,
      };
    });
    const config = configuration;
    const generatedForm = {
      title: config.title, description: config.description ?? "", subject: config.subject, courseTitle: config.courseTitle ?? "", topic: config.topic, category: config.topic,
      difficultyLabel: config.difficulty.hard ? "HARD" : config.difficulty.easy ? "EASY" : "MEDIUM",
      durationMinutes: config.durationMinutes, passingMarks: 0, maximumAttempts: 1, negativeMarking: Boolean(config.negativeMarking),
      targetDepartments: config.department && departments.includes(config.department) ? [config.department] : [],
      targetPrograms: [], targetGraduationYears: config.targetYear && years.includes(config.targetYear) ? [config.targetYear] : [],
      targetBatches: config.targetBatch && batches.includes(config.targetBatch) ? [config.targetBatch] : [],
      targetSemesters: config.semester && semesters.includes(Number(config.semester)) ? [Number(config.semester)] : [],
      targetStudentIds: [],
      aiGeneration: { ...result.generation, configuration: config },
      questions,
    };
    setGenerationConfiguration(config);
    setForm((previous: any) => ({ ...previous, ...generatedForm }));
    setCreationMethod("manual");
    setShowGenerator(false);
    setMessage("AI questions are ready for review. Review each question before publishing.");
  };
  const markReviewed = (index: number, checked: boolean) => {
    const questions = form.questions.map((question: Question, questionIndex: number) => questionIndex === index ? { ...question, reviewed: checked } : question);
    update("questions", questions);
    if (form.aiGeneration && questions.every((question: Question) => question.reviewed)) update("aiGeneration", { ...form.aiGeneration, status: "REVIEWED" });
    else if (form.aiGeneration) update("aiGeneration", { ...form.aiGeneration, status: "NEEDS_REVIEW" });
  };
  const regenerateQuestion = async (index: number) => {
    const question = form.questions[index] as Question;
    if (!generationConfiguration) return;
    try {
      const response: any = await regenerate.mutateAsync({ configuration: generationConfiguration, type: question.type, responseKind: question.responseKind, difficulty: question.difficultyLabel ?? "MEDIUM", marks: Number(question.marks), excludeQuestionText: question.questionText });
      const { difficulty, topic, ...regeneratedQuestion } = response.questions[0];
      const replacement = {
        ...question,
        ...regeneratedQuestion,
        category: regeneratedQuestion.category ?? topic,
        difficultyLabel: regeneratedQuestion.difficultyLabel ?? difficulty,
        id: question.id,
        reviewed: false,
      };
      setQuestion(index, "questionText", replacement.questionText);
      update("questions", form.questions.map((item: Question, position: number) => position === index ? replacement : item));
      setMessage(`Question ${index + 1} regenerated. Review it before publishing.`);
    } catch (error: any) { setMessage(error?.message ?? "Could not regenerate this question."); }
  };
  const toggle = (key: string, value: any) => update(key, form[key].includes(value) ? form[key].filter((v: any) => v !== value) : [...form[key], value]);
  const toggleStudent = (studentId: string) => toggle("targetStudentIds", studentId);
  const toggleVisibleStudents = () => {
    const visibleIds = new Set(visibleStudents.map(student => student.id));
    const allVisibleSelected = visibleStudents.length > 0 && selectedVisibleCount === visibleStudents.length;
    update("targetStudentIds", allVisibleSelected
      ? form.targetStudentIds.filter((studentId: string) => !visibleIds.has(studentId))
      : [...new Set([...form.targetStudentIds, ...visibleIds])]);
  };
  const validationIssues = () => {
    const issues: string[] = [];
    if (!form.title.trim()) issues.push("Add an assessment title.");
    if (!form.questions.length) issues.push("Add at least one question.");
    if (!(Number(form.durationMinutes) > 0)) issues.push("Duration must be greater than zero.");
    if (Number(form.passingMarks) < 0 || Number(form.passingMarks) > marks) issues.push("Passing marks must be between zero and the total marks.");
    const seen = new Set<string>();
    form.questions.forEach((question: Question, index: number) => {
      const prefix = `Question ${index + 1}`;
      const normalized = question.questionText.toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
      if (!normalized) issues.push(`${prefix} needs question text.`);
      else if (seen.has(normalized)) issues.push(`${prefix} duplicates another question.`);
      seen.add(normalized);
      if (!(Number(question.marks) > 0)) issues.push(`${prefix} needs positive marks.`);
      if (["MCQ", "MULTI_SELECT"].includes(question.type) && (question.options.filter(Boolean).length < 2 || new Set(question.options.filter(Boolean).map(option => option.toLocaleLowerCase())).size !== question.options.filter(Boolean).length)) issues.push(`${prefix} needs at least two distinct options.`);
      if (question.type === "MCQ" && (!question.correctAnswer || !question.options.includes(question.correctAnswer))) issues.push(`${prefix} needs one correct answer from its options.`);
      if (question.type === "MULTI_SELECT" && ((question.correctAnswers?.length ?? 0) < 2 || question.correctAnswers.some(answer => !question.options.includes(answer)))) issues.push(`${prefix} needs at least two correct options.`);
      if (question.type === "TRUE_FALSE" && !["True", "False"].includes(question.correctAnswer)) issues.push(`${prefix} needs a True or False answer.`);
      if (question.type === "SUBJECTIVE" && (!question.expectedAnswer?.trim() || !question.rubric?.length)) issues.push(`${prefix} needs an expected answer and evaluation rubric.`);
      if (form.aiGeneration && !question.reviewed) issues.push(`${prefix} still needs faculty review.`);
    });
    return [...new Set(issues)];
  };
  const saveDraft = async () => { setMessage(""); try { const result: any = await save.mutateAsync({ id: id || undefined, input: assessmentPayload(form) }); if (!id) router.replace(`/faculty/assessments/new?id=${result.id}`); setMessage("Draft saved."); } catch (e: any) { setMessage(assessmentErrorMessage(e)); } };
  const publishNow = async () => { setMessage(""); const issues = validationIssues(); if (issues.length) { setMessage(issues.join(" ")); return; } if (form.aiGeneration && form.aiGeneration.status !== "REVIEWED") { setMessage("Review every AI-generated question before publishing."); return; } try { let assessmentId = id; if (!assessmentId) { const result: any = await save.mutateAsync({ input: assessmentPayload(form) }); assessmentId = result.id; }
    const count = form.targetStudentIds.length ? eligible.filter(s => form.targetStudentIds.includes(s.id)).length : eligible.length;
    if (!window.confirm(`Publish “${form.title}” to ${count} assigned students? They will receive an in-app notification.`)) return;
    await publish.mutateAsync({ id: assessmentId, selectedStudentIds: form.targetStudentIds }); router.push(`/faculty/assessments/${assessmentId}`);
  } catch (e: any) { setMessage(assessmentErrorMessage(e)); } };
  if (id && existing.isLoading) return <div className="p-8 text-slate-500">Loading draft…</div>;
  if (!id && creationMethod === "choose") return <div className="mx-auto max-w-4xl space-y-5"><FacultyPageHeader title="Create assessment" description="Choose how you want to build your assessment." /><div className="grid gap-4 md:grid-cols-2"><button onClick={() => setCreationMethod("manual")} className="rounded-2xl border border-slate-200 bg-white p-6 text-left shadow-sm transition hover:border-orange-300 hover:shadow"><span className="inline-flex rounded-xl bg-slate-100 p-3 text-slate-600"><Plus className="h-5 w-5" /></span><h2 className="mt-4 text-lg font-bold text-[#10264A]">Create manually</h2><p className="mt-1 text-sm text-slate-500">Write and configure questions using the existing assessment editor.</p><span className="mt-5 inline-block text-sm font-semibold text-[#FF6500]">Continue manually →</span></button><button onClick={() => setShowGenerator(true)} className="rounded-2xl border border-orange-200 bg-orange-50/40 p-6 text-left shadow-sm transition hover:border-orange-400 hover:shadow"><span className="inline-flex rounded-xl bg-orange-100 p-3 text-orange-700"><Sparkles className="h-5 w-5" /></span><h2 className="mt-4 text-lg font-bold text-[#10264A]">Generate with AI</h2><p className="mt-1 text-sm text-slate-500">Build a structured question draft from your subject, topic, and learning goals.</p><span className="mt-5 inline-block text-sm font-semibold text-[#FF6500]">Configure generation →</span></button></div>{showGenerator && <AssessmentGeneratorDialog onClose={() => setShowGenerator(false)} onGenerated={acceptGeneratedDraft} />}</div>;
  return <div className="mx-auto max-w-5xl space-y-5"><FacultyPageHeader title={id ? "Edit assessment draft" : "Create assessment"} description="Write questions, choose the assigned students, and set availability before publishing." />
    {!id && <div className="flex items-center justify-between rounded-xl border bg-white p-3"><span className="text-sm font-semibold text-slate-700">Creation method</span><div className="flex gap-2"><button type="button" onClick={() => setCreationMethod("manual")} className="rounded-lg border px-3 py-2 text-sm font-semibold">Create manually</button><button type="button" onClick={() => setShowGenerator(true)} className="inline-flex items-center rounded-lg bg-orange-50 px-3 py-2 text-sm font-semibold text-orange-700"><Sparkles className="mr-2 h-4 w-4" />Generate with AI</button></div></div>}
    {form.aiGeneration && <section className="rounded-xl border border-orange-200 bg-orange-50/60 p-4"><div className="flex flex-wrap justify-between gap-3"><div><p className="font-bold text-[#10264A]">AI-generated draft · {form.aiGeneration.status === "REVIEWED" ? "Ready to publish" : "Needs review"}</p><p className="mt-1 text-sm text-slate-600">{form.questions.length} questions · {marks} marks · {form.aiGeneration.model}</p><div className="mt-2 flex flex-wrap gap-2 text-xs">{(Object.entries(aiDifficultyCounts) as [string, number][]).map(([label, count]) => <span key={label} className="rounded-full bg-white px-2.5 py-1 text-slate-600">{label.toLowerCase()}: {count}</span>)}{(Object.entries(aiTypeCounts) as [string, number][]).map(([label, count]) => <span key={label} className="rounded-full bg-white px-2.5 py-1 text-slate-600">{label.toLowerCase().replaceAll("_", " ")}: {count}</span>)}</div></div><span className="rounded-full bg-white px-3 py-1 text-xs font-semibold text-orange-700">{form.aiGeneration.status === "REVIEWED" ? "Reviewed by faculty" : "Faculty review required"}</span></div></section>}
    {message && <div role="status" className="rounded-xl border border-orange-200 bg-orange-50 p-3 text-sm text-orange-900">{message}</div>}
    {targets.isError && <div className="rounded-xl bg-red-50 p-4 text-sm text-red-800">Could not load your assigned students. Refresh and try again.</div>}
    <section className="grid gap-4 rounded-2xl border bg-white p-5 md:grid-cols-2"><label className="md:col-span-2 text-sm font-semibold">Title<input className="mt-1 w-full rounded-lg border p-2.5 font-normal" value={form.title} onChange={e => update("title", e.target.value)} /></label><label className="md:col-span-2 text-sm font-semibold">Description<textarea className="mt-1 w-full rounded-lg border p-2.5 font-normal" rows={2} value={form.description} onChange={e => update("description", e.target.value)} /></label><label className="md:col-span-2 text-sm font-semibold">Instructions<textarea className="mt-1 w-full rounded-lg border p-2.5 font-normal" rows={2} value={form.instructions} onChange={e => update("instructions", e.target.value)} /></label><label className="text-sm font-semibold">Subject<input className="mt-1 w-full rounded-lg border p-2.5 font-normal" value={form.subject} onChange={e => update("subject", e.target.value)} /></label><label className="text-sm font-semibold">Topic<input className="mt-1 w-full rounded-lg border p-2.5 font-normal" value={form.topic ?? ""} onChange={e => update("topic", e.target.value)} /></label><label className="text-sm font-semibold">Category<input className="mt-1 w-full rounded-lg border p-2.5 font-normal" value={form.category} onChange={e => update("category", e.target.value)} /></label><label className="text-sm font-semibold">Difficulty<select className="mt-1 w-full rounded-lg border p-2.5 font-normal" value={form.difficultyLabel} onChange={e => update("difficultyLabel", e.target.value)}>{["EASY", "MEDIUM", "HARD"].map(x => <option key={x}>{x}</option>)}</select></label><label className="text-sm font-semibold">Duration (minutes)<input type="number" min="1" className="mt-1 w-full rounded-lg border p-2.5 font-normal" value={form.durationMinutes} onChange={e => update("durationMinutes", e.target.value)} /></label><label className="text-sm font-semibold">Passing marks (total {marks})<input type="number" min="0" max={marks} className="mt-1 w-full rounded-lg border p-2.5 font-normal" value={form.passingMarks} onChange={e => update("passingMarks", e.target.value)} /></label><label className="text-sm font-semibold">Maximum attempts<input type="number" min="1" className="mt-1 w-full rounded-lg border p-2.5 font-normal" value={form.maximumAttempts} onChange={e => update("maximumAttempts", e.target.value)} /></label><label className="text-sm font-semibold">Available from<input type="datetime-local" className="mt-1 w-full rounded-lg border p-2.5 font-normal" value={form.startDate} onChange={e => update("startDate", e.target.value)} /></label><label className="text-sm font-semibold">Due by<input type="datetime-local" className="mt-1 w-full rounded-lg border p-2.5 font-normal" value={form.endDate} onChange={e => update("endDate", e.target.value)} /></label><label className="text-sm font-semibold">Publish at (optional)<input type="datetime-local" className="mt-1 w-full rounded-lg border p-2.5 font-normal" value={form.publicationDate} onChange={e => update("publicationDate", e.target.value)} /></label><label className="flex items-center gap-2 text-sm font-medium"><input type="checkbox" checked={form.negativeMarking} onChange={e => update("negativeMarking", e.target.checked)} />Apply negative marks from question settings</label></section>
    <section className="space-y-3 rounded-2xl border bg-white p-5"><h2 className="font-bold text-[#10264A]">Student audience</h2><p className="text-sm text-slate-500">Only students actively assigned to you can be selected. Leaving all filters and specific selections empty targets all assigned students.</p><div className="grid gap-3 sm:grid-cols-3">{[["targetDepartments", "Department", departments], ["targetPrograms", "Program", programs], ["targetGraduationYears", "Graduation year", years], ["targetBatches", "Batch", batches], ["targetSemesters", "Semester", semesters]].map(([key, label, choices]: any) => <fieldset key={key} className="rounded-xl border p-3"><legend className="px-1 text-sm font-semibold">{label}</legend>{(choices as any[]).map(value => <label key={value} className="flex items-center gap-2 py-1 text-sm"><input type="checkbox" checked={form[key].includes(value)} onChange={() => toggle(key, value)} />{value}</label>)}</fieldset>)}</div><div className="space-y-2">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><h3 className="text-sm font-semibold text-[#10264A]">Select specific students <span className="font-normal text-slate-500">(optional)</span></h3><p className="mt-1 text-xs text-slate-500">Choose individual students from the filtered list.</p></div>
        <label className="relative block w-full sm:w-72"><Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><input type="search" value={studentSearch} onChange={event => setStudentSearch(event.target.value)} placeholder="Search students" aria-label="Search students" className="w-full rounded-lg border border-slate-200 py-2 pl-9 pr-3 text-sm font-normal outline-none focus:border-orange-400 focus:ring-2 focus:ring-orange-100" /></label>
      </div>
      <div className="overflow-hidden rounded-xl border border-slate-200">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-3 py-2"><span className="text-xs text-slate-600">{visibleStudents.length} students shown</span><button type="button" onClick={toggleVisibleStudents} disabled={!visibleStudents.length} className="text-xs font-semibold text-orange-700 hover:text-orange-800 disabled:cursor-not-allowed disabled:opacity-40">{visibleStudents.length > 0 && selectedVisibleCount === visibleStudents.length ? "Clear visible selection" : "Select all visible"}</button></div>
        <div className="max-h-56 divide-y divide-slate-100 overflow-y-auto" role="group" aria-label="Students available for this assessment">
          {visibleStudents.length ? visibleStudents.map(student => <label key={student.id} className="flex cursor-pointer items-start gap-3 px-3 py-2.5 text-sm hover:bg-orange-50/60"><input type="checkbox" checked={form.targetStudentIds.includes(student.id)} onChange={() => toggleStudent(student.id)} className="mt-0.5 h-4 w-4 shrink-0 accent-[#FF6500]" /><span className="min-w-0"><span className="block font-medium text-[#10264A]">{student.name}</span><span className="mt-0.5 block text-xs text-slate-500">{student.registrationNumber} ? {student.department}{student.program ? ` ? ${student.program}` : ""}</span></span></label>) : <p className="px-3 py-6 text-center text-sm text-slate-500">{eligible.length ? "No students match your search." : "No students match the selected filters."}</p>}
        </div>
      </div>
      <p className="text-sm font-semibold text-orange-700">{form.targetStudentIds.length ? `${selectedEligibleCount} ${selectedEligibleCount === 1 ? "student" : "students"} selected` : `${eligible.length} ${eligible.length === 1 ? "student" : "students"} will receive this assessment`}</p>
      {form.targetStudentIds.length > selectedEligibleCount && <p className="text-xs text-amber-700">Some selected students are outside the current filters and won?t be included.</p>}
    </div></section>
    <section className="space-y-3 rounded-2xl border bg-white p-5"><div className="flex items-center justify-between"><div><h2 className="font-bold text-[#10264A]">Questions</h2><p className="text-sm text-slate-500">{form.questions.length} questions · {marks} total marks</p></div><button onClick={() => update("questions", [...form.questions, newQuestion()])} className="inline-flex items-center rounded-lg bg-orange-50 px-3 py-2 text-sm font-semibold text-orange-700"><Plus className="mr-1 h-4 w-4" />Add question</button></div>{form.questions.map((q: Question, i: number) => <article key={q.id} className="space-y-3 rounded-xl border p-4"><div className="flex items-center gap-2"><span className="font-semibold">Question {i + 1}</span>{form.aiGeneration && <><label className="ml-2 inline-flex items-center gap-1 text-xs font-medium text-orange-700"><input type="checkbox" checked={Boolean(q.reviewed)} onChange={e => markReviewed(i, e.target.checked)} />Reviewed</label><button type="button" disabled={regenerate.isPending} onClick={() => void regenerateQuestion(i)} className="rounded px-2 py-1 text-xs font-semibold text-orange-700 disabled:opacity-50">Regenerate</button></>}<button type="button" onClick={() => { update("questions", [...form.questions.slice(0, i + 1), { ...q, id: crypto.randomUUID(), reviewed: form.aiGeneration ? false : true }, ...form.questions.slice(i + 1)]); if (form.aiGeneration) update("aiGeneration", { ...form.aiGeneration, status: "NEEDS_REVIEW" }); }} className="rounded px-2 py-1 text-xs font-semibold text-slate-600">Duplicate</button><div className="ml-auto flex gap-1"><button aria-label="Move up" disabled={!i} onClick={() => { const a = [...form.questions]; [a[i - 1], a[i]] = [a[i], a[i - 1]]; update("questions", a); }} className="rounded p-1 disabled:opacity-30"><ArrowUp className="h-4 w-4" /></button><button aria-label="Move down" disabled={i === form.questions.length - 1} onClick={() => { const a = [...form.questions]; [a[i + 1], a[i]] = [a[i], a[i + 1]]; update("questions", a); }} className="rounded p-1 disabled:opacity-30"><ArrowDown className="h-4 w-4" /></button><button aria-label="Remove question" onClick={() => update("questions", form.questions.filter((_: any, j: number) => i !== j))} className="rounded p-1 text-red-600"><Trash2 className="h-4 w-4" /></button></div></div><textarea aria-label={`Question ${i + 1} text`} className="w-full rounded-lg border p-2" rows={2} placeholder="Enter question text" value={q.questionText} onChange={e => setQuestion(i, "questionText", e.target.value)} /><div className="grid gap-2 sm:grid-cols-3"><select className="rounded-lg border p-2" value={q.type} onChange={e => setQuestion(i, "type", e.target.value)}>{["MCQ", "MULTI_SELECT", "TRUE_FALSE", "SUBJECTIVE"].map(t => <option key={t} value={t}>{t === "MULTI_SELECT" ? "Multiple select" : t.replace("_", " ")}</option>)}</select><label className="text-xs">Marks<input type="number" min="0.5" step="0.5" className="mt-1 w-full rounded-lg border p-2 text-sm" value={q.marks} onChange={e => setQuestion(i, "marks", e.target.value)} /></label><label className="text-xs">Negative marks<input type="number" min="0" step="0.25" className="mt-1 w-full rounded-lg border p-2 text-sm" value={q.negativeMarks} onChange={e => setQuestion(i, "negativeMarks", e.target.value)} /></label></div><label className="text-xs">Difficulty<select className="rounded-lg border p-2" value={q.difficultyLabel ?? "MEDIUM"} onChange={e => setQuestion(i, "difficultyLabel", e.target.value)}>{["EASY", "MEDIUM", "HARD"].map(level => <option key={level}>{level}</option>)}</select></label>{q.type === "TRUE_FALSE" ? <label className="text-sm">Correct answer<select className="ml-2 rounded-lg border p-2" value={q.correctAnswer} onChange={e => setQuestion(i, "correctAnswer", e.target.value)}><option value="">Choose</option><option>True</option><option>False</option></select></label> : q.type !== "SUBJECTIVE" && <div className="grid gap-2 sm:grid-cols-2">{q.options.map((option, j) => <div key={j} className="flex items-center gap-2"><input type={q.type === "MCQ" ? "radio" : "checkbox"} name={`correct-${q.id}`} checked={q.type === "MCQ" ? q.correctAnswer === option && Boolean(option) : q.correctAnswers.includes(option) && Boolean(option)} onChange={() => q.type === "MCQ" ? setQuestion(i, "correctAnswer", option) : setQuestion(i, "correctAnswers", q.correctAnswers.includes(option) ? q.correctAnswers.filter(x => x !== option) : [...q.correctAnswers, option])} /><input className="w-full rounded-lg border p-2 text-sm" aria-label={`Question ${i + 1} option ${j + 1}`} placeholder={`Option ${j + 1}`} value={option} onChange={e => { const options = [...q.options]; options[j] = e.target.value; setQuestion(i, "options", options); }} /></div>)}</div>}{q.type === "SUBJECTIVE" && <><label className="block text-sm font-semibold">Response format<select className="ml-2 rounded-lg border p-2 font-normal" value={q.responseKind ?? "DESCRIPTIVE"} onChange={e => setQuestion(i, "responseKind", e.target.value)}><option value="SHORT_ANSWER">Short answer</option><option value="DESCRIPTIVE">Descriptive</option></select></label><label className="block text-sm font-semibold">Expected answer<textarea className="mt-1 w-full rounded-lg border p-2 font-normal" rows={2} value={q.expectedAnswer ?? ""} onChange={e => setQuestion(i, "expectedAnswer", e.target.value)} /></label><label className="block text-sm font-semibold">Evaluation rubric<textarea className="mt-1 w-full rounded-lg border p-2 font-normal" rows={2} value={(q.rubric ?? []).join("\n")} onChange={e => setQuestion(i, "rubric", e.target.value.split("\n").filter(Boolean))} /></label></>}<label className="block text-sm font-semibold">Explanation<textarea className="mt-1 w-full rounded-lg border p-2 font-normal" rows={2} value={q.explanation ?? ""} onChange={e => setQuestion(i, "explanation", e.target.value)} /></label></article>)}{!form.questions.length && <p className="rounded-xl border border-dashed p-6 text-center text-sm text-slate-500">Add your first question to continue.</p>}</section>
    <div className="sticky bottom-2 flex flex-wrap justify-end gap-2 rounded-xl border bg-white/95 p-3 shadow-lg"><Link href="/faculty/assessments" className="rounded-lg border px-4 py-2 text-sm font-semibold">Cancel</Link><button type="button" onClick={() => setShowPreview(true)} className="rounded-lg border px-4 py-2 text-sm font-semibold">Preview</button><button disabled={save.isPending} onClick={saveDraft} className="inline-flex items-center rounded-lg border px-4 py-2 text-sm font-semibold disabled:opacity-60"><Save className="mr-2 h-4 w-4" />Save draft</button><button disabled={publish.isPending || save.isPending || Boolean(form.aiGeneration && (form.aiGeneration.status !== "REVIEWED" || form.questions.some((question: Question) => !question.reviewed)))} onClick={publishNow} className="inline-flex items-center rounded-lg bg-[#FF6500] px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"><Send className="mr-2 h-4 w-4" />Publish</button></div>
  </div>;
}
