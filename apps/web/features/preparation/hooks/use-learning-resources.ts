import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";

export type LearningCategory = "TUTORIALS_COURSES" | "DSA_PRACTICE" | "SYSTEM_DESIGN" | "CORE_CS" | "APTITUDE" | "PRACTICAL_DEVELOPMENT" | "COMPANY_SPECIFIC";
export type LearningStatus = "SAVED" | "IN_PROGRESS" | "COMPLETED";
export type LearningResource = {
  id: string; slug: string; title: string; category: LearningCategory; skill: string;
  difficulty: "BEGINNER" | "INTERMEDIATE" | "ADVANCED"; estimatedMinutes: number;
  provider: string; description: string; url: string; skillKeywords: string[];
  relevanceScore: number; recommendationReason: string;
  progress: { status: LearningStatus; updatedAt?: string; driveId?: string } | null;
};
export type LearningResourceResponse = {
  items: LearningResource[];
  pagination: { page: number; pageSize: number; total: number; totalPages: number };
  personalization: { target?: { driveId: string; companyName: string; roleTitle: string }; verifiedSkills: string[]; missingSkills: string[]; note: string; explanation: string; explanationSource: "AI_CONTEXTUAL" | "RULE_BASED" };
};

export const LEARNING_RESOURCE_KEY = ["preparation", "learning-resources"] as const;

export function useLearningResources(filters: { q?: string; topic?: string; category?: LearningCategory; difficulty?: string; driveId?: string; page?: number }) {
  const params = new URLSearchParams();
  Object.entries({ ...filters, pageSize: 12 }).forEach(([key, value]) => { if (value) params.set(key, String(value)); });
  return useQuery({
    queryKey: [...LEARNING_RESOURCE_KEY, filters],
    queryFn: () => apiClient.get<LearningResourceResponse>(`/preparation/resources?${params.toString()}`),
  });
}

export function useLearningProgress() {
  return useQuery({
    queryKey: [...LEARNING_RESOURCE_KEY, "progress"],
    queryFn: () => apiClient.get<Array<{ id: string; resource: LearningResource; status: LearningStatus; updatedAt: string; driveId?: string }>>("/preparation/resources/progress"),
  });
}

export function useUpdateLearningProgress() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ slug, status, driveId }: { slug: string; status: LearningStatus; driveId?: string }) =>
      apiClient.patch(`/preparation/resources/${encodeURIComponent(slug)}/progress`, { status, driveId }),
    onSuccess: () => {
      client.invalidateQueries({ queryKey: LEARNING_RESOURCE_KEY });
    },
  });
}
