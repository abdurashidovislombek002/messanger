import { useCallback, useMemo } from "react";
import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  getMessages,
  sendAttachmentMessage,
  sendTextMessage,
  sendVideoNote,
  sendVoiceNote,
  type MediaUpload
} from "../lib/api";
import { queryKeys } from "../lib/queryClient";
import { useAuthStore } from "../store/auth";
import { useUiStore } from "../store/ui";
import type { MessageDto, MessageStatus } from "../types/api";
import {
  clientId,
  patchMessage,
  removeMessage,
  upsertMessage,
  type MessageCache
} from "../lib/utils";

export function applyIncomingMessage(
  client: ReturnType<typeof useQueryClient>,
  message: MessageDto
): void {
  const key = queryKeys.messages(message.conversationId);
  const existing = client.getQueryData<MessageCache>(key);
  if (existing) {
    client.setQueryData<MessageCache>(key, (data) => upsertMessage(data, message));
  } else {
    // Do not fabricate a page for chats that were never opened; a real fetch
    // is needed so older history is not lost.
    void client.invalidateQueries({ queryKey: key });
  }
  void client.invalidateQueries({ queryKey: queryKeys.conversations });
}

export function applyMessageStatus(
  client: ReturnType<typeof useQueryClient>,
  conversationId: string,
  messageId: string,
  status: MessageStatus
): void {
  client.setQueryData<MessageCache>(queryKeys.messages(conversationId), (data) =>
    patchMessage(data, messageId, { status })
  );
}

export type MediaSendInput = Omit<MediaUpload, "conversationId">;

export type AttachmentSendInput = {
  mediaIds: string[];
  caption?: string;
  clientId: string;
};

export function useMessages(conversationId: string | null) {
  const client = useQueryClient();
  const showToast = useUiStore((state) => state.showToast);

  const messagesQuery = useInfiniteQuery({
    queryKey: queryKeys.messages(conversationId ?? "none"),
    queryFn: ({ pageParam }) => getMessages(conversationId!, pageParam ?? null, 30),
    initialPageParam: null as string | null,
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    enabled: Boolean(conversationId)
  });

  const messages = useMemo(
    () =>
      (messagesQuery.data?.pages ?? [])
        .slice()
        .reverse()
        .flatMap((page) => page.items.slice().reverse()),
    [messagesQuery.data]
  );

  const textMutation = useMutation({
    mutationFn: (input: { conversationId: string; text: string; clientId: string }) =>
      sendTextMessage(input),
    onMutate: (input) => {
      const key = queryKeys.messages(input.conversationId);
      const optimistic: MessageDto = {
        id: `optimistic-${input.clientId}`,
        conversationId: input.conversationId,
        senderId: useAuthStore.getState().user?.id ?? "",
        type: "TEXT",
        text: input.text,
        clientId: input.clientId,
        status: "SENT",
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };
      client.setQueryData<MessageCache>(key, (data) => upsertMessage(data, optimistic));
      return { key, optimisticId: optimistic.id, clientRequestId: input.clientId };
    },
    onSuccess: (message, _input, context) => {
      client.setQueryData<MessageCache>(context.key, (data) => upsertMessage(data, message));
      void client.invalidateQueries({ queryKey: queryKeys.conversations });
    },
    onError: (error, _input, context) => {
      if (context) {
        client.setQueryData<MessageCache>(context.key, (data) =>
          removeMessage(data, context.optimisticId)
        );
      }
      showToast(error instanceof Error ? error.message : "Message not sent");
    }
  });

  const mediaMutation = useMutation({
    mutationFn: (input: MediaUpload & { kind: "voice" | "video" }) =>
      input.kind === "voice" ? sendVoiceNote(input) : sendVideoNote(input),
    onSuccess: (message) => {
      applyIncomingMessage(client, message);
    },
    onError: (error) => {
      showToast(error instanceof Error ? error.message : "Could not send media");
    }
  });

  const attachmentMutation = useMutation({
    mutationFn: (
      input: AttachmentSendInput & {
        conversationId: string;
      }
    ) => sendAttachmentMessage(input),
    onSuccess: (message) => {
      applyIncomingMessage(client, message);
    }
  });

  const sendText = useCallback(
    (text: string) => {
      if (!conversationId || !text.trim()) return;
      textMutation.mutate({
        conversationId,
        text: text.trim(),
        clientId: clientId("text")
      });
    },
    [conversationId, textMutation]
  );

  const sendVoice = useCallback(
    (input: MediaSendInput) => {
      if (!conversationId) return;
      mediaMutation.mutate({ ...input, conversationId, kind: "voice" });
    },
    [conversationId, mediaMutation]
  );

  const sendVideo = useCallback(
    (input: MediaSendInput) => {
      if (!conversationId) return;
      mediaMutation.mutate({ ...input, conversationId, kind: "video" });
    },
    [conversationId, mediaMutation]
  );

  const sendAttachments = useCallback(
    async (input: AttachmentSendInput): Promise<boolean> => {
      if (!conversationId) return false;
      try {
        await attachmentMutation.mutateAsync({ ...input, conversationId });
        return true;
      } catch (error) {
        showToast(error instanceof Error ? error.message : "Could not send attachments");
        return false;
      }
    },
    [attachmentMutation, conversationId, showToast]
  );

  return {
    messages,
    isLoading: messagesQuery.isLoading,
    isFetching: messagesQuery.isFetching,
    isFetchingNextPage: messagesQuery.isFetchingNextPage,
    hasNextPage: messagesQuery.hasNextPage,
    fetchNextPage: messagesQuery.fetchNextPage,
    sendText,
    sendVoice,
    sendVideo,
    sendAttachments,
    isSending: textMutation.isPending || mediaMutation.isPending || attachmentMutation.isPending
  };
}
