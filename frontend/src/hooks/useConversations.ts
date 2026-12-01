import { useCallback } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createConversation, getConversations, markConversationRead } from "../lib/api";
import { queryKeys } from "../lib/queryClient";
import { useAuthStore } from "../store/auth";
import { useUiStore } from "../store/ui";
import type { ConversationDto } from "../types/api";

export function patchConversationPresence(
  client: ReturnType<typeof useQueryClient>,
  userId: string,
  online: boolean
): void {
  client.setQueryData<ConversationDto[]>(queryKeys.conversations, (list) =>
    list?.map((conversation) =>
      conversation.otherUser.id === userId
        ? {
            ...conversation,
            otherUser: { ...conversation.otherUser, isOnline: online }
          }
        : conversation
    )
  );
}

export function useConversations() {
  const client = useQueryClient();
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const setActiveConversation = useUiStore((state) => state.setActiveConversation);
  const showToast = useUiStore((state) => state.showToast);

  const conversationsQuery = useQuery({
    queryKey: queryKeys.conversations,
    queryFn: getConversations,
    enabled: isAuthenticated
  });

  const markRead = useCallback(
    (conversationId: string) => {
      void markConversationRead(conversationId)
        .then(() => {
          client.setQueryData<ConversationDto[]>(queryKeys.conversations, (list) =>
            list?.map((conversation) =>
              conversation.id === conversationId
                ? { ...conversation, unreadCount: 0 }
                : conversation
            )
          );
          void client.invalidateQueries({ queryKey: queryKeys.conversations });
        })
        .catch(() => undefined);
    },
    [client]
  );

  const selectConversation = useCallback(
    (conversationId: string) => {
      setActiveConversation(conversationId);
      markRead(conversationId);
    },
    [markRead, setActiveConversation]
  );

  const createMutation = useMutation({
    mutationFn: createConversation,
    onSuccess: (conversation) => {
      client.setQueryData<ConversationDto[]>(queryKeys.conversations, (list) =>
        list
          ? [conversation, ...list.filter((item) => item.id !== conversation.id)]
          : [conversation]
      );
      void client.invalidateQueries({ queryKey: queryKeys.conversations });
    }
  });

  const startConversation = useCallback(
    async (username: string): Promise<ConversationDto | null> => {
      try {
        const conversation = await createMutation.mutateAsync(username);
        selectConversation(conversation.id);
        return conversation;
      } catch (error) {
        showToast(error instanceof Error ? error.message : "Could not start conversation");
        return null;
      }
    },
    [createMutation, selectConversation, showToast]
  );

  return {
    conversations: conversationsQuery.data ?? [],
    isLoading: conversationsQuery.isLoading,
    isFetching: conversationsQuery.isFetching,
    error: conversationsQuery.error,
    selectConversation,
    startConversation,
    isCreating: createMutation.isPending
  };
}
