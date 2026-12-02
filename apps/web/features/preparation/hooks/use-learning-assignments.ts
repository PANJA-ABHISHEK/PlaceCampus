import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { StudentLearningAssignment } from "@placecampus/shared-types";
import { apiClient } from "@/lib/api-client";

export function useStudentLearningAssignments() {
  return useQuery({
    queryKey: ["student", "learning-assignments"],
    queryFn: () => apiClient.get<StudentLearningAssignment[]>("/student/learning-assignments"),
  });
}

export function useCompleteLearningAssignment() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (assignmentId: string) => apiClient.patch(`/student/learning-assignments/${assignmentId}/complete`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["student", "learning-assignments"] }),
  });
}
