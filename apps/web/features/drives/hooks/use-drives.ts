import {
  useQueries,
  useQuery,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import {
  PlacementDrive,
  CreatePlacementDriveDto,
  UpdatePlacementDriveDto,
  EligibilityResult,
  SkillMatchResult,
} from "@placecampus/shared-types";

// ==========================================
// STUDENT HOOKS
// ==========================================

export function useDrives() {
  return useQuery({
    queryKey: ["student", "drives"],
    queryFn: async () => {
      const res = await apiClient.get<PlacementDrive[]>("/student/drives");
      return res;
    },
  });
}

export function useDrive(id: string) {
  return useQuery({
    queryKey: ["student", "drives", id],
    queryFn: async () => {
      const res = await apiClient.get<PlacementDrive>(`/student/drives/${id}`);
      return res;
    },
    enabled: !!id,
  });
}

export function useDriveEligibility(id: string) {
  return useQuery({
    queryKey: ["student", "drives", id, "eligibility"],
    queryFn: async () => {
      const res = await apiClient.get<EligibilityResult>(
        `/student/drives/${id}/eligibility`,
      );
      return res;
    },
    enabled: !!id,
  });
}

/**
 * Eligibility for many drives at once, using the same cache key as
 * useDriveEligibility so the detail page reuses these results.
 */
export function useDrivesEligibility(ids: string[]) {
  return useQueries({
    queries: ids.map((id) => ({
      queryKey: ["student", "drives", id, "eligibility"],
      queryFn: () =>
        apiClient.get<EligibilityResult>(`/student/drives/${id}/eligibility`),
      staleTime: 60_000,
    })),
  });
}

export function useDriveMatch(id: string) {
  return useQuery({
    queryKey: ["student", "drives", id, "match"],
    queryFn: async () => {
      const res = await apiClient.get<SkillMatchResult>(
        `/student/drives/${id}/match`,
      );
      return res;
    },
    enabled: !!id,
  });
}

// ==========================================
// PLACEMENT OFFICER HOOKS
// ==========================================

export function usePlacementDrives() {
  return useQuery({
    queryKey: ["placement", "drives"],
    queryFn: async () => {
      const res = await apiClient.get<PlacementDrive[]>("/placement/drives");
      return res;
    },
    refetchInterval: 30_000,
  });
}

type EligibleStudentsResponse = {
  students?: Array<{ id: string; eligibility?: { eligible?: boolean } }>;
};

/** Count unique students eligible for at least one published drive. */
export function usePlacementEligibilitySummary(driveIds: string[]) {
  const queries = useQueries({
    queries: driveIds.map((driveId) => ({
      queryKey: ["placement", "eligible-students", driveId],
      queryFn: () => apiClient.get<EligibleStudentsResponse>(`/placement/drives/${driveId}/eligible-students`),
      staleTime: 30_000,
    })),
  });
  const eligibleIds = new Set(
    queries.flatMap((query) =>
      (query.data?.students ?? [])
        .filter((student) => student.eligibility?.eligible)
        .map((student) => String(student.id)),
    ),
  );
  return {
    count: eligibleIds.size,
    isLoading: queries.some((query) => query.isLoading),
    isError: queries.some((query) => query.isError),
  };
}

export function usePlacementDrive(id: string) {
  return useQuery({
    queryKey: ["placement", "drives", id],
    queryFn: async () => {
      const res = await apiClient.get<PlacementDrive>(
        `/placement/drives/${id}`,
      );
      return res;
    },
    enabled: !!id,
  });
}

export function useCreateDrive() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (data: CreatePlacementDriveDto) => {
      const res = await apiClient.post<PlacementDrive>(
        "/placement/drives",
        data,
      );
      return res;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["placement", "drives"] });
    },
  });
}

export function useUpdateDrive() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      data,
    }: {
      id: string;
      data: UpdatePlacementDriveDto;
    }) => {
      const res = await apiClient.patch<PlacementDrive>(
        `/placement/drives/${id}`,
        data,
      );
      return res;
    },
    onSuccess: (_, { id }) => {
      queryClient.invalidateQueries({ queryKey: ["placement", "drives"] });
      queryClient.invalidateQueries({ queryKey: ["placement", "drives", id] });
      queryClient.invalidateQueries({ queryKey: ["placement", "eligible-students"] });
    },
  });
}

export function usePublishDrive() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const res = await apiClient.patch<PlacementDrive>(
        `/placement/drives/${id}/publish`,
      );
      return res;
    },
    onSuccess: (_, id) => {
      queryClient.invalidateQueries({ queryKey: ["placement", "drives"] });
      queryClient.invalidateQueries({ queryKey: ["placement", "drives", id] });
      queryClient.invalidateQueries({ queryKey: ["placement", "eligible-students"] });
      queryClient.invalidateQueries({ queryKey: ["student", "drives"] });
      queryClient.invalidateQueries({ queryKey: ["analytics"] });
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
    },
  });
}

export function useCloseDrive() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const res = await apiClient.patch<PlacementDrive>(
        `/placement/drives/${id}/close`,
      );
      return res;
    },
    onSuccess: (_, id) => {
      queryClient.invalidateQueries({ queryKey: ["placement", "drives"] });
      queryClient.invalidateQueries({ queryKey: ["placement", "drives", id] });
    },
  });
}
