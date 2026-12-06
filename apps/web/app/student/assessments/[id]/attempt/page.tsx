"use client";

import * as React from "react";
import {
  useAssessment,
  useStartAssessment,
  useStudentAssessmentHistory,
  useSaveAssessmentAnswers,
  useSubmitAssessment,
} from "@/features/assessments/hooks/use-assessments";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ArrowLeft, ArrowRight, Check, Clock, Info } from "lucide-react";
import { useRouter, useParams } from "next/navigation";

export default function AssessmentAttemptPage() {
  const params = useParams();
  const router = useRouter();
  const id = params.id as string;

  const { data: assessment, isLoading: isAssessmentLoading } =
    useAssessment(id);
  const { data: history, isLoading: isHistoryLoading } =
    useStudentAssessmentHistory();
  const submitMutation = useSubmitAssessment();
  const saveAnswers = useSaveAssessmentAnswers();
  const startMutation = useStartAssessment();

  const [currentQuestionIndex, setCurrentQuestionIndex] = React.useState(0);
  const [answersOverride, setAnswersOverride] =
    React.useState<Record<string, string> | null>(null);
  const [clockNow, setClockNow] = React.useState(0);

  const attempt = React.useMemo(
    () =>
      history?.find((h) => h.assessmentId === id && h.status === "IN_PROGRESS"),
    [history, id],
  );
  const activeAttemptStartedAt = attempt?.startedAt;

  const answers = answersOverride ?? attempt?.answers ?? {};
  const autoSubmitted = React.useRef(false);

  React.useEffect(() => {
    if (!attempt || !answersOverride || attempt.status !== "IN_PROGRESS") return;
    const timer = window.setTimeout(() => {
      saveAnswers.mutate({ attemptId: attempt.id, answers: answersOverride });
    }, 500);
    return () => window.clearTimeout(timer);
  }, [answersOverride, attempt?.id, attempt?.status]);

  React.useEffect(() => {
    if (!activeAttemptStartedAt) return;
    const initialTimer = window.setTimeout(() => setClockNow(Date.now()), 0);
    const timer = window.setInterval(() => setClockNow(Date.now()), 1000);
    return () => {
      window.clearTimeout(initialTimer);
      window.clearInterval(timer);
    };
  }, [activeAttemptStartedAt]);

  const computedRemainingSeconds = Math.max(0, (assessment?.durationMinutes ?? 0) * 60 - Math.max(0, Math.floor((clockNow - new Date(attempt?.startedAt ?? attempt?.createdAt ?? Date.now()).getTime()) / 1000)));
  React.useEffect(() => {
    if (!attempt || !clockNow || computedRemainingSeconds > 0 || autoSubmitted.current || submitMutation.isPending) return;
    autoSubmitted.current = true;
    submitMutation.mutate({ attemptId: attempt.id, payload: { answers } }, {
      onSuccess: (result) => { toast.info("Time is up. Your assessment was submitted."); router.push(`/student/assessments?result=${result.id}`); },
      onError: (error) => { autoSubmitted.current = false; toast.error("Automatic submission failed", { description: error.message }); },
    });
  }, [attempt?.id, clockNow, computedRemainingSeconds, submitMutation.isPending]);

  if (isAssessmentLoading || isHistoryLoading) {
    return <div className="p-12 text-center">Loading...</div>;
  }

  if (!assessment) {
    return (
      <div className="p-12 text-center">
        Assessment not found.
        <Button
          className="mt-4 block mx-auto"
          onClick={() => router.push("/student/assessments")}
        >
          Go Back
        </Button>
      </div>
    );
  }

  if (!attempt) {
    // e.g. arriving from a preparation checkpoint link before starting.
    return (
      <div className="mx-auto max-w-md space-y-4 rounded-2xl border border-[hsl(var(--border))] bg-white p-8 text-center shadow-sm">
        <h1 className="text-xl font-bold text-heading">{assessment.title}</h1>
        <p className="text-sm text-[hsl(var(--muted-foreground))]">
          {assessment.questions?.length ?? 0} questions ·{" "}
          {assessment.durationMinutes} mins · pass at{" "}
          {assessment.passingScore}%
        </p>
        <div className="flex justify-center gap-2">
          <Button
            variant="outline"
            onClick={() => router.push("/student/assessments")}
          >
            Back
          </Button>
          <Button
            onClick={() =>
              startMutation.mutate(id, {
                onError: (error) =>
                  toast.error("Couldn't start the assessment", {
                    description: error.message,
                  }),
              })
            }
            disabled={startMutation.isPending}
          >
            {startMutation.isPending ? "Starting..." : "Start Assessment"}
          </Button>
        </div>
      </div>
    );
  }

  const questions = assessment.questions || [];
  const currentQuestion = questions[currentQuestionIndex];
  const durationSeconds = Math.max(0, assessment.durationMinutes * 60);
  const attemptStartedAt = new Date(
    attempt.startedAt ?? attempt.createdAt,
  ).getTime();
  const startedAt = Number.isFinite(attemptStartedAt)
    ? attemptStartedAt
    : clockNow;
  const elapsedSeconds = Math.max(0, Math.floor((clockNow - startedAt) / 1000));
  const remainingSeconds = Math.max(0, durationSeconds - elapsedSeconds);
  const timeLeft = `${String(Math.floor(remainingSeconds / 60)).padStart(2, "0")}:${String(remainingSeconds % 60).padStart(2, "0")}`;
  const progressPercent = Math.round(
    ((currentQuestionIndex + 1) / Math.max(questions.length, 1)) * 100,
  );

  const handleOptionSelect = (questionId: string, option: string) => {
    setAnswersOverride((prev) => ({
      ...(prev ?? attempt?.answers ?? {}),
      [questionId]: option,
    }));
  };

  const handleSubmit = () => {
    if (confirm("Are you sure you want to submit?")) {
      submitMutation.mutate(
        { attemptId: attempt.id, payload: { answers } },
        {
          onSuccess: (result) => {
            toast.success("Assessment submitted", {
              description:
                typeof result.percentage === "number"
                  ? `You scored ${result.percentage}%.`
                  : undefined,
            });
            router.push(`/student/assessments?result=${result.id}`);
          },
          onError: (error) =>
            toast.error("Couldn't submit the assessment", {
              description: error.message,
            }),
        },
      );
    }
  };

  return (
    <div className="mx-auto flex min-w-0 flex-col rounded-3xl bg-[#FFFCF9] px-3 py-3 sm:px-5 sm:py-4 lg:h-full lg:min-h-0 lg:px-6 lg:py-4">
      <div className="mb-3 grid min-w-0 shrink-0 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 sm:mb-3 sm:gap-4">
        <Button
          variant="ghost"
          onClick={() => router.push("/student/assessments")}
          className="h-10 px-2 text-slate-700 hover:bg-orange-50 hover:text-orange-700 sm:px-3"
        >
          <ArrowLeft aria-hidden="true" />
          <span className="hidden sm:inline">Exit Assessment</span>
          <span className="sm:hidden">Exit</span>
        </Button>

        <div className="min-w-0 text-center sm:text-left">
          <h1 className="truncate text-base font-bold leading-snug text-slate-900 sm:text-lg lg:text-xl">
            {assessment.title}
          </h1>
          {assessment.description && (
            <p className="mt-0.5 hidden truncate text-sm text-slate-500 sm:block">
              {assessment.description}
            </p>
          )}
        </div>

        <div
          role="timer"
          aria-label={`Time left ${timeLeft}`}
          className="flex shrink-0 items-center gap-1.5 rounded-full border border-orange-100 bg-orange-50 px-2.5 py-2 text-orange-700 sm:gap-2 sm:px-4"
        >
          <Clock aria-hidden="true" className="h-4 w-4" />
          <span className="font-mono text-xs font-semibold tabular-nums sm:hidden">
            {timeLeft}
          </span>
          <span className="hidden flex-col leading-tight sm:flex">
            <span className="text-[10px] font-medium uppercase tracking-wide text-orange-600">
              Time left
            </span>
            <span className="font-mono text-sm font-semibold tabular-nums">
              {timeLeft}
            </span>
          </span>
        </div>
      </div>

      <section className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_12px_35px_-28px_rgba(15,23,42,0.3)] sm:rounded-3xl">
        <div className="shrink-0 px-4 pt-4 sm:px-6 sm:pt-5 lg:px-8">
          <div className="mb-2 flex items-center justify-between gap-4">
            <p className="text-xs font-semibold text-slate-800 sm:text-sm">
              Question {currentQuestionIndex + 1} of {questions.length}
            </p>
            <p className="shrink-0 text-xs font-medium text-slate-500 sm:text-sm">
              {progressPercent}% complete
            </p>
          </div>
          <div
            className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 sm:h-2"
            role="progressbar"
            aria-label="Assessment progress"
            aria-valuemin={0}
            aria-valuemax={questions.length}
            aria-valuenow={Math.min(currentQuestionIndex + 1, questions.length)}
          >
            <div
              className="h-full rounded-full bg-[#F97316] transition-[width] duration-300 ease-out"
              style={{
                width: `${progressPercent}%`,
              }}
            />
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4 pt-4 sm:px-6 sm:pb-5 sm:pt-5 lg:px-8">
          <div className="mb-2 inline-flex rounded-full bg-orange-50 px-3 py-1 text-[11px] font-semibold text-orange-700 sm:text-xs">
            Question {currentQuestionIndex + 1}
          </div>
          <h2 className="mb-4 break-words text-lg font-semibold leading-snug tracking-[-0.02em] text-slate-900 sm:mb-5 sm:text-xl lg:text-2xl">
            {currentQuestion?.questionText}
          </h2>

          <div className="space-y-2" role="group" aria-label="Answer choices">
            {(currentQuestion?.type === "SUBJECTIVE") ? <textarea aria-label="Your written answer" rows={8} className="w-full rounded-xl border border-slate-200 p-4 text-sm focus:border-orange-400 focus:outline-none focus:ring-2 focus:ring-orange-100" placeholder="Write your answer here…" value={answers[currentQuestion.id] ?? ""} onChange={(event) => handleOptionSelect(currentQuestion.id, event.target.value)} /> : (currentQuestion?.type === "TRUE_FALSE" ? ["True", "False"] : currentQuestion?.options ?? []).map((option, idx) => {
              const selectedValues = (answers[currentQuestion.id] ?? "").split("|").filter(Boolean);
              const isSelected = selectedValues.includes(option);
              return (
                <button
                  key={idx}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => handleOptionSelect(currentQuestion.id, currentQuestion.type === "MULTI_SELECT" ? (isSelected ? selectedValues.filter(value => value !== option).join("|") : [...selectedValues, option].join("|")) : option)}
                  className={`group flex min-h-12 w-full min-w-0 items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-orange-100 sm:gap-4 sm:px-4 sm:py-2.5 ${
                    isSelected
                      ? "border-orange-500 bg-orange-50/70 text-slate-900 shadow-[0_0_0_1px_rgba(249,115,22,0.12)]"
                      : "border-slate-200 bg-white text-slate-800 hover:border-orange-300 hover:bg-orange-50/30"
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-sm font-semibold transition-colors ${
                      isSelected
                        ? "bg-orange-100 text-orange-700"
                        : "bg-slate-50 text-slate-500 group-hover:bg-orange-50 group-hover:text-orange-700"
                    }`}
                  >
                    {String.fromCharCode(65 + idx)}
                  </span>
                  <span className="min-w-0 flex-1 break-words text-sm font-medium leading-snug sm:text-base">
                    {option}
                  </span>
                  <span
                    aria-hidden="true"
                    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-colors ${
                      isSelected
                        ? "border-orange-600 bg-orange-600 text-white"
                        : "border-slate-300 bg-white group-hover:border-orange-300"
                    }`}
                  >
                    {isSelected && <Check className="h-3 w-3" strokeWidth={3} />}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <footer className="grid shrink-0 grid-cols-2 items-center gap-x-3 gap-y-2 border-t border-slate-200 px-4 py-3 sm:grid-cols-[1fr_auto_1fr] sm:px-6 sm:py-3 lg:px-8">
          <Button
            variant="outline"
            onClick={() => setCurrentQuestionIndex((p) => Math.max(0, p - 1))}
            disabled={currentQuestionIndex === 0}
            className="h-10 w-full border-slate-200 bg-white px-3 text-slate-700 hover:border-slate-300 hover:bg-slate-50 sm:w-36"
          >
            <ArrowLeft aria-hidden="true" />
            Previous
          </Button>

          <p className="order-3 col-span-2 flex items-center justify-center gap-2 text-center text-xs font-medium text-slate-500 sm:order-none sm:col-span-1 sm:text-sm">
            <Info aria-hidden="true" className="h-4 w-4 shrink-0 text-slate-400" />
            {currentQuestion && answers[currentQuestion.id]
              ? "Your answer is saved"
              : "Select one option to continue"}
          </p>

          {currentQuestionIndex === questions.length - 1 ? (
            <Button
              onClick={handleSubmit}
              disabled={submitMutation.isPending}
              className="h-10 w-full px-3 sm:w-44"
            >
              {submitMutation.isPending ? "Submitting..." : "Submit Assessment"}
            </Button>
          ) : (
            <Button
              onClick={() =>
                setCurrentQuestionIndex((p) =>
                  Math.min(questions.length - 1, p + 1),
                )
              }
              className="h-10 w-full px-3 sm:w-36"
            >
              Next
              <ArrowRight aria-hidden="true" />
            </Button>
          )}
        </footer>
      </section>
    </div>
  );
}
