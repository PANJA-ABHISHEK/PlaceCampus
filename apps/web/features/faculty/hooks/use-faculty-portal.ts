import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  FacultyDashboard,
  FacultyStudentDetail,
  FacultyStudentSummary,
  StudentLearningAssignment,
} from '@placecampus/shared-types';
import { apiClient } from '@/lib/api-client';
import { FACULTY_KEYS } from './use-faculty-reviews';

export const PORTAL_KEYS = {
  all: ['faculty', 'portal'] as const,
  dashboard: () => [...PORTAL_KEYS.all, 'dashboard'] as const,
  students: () => [...PORTAL_KEYS.all, 'students'] as const,
  student: (id: string) => [...PORTAL_KEYS.all, 'student', id] as const,
};

/** KPIs, review queue, upcoming interviews and assigned students in one call. */
export function useFacultyDashboard() {
  return useQuery({
    queryKey: PORTAL_KEYS.dashboard(),
    queryFn: () => apiClient.get<FacultyDashboard>('/faculty/dashboard'),
    refetchInterval: 30_000,
    refetchOnWindowFocus: true,
  });
}

export function useFacultyStudents() {
  return useQuery({
    queryKey: PORTAL_KEYS.students(),
    queryFn: () => apiClient.get<FacultyStudentSummary[]>('/faculty/students'),
  });
}

export function useFacultyStudent(id: string) {
  return useQuery({
    queryKey: PORTAL_KEYS.student(id),
    queryFn: () => apiClient.get<FacultyStudentDetail>(`/faculty/students/${id}`),
    enabled: !!id,
    retry: false,
  });
}

export function useAddPreparationFeedback(studentId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { planId: string; type: 'FEEDBACK' | 'RECOMMENDATION'; message: string }) =>
      apiClient.post(`/faculty/students/${studentId}/preparation-plans/${input.planId}/feedback`, {
        type: input.type,
        message: input.message,
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: PORTAL_KEYS.student(studentId) }),
  });
}

export function useCreateStudentAssignment(studentId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { title: string; instructions: string; dueDate?: string }) =>
      apiClient.post<StudentLearningAssignment>(
        `/faculty/students/${studentId}/assignments`,
        input,
      ),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: PORTAL_KEYS.student(studentId) });
      queryClient.invalidateQueries({ queryKey: ['faculty', 'assignments'] });
    },
  });
}

export function useFacultyAssignments() {
  return useQuery({
    queryKey: ['faculty', 'assignments'],
    queryFn: () => apiClient.get<StudentLearningAssignment[]>('/faculty/assignments'),
  });
}

type LockResponse = { reviewState: 'ASSIGNED' | 'CLAIMED'; reviewLockExpiresAt?: string };

/** Claim or renew the 30-minute review lock. */
export function useClaimReview() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiClient.post<LockResponse>(`/faculty/reviews/${id}/claim`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: FACULTY_KEYS.lists() });
      queryClient.invalidateQueries({ queryKey: PORTAL_KEYS.dashboard() });
    },
  });
}

export function useReleaseReview() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiClient.post<LockResponse>(`/faculty/reviews/${id}/release`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: FACULTY_KEYS.all });
      queryClient.invalidateQueries({ queryKey: PORTAL_KEYS.dashboard() });
    },
  });
}
