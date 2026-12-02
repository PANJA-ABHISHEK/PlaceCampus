'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/lib/api-client';

export interface MessageConversation {
  id: string;
  counterpartId: string;
  counterpartName: string;
  counterpartEmail: string;
  lastMessageAt: string | null;
  lastMessagePreview: string;
  unreadCount: number;
}

export interface DirectMessage {
  id: string;
  senderId: string;
  recipientId: string;
  body: string;
  createdAt: string;
  readAt: string | null;
}

export const conversationsKey = ['messages', 'conversations'] as const;
export const unreadMessagesKey = ['messages', 'unread-count'] as const;

export function useMessageConversations(enabled = true) {
  return useQuery({
    queryKey: conversationsKey,
    queryFn: () => apiClient.get<MessageConversation[]>('/messages/conversations'),
    enabled,
    refetchInterval: 2500,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
  });
}

export function useConversationMessages(conversationId: string | null) {
  return useQuery({
    queryKey: ['messages', 'history', conversationId],
    queryFn: () =>
      apiClient.get<DirectMessage[]>(`/messages/conversations/${conversationId}/messages`),
    enabled: Boolean(conversationId),
    refetchInterval: conversationId ? 2000 : false,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
  });
}

export function useSendMessage(conversationId: string | null) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: string) =>
      apiClient.post<DirectMessage>(`/messages/conversations/${conversationId}/messages`, { body }),
    onSuccess: async () => {
      await Promise.all([
        client.invalidateQueries({ queryKey: conversationsKey }),
        client.invalidateQueries({ queryKey: ['messages', 'history', conversationId] }),
        client.invalidateQueries({ queryKey: unreadMessagesKey }),
      ]);
    },
  });
}

export function useMarkConversationRead() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiClient.patch(`/messages/conversations/${id}/read`),
    onSuccess: async (_result, id) => {
      await Promise.all([
        client.invalidateQueries({ queryKey: conversationsKey }),
        client.invalidateQueries({ queryKey: ['messages', 'history', id] }),
        client.invalidateQueries({ queryKey: unreadMessagesKey }),
      ]);
    },
  });
}

export function useUnreadMessages(enabled = true) {
  return useQuery({
    queryKey: unreadMessagesKey,
    queryFn: () => apiClient.get<{ unreadCount: number }>('/messages/unread-count'),
    enabled,
    refetchInterval: 5000,
    refetchIntervalInBackground: false,
  });
}
