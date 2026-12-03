import { useInfiniteQuery, useMutation, useQuery, useQueryClient, type InfiniteData } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import type { NotificationItem, NotificationListResponse } from "@placecampus/shared-types";

type NotificationFeed = InfiniteData<NotificationListResponse, number>;

export const NOTIFICATION_KEYS = {
  all: ["notifications"] as const,
  list: (filters: Record<string, string>) => [...NOTIFICATION_KEYS.all, "list", filters] as const,
  unread: () => [...NOTIFICATION_KEYS.all, "unread"] as const,
};

export function useNotifications(filters: { page?: number; limit?: number; unread?: boolean; type?: string } = {}) {
  const params = Object.fromEntries(Object.entries(filters).filter(([, value]) => value !== undefined).map(([key, value]) => [key, String(value)]));
  return useQuery({
    queryKey: NOTIFICATION_KEYS.list(params),
    queryFn: () => apiClient.get<NotificationListResponse>("/notifications/me", { params }),
    refetchInterval: 30_000,
    refetchOnWindowFocus: true,
  });
}

/** All of the user's notifications, newest first, 50 per page (the API max). */
export function useNotificationFeed(filters: { unread?: boolean; read?: boolean } = {}) {
  const params = Object.fromEntries(
    Object.entries(filters).map(([key, value]) => [key, String(value)]),
  );
  return useInfiniteQuery({
    queryKey: [...NOTIFICATION_KEYS.all, "feed", params] as const,
    queryFn: ({ pageParam }) =>
      apiClient.get<NotificationListResponse>("/notifications/me", {
        params: { page: String(pageParam), limit: "50", ...params },
      }),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.hasMore ? last.page + 1 : undefined),
    refetchInterval: 30_000,
    refetchOnWindowFocus: true,
  });
}

function updateNotificationCaches(
  queryClient: ReturnType<typeof useQueryClient>,
  id: string,
  update: (item: NotificationItem) => NotificationItem | null,
) {
  queryClient.setQueriesData<NotificationListResponse>({ queryKey: [...NOTIFICATION_KEYS.all, "list"] }, (data) => {
    if (!data) return data;
    const items = data.items.flatMap((item) => {
      if (item.id !== id) return [item];
      const next = update(item);
      return next ? [next] : [];
    });
    return { ...data, items, total: data.total - (items.length < data.items.length ? 1 : 0), hasMore: data.hasMore };
  });
  queryClient.setQueriesData<NotificationFeed>({ queryKey: [...NOTIFICATION_KEYS.all, "feed"] }, (data) => {
    if (!data) return data;
    let removed = false;
    const pages = data.pages.map((page) => ({
      ...page,
      items: page.items.flatMap((item) => {
        if (item.id !== id) return [item];
        const next = update(item);
        if (!next) removed = true;
        return next ? [next] : [];
      }),
      total: page.total - (page.page === 1 && removed ? 1 : 0),
    }));
    return { ...data, pages };
  });
}

function adjustUnreadCount(queryClient: ReturnType<typeof useQueryClient>, delta: number) {
  queryClient.setQueryData<{ count: number }>(NOTIFICATION_KEYS.unread(), (current) => current
    ? { count: Math.max(0, current.count + delta) }
    : current);
}

export function useUnreadNotificationCount() {
  return useQuery({
    queryKey: NOTIFICATION_KEYS.unread(),
    queryFn: () => apiClient.get<{ count: number }>("/notifications/me/unread-count"),
    refetchInterval: 15_000,
    refetchOnWindowFocus: true,
  });
}

export function useMarkNotificationRead() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiClient.patch<NotificationItem>(`/notifications/${id}/read`),
    onMutate: (id) => {
      let wasUnread = false;
      queryClient.getQueriesData<NotificationListResponse>({ queryKey: [...NOTIFICATION_KEYS.all, "list"] }).forEach(([, data]) => {
        if (data?.items.some((item) => item.id === id && !item.readAt)) wasUnread = true;
      });
      queryClient.getQueriesData<NotificationFeed>({ queryKey: [...NOTIFICATION_KEYS.all, "feed"] }).forEach(([, feed]) => {
        if (feed?.pages.some((page) => page.items.some((item) => item.id === id && !item.readAt))) wasUnread = true;
      });
      if (wasUnread) {
        updateNotificationCaches(queryClient, id, (item) => ({ ...item, readAt: new Date().toISOString() }));
        adjustUnreadCount(queryClient, -1);
      }
      return { wasUnread };
    },
    onError: (_error, _id, context) => {
      if (context?.wasUnread) queryClient.invalidateQueries({ queryKey: NOTIFICATION_KEYS.all });
    },
    onSuccess: () => { void queryClient.invalidateQueries({ queryKey: NOTIFICATION_KEYS.all }); },
  });
}

export function useMarkAllNotificationsRead() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => apiClient.patch<{ updated: number }>("/notifications/me/read-all"),
    onMutate: () => {
      updateAllRead(queryClient);
      queryClient.setQueryData<{ count: number }>(NOTIFICATION_KEYS.unread(), { count: 0 });
    },
    onError: () => { void queryClient.invalidateQueries({ queryKey: NOTIFICATION_KEYS.all }); },
    onSuccess: () => { void queryClient.invalidateQueries({ queryKey: NOTIFICATION_KEYS.all }); },
  });
}

function updateAllRead(queryClient: ReturnType<typeof useQueryClient>) {
  queryClient.setQueriesData<NotificationListResponse>({ queryKey: [...NOTIFICATION_KEYS.all, "list"] }, (data) => data
    ? { ...data, items: data.items.map((item) => item.readAt ? item : { ...item, readAt: new Date().toISOString() }) }
    : data);
  queryClient.setQueriesData<NotificationFeed>({ queryKey: [...NOTIFICATION_KEYS.all, "feed"] }, (data) => data
    ? { ...data, pages: data.pages.map((page) => ({ ...page, items: page.items.map((item) => item.readAt ? item : { ...item, readAt: new Date().toISOString() }) })) }
    : data);
}

export function useDeleteNotification() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiClient.delete<{ deleted: boolean }>(`/notifications/${id}`),
    onMutate: (id) => {
      let wasUnread = false;
      queryClient.getQueriesData<NotificationListResponse>({ queryKey: [...NOTIFICATION_KEYS.all, "list"] }).forEach(([, data]) => {
        if (data?.items.some((item) => item.id === id && !item.readAt)) wasUnread = true;
      });
      queryClient.getQueriesData<NotificationFeed>({ queryKey: [...NOTIFICATION_KEYS.all, "feed"] }).forEach(([, feed]) => {
        if (feed?.pages.some((page) => page.items.some((item) => item.id === id && !item.readAt))) wasUnread = true;
      });
      updateNotificationCaches(queryClient, id, () => null);
      if (wasUnread) adjustUnreadCount(queryClient, -1);
      return { wasUnread };
    },
    onError: () => { void queryClient.invalidateQueries({ queryKey: NOTIFICATION_KEYS.all }); },
    onSuccess: () => { void queryClient.invalidateQueries({ queryKey: NOTIFICATION_KEYS.all }); },
  });
}
