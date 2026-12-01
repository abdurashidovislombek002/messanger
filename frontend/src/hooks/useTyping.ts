import { useCallback, useEffect, useRef } from "react";
import { emit } from "../lib/socket";

const STOP_DELAY_MS = 1800;

export function useTyping(conversationId: string | null) {
  const timerRef = useRef<number | null>(null);
  const activeRef = useRef(false);

  const stop = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (activeRef.current && conversationId) emit("typing:stop", { conversationId });
    activeRef.current = false;
  }, [conversationId]);

  const start = useCallback(() => {
    if (!conversationId) return;
    if (!activeRef.current) {
      emit("typing:start", { conversationId });
      activeRef.current = true;
    }
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(stop, STOP_DELAY_MS);
  }, [conversationId, stop]);

  const notify = useCallback(
    (value: string) => {
      if (value.trim()) start();
      else stop();
    },
    [start, stop]
  );

  useEffect(() => stop, [stop]);

  return { notify, stop };
}
