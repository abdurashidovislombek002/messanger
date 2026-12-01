import { useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { markConversationRead } from "../lib/api";
import { queryKeys } from "../lib/queryClient";
import { on } from "../lib/socket";
import { patchMessage, type MessageCache } from "../lib/utils";
import { useAuthStore } from "../store/auth";
import { useUiStore } from "../store/ui";
import type { ConversationDto } from "../types/api";
import { applyIncomingMessage, applyMessageStatus } from "./useMessages";
import { patchConversationPresence } from "./useConversations";

const TYPING_TTL_MS = 4500;

export function useRealtime(): void {
  const client = useQueryClient();
  const activeConversationId = useUiStore((state) => state.activeConversationId);
  const activeRef = useRef<string | null>(activeConversationId);

  useEffect(() => {
    activeRef.current = activeConversationId;
  }, [activeConversationId]);

  useEffect(() => {
    const setTyping = useUiStore.getState().setTyping;
    const typingTimers = new Map<string, number>();

    const scheduleTypingStop = (conversationId: string) => {
      const existing = typingTimers.get(conversationId);
      if (existing) window.clearTimeout(existing);
      const timer = window.setTimeout(() => {
        typingTimers.delete(conversationId);
        setTyping(conversationId, false);
      }, TYPING_TTL_MS);
      typingTimers.set(conversationId, timer);
    };

    const clearTyping = (conversationId: string) => {
      const existing = typingTimers.get(conversationId);
      if (existing) window.clearTimeout(existing);
      typingTimers.delete(conversationId);
    };

    const unsubscribers = [
      on("message:new", (message) => {
        applyIncomingMessage(client, message);
        const me = useAuthStore.getState().user?.id;
        if (message.conversationId === activeRef.current && message.senderId !== me) {
          client.setQueryData<ConversationDto[]>(queryKeys.conversations, (list) =>
            list?.map((conversation) =>
              conversation.id === message.conversationId
                ? { ...conversation, unreadCount: 0 }
                : conversation
            )
          );
          void markConversationRead(message.conversationId)
            .then(() => {
              applyMessageStatus(client, message.conversationId, message.id, "READ");
              void client.invalidateQueries({ queryKey: queryKeys.conversations });
            })
            .catch(() => undefined);
        }
      }),
      on("message:status", ({ messageId, status }) => {
        client.setQueriesData<MessageCache>({ queryKey: ["messages"] }, (data) =>
          patchMessage(data, messageId, { status })
        );
      }),
      on("presence:update", ({ userId, online }) => {
        patchConversationPresence(client, userId, online);
      }),
      on("typing:update", ({ conversationId, isTyping }) => {
        setTyping(conversationId, isTyping);
        if (isTyping) scheduleTypingStop(conversationId);
        else clearTyping(conversationId);
      })
    ];

    return () => {
      typingTimers.forEach((timer) => window.clearTimeout(timer));
      typingTimers.clear();
      unsubscribers.forEach((unsubscribe) => unsubscribe());
    };
  }, [client]);
}
