import { useCallback, useEffect, useRef, useState } from "react";
import { uploadAttachment } from "../lib/api";
import { clientId } from "../lib/utils";

export type PendingAttachmentStatus = "uploading" | "uploaded" | "error";

export interface PendingAttachment {
  id: string;
  file: File;
  previewUrl?: string;
  status: PendingAttachmentStatus;
  progress: number;
  mediaId?: string;
  error?: string;
}

interface Options {
  conversationId: string;
  maxAttachments: number;
  maxImageBytes: number;
  maxVideoBytes: number;
  maxFileBytes: number;
}

export function useAttachmentUploads({
  conversationId,
  maxAttachments,
  maxImageBytes,
  maxVideoBytes,
  maxFileBytes
}: Options) {
  const [items, setItems] = useState<PendingAttachment[]>([]);
  const [error, setError] = useState<string | null>(null);
  const itemsRef = useRef<PendingAttachment[]>([]);
  const controllersRef = useRef(new Map<string, AbortController>());
  const previousConversationRef = useRef(conversationId);

  const commit = useCallback((updater: (current: PendingAttachment[]) => PendingAttachment[]) => {
    setItems((current) => {
      const next = updater(current);
      itemsRef.current = next;
      return next;
    });
  }, []);

  const updateItem = useCallback(
    (id: string, patch: Partial<PendingAttachment>) => {
      commit((current) => current.map((item) => (item.id === id ? { ...item, ...patch } : item)));
    },
    [commit]
  );

  const revoke = useCallback((item: PendingAttachment) => {
    if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
  }, []);

  const startUpload = useCallback(
    (item: PendingAttachment) => {
      controllersRef.current.get(item.id)?.abort();
      const controller = new AbortController();
      controllersRef.current.set(item.id, controller);
      updateItem(item.id, { status: "uploading", progress: 0, error: undefined });
      void uploadAttachment({
        conversationId,
        file: item.file,
        filename: item.file.name || "file",
        signal: controller.signal,
        onProgress: (progress) => updateItem(item.id, { progress })
      })
        .then((media) => {
          controllersRef.current.delete(item.id);
          updateItem(item.id, {
            status: "uploaded",
            progress: 100,
            mediaId: media.id,
            error: undefined
          });
        })
        .catch((uploadError: unknown) => {
          controllersRef.current.delete(item.id);
          if (controller.signal.aborted) return;
          updateItem(item.id, {
            status: "error",
            error: uploadError instanceof Error ? uploadError.message : "Upload failed. Try again."
          });
        });
    },
    [conversationId, updateItem]
  );

  const addFiles = useCallback(
    (files: FileList | File[]) => {
      const selected = Array.from(files);
      if (selected.length === 0) return;
      setError(null);
      const available = Math.max(0, maxAttachments - itemsRef.current.length);
      if (available === 0) {
        setError(`You can attach at most ${maxAttachments} files`);
        return;
      }

      const accepted: PendingAttachment[] = [];
      let rejection: string | null = null;
      for (const file of selected.slice(0, available)) {
        const maxBytes = file.type.startsWith("image/")
          ? maxImageBytes
          : file.type.startsWith("video/")
            ? maxVideoBytes
            : maxFileBytes;
        if (file.size > maxBytes) {
          rejection = `${file.name} is too large`;
          continue;
        }
        accepted.push({
          id: clientId("upload"),
          file,
          previewUrl: file.type.startsWith("image/") ? URL.createObjectURL(file) : undefined,
          status: "uploading",
          progress: 0
        });
      }

      if (selected.length > available) {
        rejection = `Only ${available} more attachment${available === 1 ? "" : "s"} allowed`;
      }
      if (accepted.length > 0) commit((current) => [...current, ...accepted]);
      accepted.forEach(startUpload);
      if (rejection) setError(rejection);
    },
    [commit, maxAttachments, maxFileBytes, maxImageBytes, maxVideoBytes, startUpload]
  );

  const remove = useCallback(
    (id: string) => {
      controllersRef.current.get(id)?.abort();
      controllersRef.current.delete(id);
      const item = itemsRef.current.find((entry) => entry.id === id);
      if (item) revoke(item);
      commit((current) => current.filter((entry) => entry.id !== id));
    },
    [commit, revoke]
  );

  const retry = useCallback(
    (id: string) => {
      const item = itemsRef.current.find((entry) => entry.id === id);
      if (item) startUpload(item);
    },
    [startUpload]
  );

  const clear = useCallback(() => {
    for (const controller of controllersRef.current.values()) controller.abort();
    controllersRef.current.clear();
    itemsRef.current.forEach(revoke);
    itemsRef.current = [];
    setItems([]);
    setError(null);
  }, [revoke]);

  useEffect(() => {
    if (previousConversationRef.current === conversationId) return;
    previousConversationRef.current = conversationId;
    clear();
  }, [conversationId, clear]);

  useEffect(() => {
    const controllers = controllersRef.current;
    return () => {
      for (const controller of controllers.values()) controller.abort();
      controllers.clear();
      itemsRef.current.forEach(revoke);
    };
  }, [revoke]);

  return {
    items,
    error,
    setError,
    addFiles,
    remove,
    retry,
    clear,
    canSend: items.length > 0 && items.every((item) => item.status === "uploaded"),
    isUploading: items.some((item) => item.status === "uploading")
  };
}
