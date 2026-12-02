import { useEffect, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import {
  StudentProfile,
  UpdateStudentProfileDto,
} from "@placecampus/shared-types";

const PROFILE_QUERY_KEY = ["student", "profile"];
const PROFILE_PICTURE_QUERY_KEY = ["student", "profile-picture"] as const;

export function useStudentProfile(enabled = true) {
  return useQuery({
    queryKey: PROFILE_QUERY_KEY,
    queryFn: async () => {
      const response = await apiClient.get<{
        success: boolean;
        data: StudentProfile;
      }>("/students/me/profile");
      return response.data;
    },
    enabled,
  });
}

export function useUpdateStudentProfile() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (data: UpdateStudentProfileDto) => {
      const response = await apiClient.patch<{
        success: boolean;
        data: StudentProfile;
      }>("/students/me/profile", data);
      return response.data;
    },
    onSuccess: (data) => {
      queryClient.setQueryData(PROFILE_QUERY_KEY, data);
    },
  });
}

export function useStudentProfilePicture(enabled: boolean) {
  const picture = useQuery<Blob | null>({
    queryKey: PROFILE_PICTURE_QUERY_KEY,
    queryFn: () => apiClient.get<Blob>("/students/me/profile/photo", { responseType: "blob" }),
    enabled,
    staleTime: Number.POSITIVE_INFINITY,
    refetchOnWindowFocus: false,
  });
  const [objectUrl, setObjectUrl] = useState<{ blob: Blob; url: string } | null>(null);

  useEffect(() => {
    if (!(picture.data instanceof Blob)) return;
    const objectUrl = URL.createObjectURL(picture.data);
    const timer = window.setTimeout(() => setObjectUrl({ blob: picture.data as Blob, url: objectUrl }), 0);
    return () => {
      window.clearTimeout(timer);
      URL.revokeObjectURL(objectUrl);
    };
  }, [picture.data]);

  const src = picture.data instanceof Blob && objectUrl?.blob === picture.data ? objectUrl.url : null;
  return { src, isLoading: picture.isLoading, error: picture.error };
}

export function useUploadStudentProfilePicture() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (file: File) => {
      const data = new FormData();
      data.append("file", file);
      const response = await apiClient.upload<{ success: boolean; data: StudentProfile }>(
        "/students/me/profile/photo",
        data,
      );
      return response.data;
    },
    onSuccess: (profile) => {
      queryClient.setQueryData(PROFILE_QUERY_KEY, profile);
      if (profile.profilePictureKey) {
        void queryClient.invalidateQueries({ queryKey: PROFILE_PICTURE_QUERY_KEY });
      } else {
        queryClient.setQueryData(PROFILE_PICTURE_QUERY_KEY, null);
      }
    },
  });
}

export function useRemoveStudentProfilePicture() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const response = await apiClient.delete<{ success: boolean; data: StudentProfile }>(
        "/students/me/profile/photo",
      );
      return response.data;
    },
    onSuccess: (profile) => {
      queryClient.setQueryData(PROFILE_QUERY_KEY, profile);
      queryClient.setQueryData(PROFILE_PICTURE_QUERY_KEY, null);
    },
  });
}
