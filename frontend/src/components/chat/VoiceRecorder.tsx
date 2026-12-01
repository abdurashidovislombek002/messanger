import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { ArrowLeft, Mic, Send, Trash2 } from "lucide-react";
import { useAudioRecording } from "../../hooks/useRecording";
import type { MediaSendInput } from "../../hooks/useMessages";
import { clientId, cn, extensionForMime, formatDuration } from "../../lib/utils";

type Phase = "idle" | "starting" | "recording" | "locked";

export interface VoiceRecorderProps {
  maxSeconds: number;
  maxBytes: number;
  onSend: (input: MediaSendInput) => void;
  onClose: () => void;
}

const CANCEL_THRESHOLD = 72;
const TAP_LOCK_MS = 320;

export function VoiceRecorder({ maxSeconds, maxBytes, onSend, onClose }: VoiceRecorderProps) {
  const recording = useAudioRecording();
  const [phase, setPhase] = useState<Phase>("idle");
  const [cancelArmed, setCancelArmed] = useState(false);

  const pressedRef = useRef(false);
  const startXRef = useRef(0);
  const startedAtRef = useRef(0);
  const finalizingRef = useRef(false);
  const autoStoppedRef = useRef(false);
  const suppressClickUntilRef = useRef(0);

  const finalize = async (cancel: boolean) => {
    if (finalizingRef.current) return;
    finalizingRef.current = true;
    const result = await recording.stop(cancel);
    if (cancel || !result) {
      onClose();
      return;
    }
    onSend({
      file: result.blob,
      filename: `voice-${Date.now()}.${extensionForMime(result.mimeType)}`,
      duration: result.duration,
      waveform: result.waveform,
      clientId: clientId("voice")
    });
    onClose();
  };

  const begin = async () => {
    setCancelArmed(false);
    autoStoppedRef.current = false;
    finalizingRef.current = false;
    setPhase("starting");
    const ok = await recording.start({ maxSeconds, maxBytes });
    if (!ok) {
      setPhase("idle");
      return;
    }
    startedAtRef.current = Date.now();
    if (!pressedRef.current) {
      // A quick tap releases before the permission prompt resolves; treat the
      // following click as part of the tap and keep the recording locked.
      suppressClickUntilRef.current = Date.now() + 700;
    }
    setPhase(pressedRef.current ? "recording" : "locked");
  };

  const handlePointerDown = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (phase === "locked" || phase === "starting") return;
    event.currentTarget.setPointerCapture?.(event.pointerId);
    pressedRef.current = true;
    startXRef.current = event.clientX;
    if (phase === "idle") void begin();
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (phase !== "recording") return;
    setCancelArmed(event.clientX - startXRef.current < -CANCEL_THRESHOLD);
  };

  const handlePointerUp = () => {
    pressedRef.current = false;
    if (phase !== "recording") return;
    const heldMs = Date.now() - startedAtRef.current;
    if (cancelArmed) {
      void finalize(true);
      return;
    }
    if (heldMs < TAP_LOCK_MS) {
      suppressClickUntilRef.current = Date.now() + 700;
      setPhase("locked");
      return;
    }
    void finalize(false);
  };

  useEffect(() => {
    if (
      (phase === "recording" || phase === "locked") &&
      recording.isRecording &&
      recording.elapsed >= maxSeconds &&
      !autoStoppedRef.current
    ) {
      autoStoppedRef.current = true;
      void finalize(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, recording.isRecording, recording.elapsed, maxSeconds]);

  const remaining = Math.max(0, maxSeconds - (recording.elapsed || 0));
  const bars =
    recording.waveform.length > 0
      ? recording.waveform
      : new Array(36).fill(0).map((_, index) => 0.2 + Math.abs(Math.sin(index * 0.7)) * 0.35);

  const isLocked = phase === "locked";
  const isActive = phase === "recording" || isLocked;

  return (
    <div className="flex w-full flex-col gap-2">
      {recording.error ? (
        <p className="rounded-xl bg-rose-50 px-3 py-2 text-xs text-rose-600 dark:bg-rose-500/10 dark:text-rose-300">
          {recording.error}
        </p>
      ) : null}

      <div className="flex items-center gap-3 rounded-2xl bg-slate-100 px-3 py-2 dark:bg-white/5">
        <button
          type="button"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onClick={() => {
            if (Date.now() < suppressClickUntilRef.current) return;
            if (isLocked) void finalize(false);
          }}
          className={cn(
            "relative flex h-11 w-11 shrink-0 touch-none select-none items-center justify-center rounded-full text-white transition",
            isActive ? "bg-rose-500" : "bg-brand-500 hover:bg-brand-600",
            cancelArmed && "bg-slate-500"
          )}
          aria-label={isLocked ? "Send voice message" : "Hold to record"}
        >
          <Mic className="h-5 w-5" />
          {isActive ? (
            <span className="absolute inset-0 animate-pulse-ring rounded-full bg-rose-500/40" />
          ) : null}
        </button>

        <div className="flex min-w-0 flex-1 flex-col">
          <div className="flex items-center justify-between text-xs">
            <span
              className={cn(
                "font-semibold tabular-nums",
                cancelArmed ? "text-rose-500" : "text-slate-700 dark:text-slate-200"
              )}
            >
              {isActive ? formatDuration(recording.elapsed) : "0:00"}
            </span>
            <span className="text-slate-400 dark:text-slate-500">
              {formatDuration(remaining)} left
            </span>
          </div>
          <div className="mt-1 flex h-7 items-center gap-[2px] overflow-hidden">
            {bars.map((value, index) => (
              <span
                key={index}
                className={cn(
                  "flex-1 rounded-full transition-colors",
                  isActive
                    ? cancelArmed
                      ? "bg-rose-400"
                      : "bg-brand-500"
                    : "bg-slate-300 dark:bg-slate-600"
                )}
                style={{ height: `${Math.max(10, Math.min(100, value * 100))}%` }}
              />
            ))}
          </div>
        </div>

        {isLocked ? (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => void finalize(true)}
              className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-200 text-slate-600 transition hover:bg-rose-100 hover:text-rose-600 dark:bg-white/10 dark:text-slate-300 dark:hover:bg-rose-500/20 dark:hover:text-rose-300"
              aria-label="Cancel recording"
            >
              <Trash2 className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={() => void finalize(false)}
              className="flex h-10 w-10 items-center justify-center rounded-full bg-brand-500 text-white transition hover:bg-brand-600"
              aria-label="Send voice message"
            >
              <Send className="h-5 w-5" />
            </button>
          </div>
        ) : (
          <div className="hidden shrink-0 items-center gap-1 text-[11px] font-medium text-slate-400 sm:flex dark:text-slate-500">
            {cancelArmed ? (
              <span className="flex items-center gap-1 text-rose-500">
                <ArrowLeft className="h-4 w-4" /> Release to cancel
              </span>
            ) : isActive ? (
              <span className="flex items-center gap-1">
                <ArrowLeft className="h-4 w-4" /> Slide to cancel
              </span>
            ) : (
              <span>Hold · tap to lock</span>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
