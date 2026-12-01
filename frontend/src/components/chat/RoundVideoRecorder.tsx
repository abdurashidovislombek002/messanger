import { useCallback, useEffect, useRef, useState } from "react";
import { Camera, Circle, RefreshCw, Send, X } from "lucide-react";
import type { MediaSendInput } from "../../hooks/useMessages";
import { clientId, cn, extensionForMime, formatDuration } from "../../lib/utils";
import { Spinner } from "../ui/Spinner";

export interface RoundVideoRecorderProps {
  maxSeconds: number;
  maxBytes: number;
  onSend: (input: MediaSendInput) => void;
  onClose: () => void;
}

function supportedVideoMime(): string | undefined {
  const candidates = [
    "video/webm;codecs=vp9,opus",
    "video/webm;codecs=vp8,opus",
    "video/webm",
    "video/mp4"
  ];
  return candidates.find((mime) => MediaRecorder.isTypeSupported(mime));
}

const RADIUS = 46;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

export function RoundVideoRecorder({
  maxSeconds,
  maxBytes,
  onSend,
  onClose
}: RoundVideoRecorderProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const intervalRef = useRef<number | null>(null);
  const startedAtRef = useRef(0);
  const cancelledRef = useRef(false);
  const mimeRef = useRef("video/webm");
  const finalizingRef = useRef(false);

  const [ready, setReady] = useState(false);
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [facingMode, setFacingMode] = useState<"user" | "environment">("user");
  const [error, setError] = useState<string | null>(null);
  const [retryKey, setRetryKey] = useState(0);

  const attachStream = useCallback((stream: MediaStream) => {
    if (streamRef.current && streamRef.current !== stream) {
      streamRef.current.getTracks().forEach((track) => track.stop());
    }
    streamRef.current = stream;
    if (videoRef.current) {
      videoRef.current.srcObject = stream;
      void videoRef.current.play().catch(() => undefined);
    }
    setReady(true);
  }, []);

  const stopStream = useCallback(() => {
    if (intervalRef.current !== null) {
      window.clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    recorderRef.current = null;
  }, []);

  useEffect(() => {
    let cancelled = false;
    setReady(false);
    setError(null);

    navigator.mediaDevices
      .getUserMedia({
        video: { facingMode, width: { ideal: 480 }, height: { ideal: 480 } },
        audio: true
      })
      .then((stream) => {
        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        attachStream(stream);
      })
      .catch(() => {
        if (!cancelled) setError("Could not access the camera or microphone");
      });

    return () => {
      cancelled = true;
    };
  }, [facingMode, retryKey, attachStream]);

  useEffect(() => stopStream, [stopStream]);

  const finish = useCallback(
    (blob: Blob, duration: number) => {
      if (cancelledRef.current) {
        onClose();
        return;
      }
      if (blob.size > maxBytes) {
        setError("Video note is too large");
        setRecording(false);
        return;
      }
      onSend({
        file: blob,
        filename: `video-note-${Date.now()}.${extensionForMime(blob.type || mimeRef.current)}`,
        duration,
        waveform: null,
        clientId: clientId("video")
      });
      onClose();
    },
    [maxBytes, onClose, onSend]
  );

  const stopRecording = useCallback(
    (cancel = false) => {
      if (!recorderRef.current || finalizingRef.current) return;
      finalizingRef.current = true;
      cancelledRef.current = cancel;
      const duration = Math.max(0.3, (Date.now() - startedAtRef.current) / 1000);
      const recorder = recorderRef.current;
      mimeRef.current = recorder.mimeType || mimeRef.current;
      recorder.onstop = () => {
        if (intervalRef.current !== null) {
          window.clearInterval(intervalRef.current);
          intervalRef.current = null;
        }
        streamRef.current?.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
        recorderRef.current = null;
        finalizingRef.current = false;
        setRecording(false);
        const blob = new Blob(chunksRef.current, { type: mimeRef.current });
        chunksRef.current = [];
        finish(blob, Math.min(maxSeconds, duration));
      };
      recorder.stop();
    },
    [finish, maxSeconds]
  );

  const startRecording = () => {
    const stream = streamRef.current;
    const mimeType = supportedVideoMime();
    if (!stream) {
      setError("Camera is not ready yet");
      return;
    }
    if (!mimeType) {
      setError("Video recording is not supported in this browser");
      return;
    }
    try {
      setError(null);
      setElapsed(0);
      cancelledRef.current = false;
      finalizingRef.current = false;
      mimeRef.current = mimeType;
      chunksRef.current = [];
      const recorder = new MediaRecorder(stream, { mimeType });
      recorderRef.current = recorder;
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunksRef.current.push(event.data);
      };
      recorder.start(200);
      startedAtRef.current = Date.now();
      setRecording(true);
      intervalRef.current = window.setInterval(() => {
        const seconds = (Date.now() - startedAtRef.current) / 1000;
        setElapsed(seconds);
        if (seconds >= maxSeconds) stopRecording(false);
      }, 100);
    } catch {
      setError("Could not start video recording");
    }
  };

  const flipCamera = async () => {
    if (recording) return;
    const next = facingMode === "user" ? "environment" : "user";
    setFacingMode(next);
  };

  const handleClose = () => {
    if (recording) stopRecording(true);
    else onClose();
  };

  const progress = Math.min(1, elapsed / maxSeconds);
  const size = 248;

  return (
    <div className="fixed inset-0 z-40 flex flex-col items-center justify-center bg-slate-950/90 px-6 py-8 backdrop-blur">
      <div className="mb-5 flex w-full max-w-sm items-center justify-between text-white">
        <button
          type="button"
          onClick={handleClose}
          className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 transition hover:bg-white/20"
          aria-label="Close video recorder"
        >
          <X className="h-5 w-5" />
        </button>
        <span className="text-sm font-medium text-white/80">
          {recording ? "Recording video note" : "Video note"}
        </span>
        <button
          type="button"
          onClick={() => setRetryKey((value) => value + 1)}
          disabled={recording}
          className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10 transition hover:bg-white/20 disabled:opacity-40"
          aria-label="Reset camera"
        >
          <RefreshCw className="h-5 w-5" />
        </button>
      </div>

      <div className="relative">
        <div
          className="relative overflow-hidden rounded-full bg-black shadow-2xl ring-1 ring-white/15"
          style={{ width: size, height: size }}
        >
          <video
            ref={videoRef}
            className={cn("h-full w-full object-cover", facingMode === "user" && "-scale-x-100")}
            muted
            playsInline
            autoPlay
          />
          {!ready ? (
            <div className="absolute inset-0 flex items-center justify-center bg-black/60">
              <Spinner size="lg" className="text-white" />
            </div>
          ) : null}
          <svg
            className="pointer-events-none absolute inset-0 h-full w-full -rotate-90"
            viewBox="0 0 100 100"
          >
            <circle
              cx="50"
              cy="50"
              r={RADIUS}
              fill="none"
              stroke="rgba(255,255,255,0.18)"
              strokeWidth="2.5"
            />
            <circle
              cx="50"
              cy="50"
              r={RADIUS}
              fill="none"
              stroke={recording ? "#f43f5e" : "rgba(255,255,255,0.5)"}
              strokeWidth="3.5"
              strokeLinecap="round"
              strokeDasharray={CIRCUMFERENCE}
              strokeDashoffset={CIRCUMFERENCE * (1 - progress)}
              className="transition-[stroke-dashoffset] duration-100"
            />
          </svg>
          {recording ? (
            <div className="absolute left-1/2 top-4 flex -translate-x-1/2 items-center gap-2 rounded-full bg-black/50 px-3 py-1 text-xs font-semibold tabular-nums text-white">
              <span className="h-2 w-2 animate-pulse rounded-full bg-rose-500" />
              {formatDuration(elapsed)} / {formatDuration(maxSeconds)}
            </div>
          ) : null}
        </div>
      </div>

      {error ? (
        <p className="mt-4 max-w-sm rounded-xl bg-rose-500/15 px-4 py-2 text-center text-sm text-rose-200">
          {error}
          <button
            type="button"
            onClick={() => setRetryKey((value) => value + 1)}
            className="ml-2 font-semibold underline"
          >
            Retry
          </button>
        </p>
      ) : null}

      <div className="mt-8 flex items-center gap-10">
        <button
          type="button"
          onClick={flipCamera}
          disabled={recording || !ready}
          className="flex h-12 w-12 items-center justify-center rounded-full bg-white/10 text-white transition hover:bg-white/20 disabled:opacity-40"
          aria-label="Flip camera"
        >
          <RefreshCw className="h-5 w-5" />
        </button>

        <button
          type="button"
          onClick={() => (recording ? stopRecording(false) : startRecording())}
          disabled={!ready || Boolean(error)}
          className={cn(
            "flex h-20 w-20 items-center justify-center rounded-full text-white shadow-xl ring-4 ring-white/20 transition disabled:opacity-40",
            recording ? "bg-rose-500 hover:bg-rose-600" : "bg-white/15 hover:bg-white/25"
          )}
          aria-label={recording ? "Stop and send video note" : "Start recording"}
        >
          {recording ? (
            <Send className="h-7 w-7" />
          ) : (
            <span className="relative flex h-14 w-14 items-center justify-center rounded-full bg-rose-500">
              <Circle className="h-8 w-8 fill-current" />
            </span>
          )}
        </button>

        <div className="flex h-12 w-12 items-center justify-center text-white/40" aria-hidden>
          <Camera className="h-5 w-5" />
        </div>
      </div>

      <p className="mt-5 text-center text-xs text-white/60">
        {recording ? "Tap to send · auto-sends at the limit" : "Tap to record a round video note"}
      </p>
    </div>
  );
}
