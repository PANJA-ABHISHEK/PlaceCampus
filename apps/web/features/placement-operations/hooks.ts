/* eslint-disable @typescript-eslint/no-explicit-any */
"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";

export function usePlacementOverview() {
  return useQuery({ queryKey: ["placement", "overview"], queryFn: () => apiClient.get<any>("/placement/overview"), refetchInterval: 30_000 });
}
export function usePlacementCompanies(filters: Record<string, string> = {}) {
  return useQuery({ queryKey: ["placement", "companies", filters], queryFn: () => apiClient.get<any>("/placement/companies", { params: filters }) });
}
export function usePlacementInterviews(filters: Record<string, string> = {}) {
  return useQuery({ queryKey: ["placement", "interviews", filters], queryFn: () => apiClient.get<any>("/placement/interviews", { params: filters }) });
}
export function usePlacementOffers(filters: Record<string, string> = {}) {
  return useQuery({ queryKey: ["placement", "offers", filters], queryFn: () => apiClient.get<any>("/placement/offers", { params: filters }) });
}
export function usePlacementAssessmentResults(filters: Record<string, string> = {}) {
  return useQuery({ queryKey: ["placement", "assessment-results", filters], queryFn: () => apiClient.get<any>("/placement/assessment-results", { params: filters }) });
}
export function usePlacementActivity(filters: Record<string, string> = {}) {
  return useQuery({ queryKey: ["placement", "activity-logs", filters], queryFn: () => apiClient.get<any>("/placement/activity-logs", { params: filters }) });
}
export function usePlacementOperationMutation<T = any>(method: "post" | "patch", path: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: any) => method === "post" ? apiClient.post<T>(path, body) : apiClient.patch<T>(path, body),
    onSuccess: () => {
      client.invalidateQueries({ queryKey: ["placement"] });
      client.invalidateQueries({ queryKey: ["placement-applications"] });
    },
  });
}
