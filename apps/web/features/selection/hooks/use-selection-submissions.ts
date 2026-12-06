"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";

export type SelectionDecision = { applicationId: string; decision: "ADVANCE" | "WAITLIST" | "NOT_SELECTED" | "FINAL_SELECTED"; score?: number; note?: string; studentName?: string; registrationNumber?: string; department?: string; cgpa?: number; graduationYear?: number; readinessScore?: number; assessmentScore?: number };
export type SelectionSubmission = { id: string; driveId: string; companyId: string; recruiterId: string; roundName: string; status: string; decisions: SelectionDecision[]; reviewReason?: string; createdAt: string };

const keys = [["recruiter", "selections"], ["placement-head", "selections"], ["placement", "selections"]] as const;

export function useSelectionSubmissions(audience: "recruiter" | "placement-head" | "placement") {
  return useQuery({ queryKey: keys[audience === "recruiter" ? 0 : audience === "placement-head" ? 1 : 2], queryFn: () => apiClient.get<SelectionSubmission[]>(`/${audience}/selections`) });
}

export function useCreateSelectionSubmission() {
  const client = useQueryClient();
  return useMutation({ mutationFn: (input: { driveId: string; roundName: string; decisions: SelectionDecision[] }) => apiClient.post("/recruiter/selections", input), onSuccess: () => { for (const queryKey of keys) void client.invalidateQueries({ queryKey }); void client.invalidateQueries({ queryKey: ["recruiter", "drives"] }); } });
}

export function useReviewSelectionSubmission() {
  const client = useQueryClient();
  return useMutation({ mutationFn: (input: { id: string; action: "APPROVE" | "RETURN"; reason?: string }) => apiClient.post(`/placement-head/selections/${input.id}/review`, input), onSuccess: () => { for (const queryKey of keys) void client.invalidateQueries({ queryKey }); } });
}

export function useReleaseSelectionSubmission() {
  const client = useQueryClient();
  return useMutation({ mutationFn: (id: string) => apiClient.post(`/placement/selections/${id}/release`), onSuccess: () => { for (const queryKey of keys) void client.invalidateQueries({ queryKey }); void client.invalidateQueries({ queryKey: ["student", "applications"] }); } });
}
