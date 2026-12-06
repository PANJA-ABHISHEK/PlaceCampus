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

export interface FacultyAssessmentSubmission {
  summary: { assigned: number; started: number; submitted: number; pendingReview: number; notAttempted: number; passed: number; failed: number; averageScore: number };
  items: { student: FacultyAssessmentTarget; attempt: any | null }[];
}

export interface FacultyAssessmentAnalytics extends Record<string, any> {
  aiGeneratedQuestionCount: number;
  aiQuestionDifficultyDistribution: Record<string, number>;
  aiQuestionTypeDistribution: Record<string, number>;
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
  return useMutation({ mutationFn: (input: unknown) => apiClient.post<any>("/faculty/assessments/generate-questions", input) });
}

export function useRegenerateAssessmentQuestion() {
  return useMutation({ mutationFn: (input: unknown) => apiClient.post<any>("/faculty/assessments/regenerate-question", input) });
}

export function usePublishFacultyAssessment() {
  return useAssessmentMutation(({ id, selectedStudentIds }: { id: string; selectedStudentIds?: string[] }) => apiClient.post<Assessment>(`/faculty/assessments/${id}/publish`, { selectedStudentIds }));
}

export function useEvaluateFacultyAttempt() {
  return useAssessmentMutation(({ attemptId, subjectiveMarks, feedback }: { attemptId: string; subjectiveMarks: { questionId: string; marks: number }[]; feedback?: string }) => apiClient.post(`/faculty/assessments/attempts/${attemptId}/evaluate`, { subjectiveMarks, feedback }));
}

export function usePublishFacultyResults() {
  return useAssessmentMutation((id: string) => apiClient.post(`/faculty/assessments/${id}/results/publish`));
}
