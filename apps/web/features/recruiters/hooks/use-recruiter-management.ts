"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";

export type RecruiterStatus = "PENDING_APPROVAL" | "APPROVED" | "REJECTED" | "SUSPENDED";
export type RecruiterManagementItem = {
  id: string; status: RecruiterStatus; fullName: string; workEmail: string; contactPhone: string;
  designation: string; companyName: string; companyWebsite?: string; companyAddress: string;
  verificationDetails?: string; rejectionReason?: string; createdAt: string;
  recruiterId: { id: string; fullName: string; email: string; registeredAt: string };
  company?: { id: string; name: string; status: string };
  approvalHistory: Array<{ action: string; reason?: string; occurredAt: string; actorId?: string }>;
};

const key = ["placement-head", "recruiters"] as const;
export function useRecruiterAccounts(status?: RecruiterStatus) {
  return useQuery({ queryKey: [...key, status ?? "ALL"], queryFn: () => apiClient.get<RecruiterManagementItem[]>("/placement-head/recruiters", { params: status ? { status } : undefined }) });
}
export function useRecruiterAccount(id: string) {
  return useQuery({ queryKey: [...key, id], queryFn: () => apiClient.get<RecruiterManagementItem>(`/placement-head/recruiters/${id}`), enabled: Boolean(id) });
}
export function useRecruiterReviewAction(action: "approve" | "reject" | "suspend") {
  const client = useQueryClient();
  return useMutation({ mutationFn: ({ id, reason }: { id: string; reason?: string }) => apiClient.patch(`/placement-head/recruiters/${id}/${action}`, action === "approve" ? {} : { reason }), onSuccess: () => { void client.invalidateQueries({ queryKey: key }); void client.invalidateQueries({ queryKey: ["notifications"] }); } });
}
