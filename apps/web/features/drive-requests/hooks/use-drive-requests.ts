"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import type { DriveRequest, DriveRequestStatus } from "@placecampus/shared-types";

export type CreateDriveRequestInput = Omit<DriveRequest, "id" | "requestCode" | "recruiterId" | "status" | "documents" | "messages" | "internalComments" | "createdAt" | "updatedAt" | "placementDriveId">;

const recruiterKey = ["recruiter", "drive-requests"] as const;
const headKey = ["placement-head", "drive-requests"] as const;

export function useRecruiterDriveRequests() {
  return useQuery({ queryKey: recruiterKey, queryFn: () => apiClient.get<DriveRequest[]>("/recruiter/drive-requests") });
}

export function usePlacementHeadDriveRequests(status?: DriveRequestStatus) {
  return useQuery({ queryKey: [...headKey, status ?? "ALL"], queryFn: () => apiClient.get<DriveRequest[]>("/placement-head/requests", { params: status ? { status } : undefined }) });
}

export function usePlacementOfficerCorrectionRequests() {
  return useQuery({ queryKey: ["placement", "drive-correction-requests"], queryFn: () => apiClient.get<DriveRequest[]>("/placement/officer/drive-requests") });
}

export function useRecruiterDriveRequest(id: string) {
  return useQuery({ queryKey: [...recruiterKey, id], queryFn: () => apiClient.get<DriveRequest>(`/recruiter/drive-requests/${id}`), enabled: Boolean(id) });
}

export function usePlacementHeadDriveRequest(id: string) {
  return useQuery({ queryKey: [...headKey, id], queryFn: () => apiClient.get<DriveRequest>(`/placement-head/requests/${id}`), enabled: Boolean(id) });
}

function useRequestAction<TInput, TOutput = unknown>(run: (input: TInput) => Promise<TOutput>) {
  const client = useQueryClient();
  return useMutation({ mutationFn: run, onSuccess: () => {
    void client.invalidateQueries({ queryKey: recruiterKey });
    void client.invalidateQueries({ queryKey: headKey });
    void client.invalidateQueries({ queryKey: ["notifications"] });
    void client.invalidateQueries({ queryKey: ["placement", "drives"] });
    void client.invalidateQueries({ queryKey: ["student", "drives"] });
    void client.invalidateQueries({ queryKey: ["analytics"] });
  } });
}

export function useCreateDriveRequest() {
  return useRequestAction((input: CreateDriveRequestInput) => apiClient.post<DriveRequest>("/recruiter/drive-requests", input));
}

export function useUploadDriveRequestDocument() {
  return useRequestAction(({ id, file }: { id: string; file: File }) => {
    const data = new FormData(); data.append("file", file);
    return apiClient.upload<DriveRequest>(`/recruiter/drive-requests/${id}/documents`, data);
  });
}

export function useReplyToDriveRequest() {
  return useRequestAction(({ id, message }: { id: string; message: string }) => apiClient.post(`/recruiter/drive-requests/${id}/clarifications`, { message }));
}

export function useResubmitDriveRequest() {
  return useRequestAction(({ id, input }: { id: string; input: unknown }) => apiClient.post(`/recruiter/drive-requests/${id}/resubmit`, input));
}

export function useHeadDriveRequestAction(action: "approve" | "reject" | "clarify" | "comment") {
  return useRequestAction(({ id, message }: { id: string; message?: string }) => {
    const endpoint = action === "clarify" ? "clarifications" : action === "comment" ? "comments" : action;
    const body = action === "reject" ? { reason: message } : action === "comment" ? { comment: message } : action === "clarify" ? { message } : undefined;
    return apiClient.post(`/placement-head/requests/${id}/${endpoint}`, body);
  });
}

export function usePlacementOfficerDriveCorrection() {
  return useRequestAction(({ id, message }: { id: string; message: string }) => apiClient.post(`/placement/officer/drive-requests/${id}/request-correction`, { message }));
}

export async function downloadDriveRequestDocument(id: string, fileId: string, filename: string, audience: "recruiter" | "placement-head") {
  const url = audience === "recruiter" ? `/recruiter/drive-requests/${id}/documents/${fileId}` : `/placement-head/requests/${id}/documents/${fileId}`;
  const blob = await apiClient.get<Blob>(url, { responseType: "blob" });
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement("a"); anchor.href = objectUrl; anchor.download = filename; anchor.click();
  URL.revokeObjectURL(objectUrl);
}
