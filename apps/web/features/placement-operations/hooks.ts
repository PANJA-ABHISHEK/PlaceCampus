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
export type PlacementCompanyDetails = {
  id: string; name: string; industry?: string; size?: string; location?: string; website?: string; description?: string; status: string;
  contactName?: string; contactEmail?: string; contactPhone?: string;
  hrContacts?: Array<{ name: string; email: string; phone?: string; title?: string }>;
  recruiters?: Array<{ id: string; fullName: string; email: string; status?: string; accountStatus?: string }>;
  drives?: Array<{ id: string; roleTitle: string; location?: string; package?: string; status: string }>;
  activity?: Array<{ id: string; action: string; resourceType: string; actor: string; createdAt: string; driveId?: string }>;
};
export function usePlacementCompany(id: string) {
  return useQuery({ queryKey: ["placement", "companies", id], queryFn: () => apiClient.get<PlacementCompanyDetails>(`/placement/companies/${id}`), enabled: Boolean(id) });
}
export function usePlacementInterviews(filters: Record<string, string> = {}) {
  return useQuery({ queryKey: ["placement", "interviews", filters], queryFn: () => apiClient.get<any>("/placement/interviews", { params: filters }) });
}
export function usePlacementInterviewSummary() {
  return useQuery({ queryKey: ["placement", "interviews", "summary"], queryFn: () => apiClient.get<{ upcoming: number; today: number; rescheduled: number; cancelled: number }>("/placement/interviews/summary") });
}
export function useStudentPlacementInterviews() {
  return useQuery({ queryKey: ["student", "placement-interviews"], queryFn: () => apiClient.get<any[]>("/student/placement-interviews"), refetchInterval: 30_000 });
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
