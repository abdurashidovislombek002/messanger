import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { markConversationRead } from "../lib/api";
import { queryKeys } from "../lib/queryClient";
import { on, socketConnected } from "../lib/socket";
import { useUiStore } from "../store/ui";

export interface ConnectionStatus {
  online: boolean;
  connected: boolean;
}

export function useConnectionStatus(): ConnectionStatus {
  const client = useQueryClient();
  const [online, setOnline] = useState(() =>
    typeof navigator === "undefined" ? true : navigator.onLine
  );
  const [connected, setConnected] = useState(() => socketConnected());

  useEffect(() => {
    const handleOnline = () => setOnline(true);
    const handleOffline = () => setOnline(false);
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  useEffect(() => {
    const resync = () => {
      setConnected(true);
      void client.invalidateQueries({ queryKey: queryKeys.conversations });
      void client.invalidateQueries({ queryKey: ["messages"] });
      const activeId = useUiStore.getState().activeConversationId;
      if (activeId) void markConversationRead(activeId).catch(() => undefined);
    };
    const unsubscribers = [on("connect", resync), on("disconnect", () => setConnected(false))];
    setConnected(socketConnected());
    return () => unsubscribers.forEach((unsubscribe) => unsubscribe());
  }, [client]);

  return { online, connected };
}
