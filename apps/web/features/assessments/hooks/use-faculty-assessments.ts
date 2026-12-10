"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import type { Assessment } from "@placecampus/shared-types";

export interface FacultyAssessmentTarget {
  id: string;
  name: string;
  email: string;
  registrationNumber: string;
  department: string;
  program: string;
  batch: string;
  graduationYear: number | null;
  semester?: number | null;
}

export interface FacultyAssessmentQuestionResult {
  questionId: string; questionText: string; questionType: string; responseKind?: string; options: string[]; marks: number; answer: string;
  correctAnswer?: string; correctAnswers: string[]; expectedAnswer?: string; rubric: string[]; explanation?: string;
  marksAwarded: number | null; feedback: string; correct: boolean | null; evaluationStatus: string;
}
export interface FacultyAssessmentAttempt {
  id: string; status: string; evaluationStatus?: string; attemptNumber?: number; score?: number; percentage?: number; passed?: boolean;
  durationSeconds?: number; submittedAt?: string; facultyFeedback?: string; questions?: FacultyAssessmentQuestionResult[];
  attemptHistory?: { id: string; status: string; attemptNumber?: number; submittedAt?: string; score?: number; questions?: Pick<FacultyAssessmentQuestionResult, "questionId" | "questionText" | "questionType" | "answer" | "correctAnswer" | "correctAnswers" | "marks" | "marksAwarded" | "feedback" | "correct">[] }[];
}
export interface FacultyAssessmentSubmission {
  summary: { assigned: number; started: number; submitted: number; pendingReview: number; notAttempted: number; passed: number; failed: number; averageScore: number };
  items: { student: FacultyAssessmentTarget; attempt: FacultyAssessmentAttempt | null }[];
}

export interface FacultyAssessmentAnalytics {
  totalAssessments: number; publishedAssessments: number; totalAssignedStudents: number; submissions: number; submissionRate: number;
  averageScore: number; highestScore: number; lowestScore: number; passPercentage: number;
  aiGeneratedQuestionCount: number;
  aiQuestionDifficultyDistribution: Record<string, number>;
  aiQuestionTypeDistribution: Record<string, number>;
}

export interface FacultySubmissionList {
  items: { id: string; student: FacultyAssessmentTarget; status: string; submittedAt?: string; assessment: { id: string; title: string; courseTitle: string; totalQuestions: number; totalMarks: number }; score: number | null; percentage: number | null; durationSeconds: number | null }[];
  total: number; page: number; limit: number; totalSubmissions: number; pendingEvaluation: number; evaluated: number;
}

export const FACULTY_ASSESSMENTS_KEY = ["faculty", "assessments"] as const;

export function useFacultyAssessments() {
  return useQuery({ queryKey: FACULTY_ASSESSMENTS_KEY, queryFn: () => apiClient.get<Assessment[]>("/faculty/assessments") });
}

export function useFacultyAssessmentTargets() {
  return useQuery({ queryKey: [...FACULTY_ASSESSMENTS_KEY, "targets"], queryFn: () => apiClient.get<FacultyAssessmentTarget[]>("/faculty/assessments/targets") });
}

export function useFacultyAssessment(id: string) {
  return useQuery({ queryKey: [...FACULTY_ASSESSMENTS_KEY, id], queryFn: () => apiClient.get<Assessment>(`/faculty/assessments/${id}`), enabled: Boolean(id) });
}

export function useFacultyAssessmentSubmissions(id: string) {
  return useQuery({ queryKey: [...FACULTY_ASSESSMENTS_KEY, id, "submissions"], queryFn: () => apiClient.get<FacultyAssessmentSubmission>(`/faculty/assessments/${id}/submissions`), enabled: Boolean(id) });
}

export function useFacultyAssessmentAnalytics() {
  return useQuery({ queryKey: [...FACULTY_ASSESSMENTS_KEY, "analytics"], queryFn: () => apiClient.get<FacultyAssessmentAnalytics>("/faculty/assessments/analytics") });
}

export function useFacultySubmissionList(filters: { search?: string; assessmentId?: string; course?: string; department?: string; semester?: string; status?: string; sort?: string }) {
  return useQuery({ queryKey: [...FACULTY_ASSESSMENTS_KEY, "submission-list", filters], queryFn: () => apiClient.get<FacultySubmissionList>("/faculty/assessment-submissions", { params: Object.fromEntries(Object.entries({ ...filters, limit: "100" }).filter(([, value]) => Boolean(value))) as Record<string, string> }) });
}

function useAssessmentMutation<TInput, TOutput>(run: (input: TInput) => Promise<TOutput>) {
  const client = useQueryClient();
  return useMutation({ mutationFn: run, onSuccess: () => {
    void client.invalidateQueries({ queryKey: FACULTY_ASSESSMENTS_KEY });
    void client.invalidateQueries({ queryKey: ["assessments"] });
    void client.invalidateQueries({ queryKey: ["notifications"] });
  } });
}

export function useSaveFacultyAssessmentDraft() {
  return useAssessmentMutation(({ id, input }: { id?: string; input: unknown }) => id
    ? apiClient.put<Assessment>(`/faculty/assessments/${id}`, input)
    : apiClient.post<Assessment>("/faculty/assessments", input));
}

export function useGenerateAssessmentQuestions() {
  return useMutation({ mutationFn: (input: unknown) => apiClient.post<unknown>("/faculty/assessments/generate-questions", input) });
}

export function useRegenerateAssessmentQuestion() {
  return useMutation({ mutationFn: (input: unknown) => apiClient.post<unknown>("/faculty/assessments/regenerate-question", input) });
}

export function usePublishFacultyAssessment() {
  return useAssessmentMutation(({ id, selectedStudentIds }: { id: string; selectedStudentIds?: string[] }) => apiClient.post<Assessment>(`/faculty/assessments/${id}/publish`, { selectedStudentIds }));
}

export function useEvaluateFacultyAttempt() {
  return useAssessmentMutation(({ attemptId, subjectiveMarks, questionFeedback, feedback }: { attemptId: string; subjectiveMarks: { questionId: string; marks: number }[]; questionFeedback?: Record<string, string>; feedback?: string }) => apiClient.post(`/faculty/assessments/attempts/${attemptId}/evaluate`, { subjectiveMarks, questionFeedback, feedback }));
}

export function usePublishFacultyResults() {
  return useAssessmentMutation((id: string) => apiClient.post(`/faculty/assessments/${id}/results/publish`));
}
