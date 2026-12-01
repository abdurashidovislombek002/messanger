import { useCallback, useEffect, useRef, useState } from "react";
import { averagePeaks } from "../lib/utils";

export interface RecordingResult {
  blob: Blob;
  duration: number;
  waveform: number[];
  mimeType: string;
}

interface RecordingOptions {
  maxSeconds: number;
  maxBytes: number;
}

function supportedAudioMime(): string | undefined {
  const candidates = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"];
  return candidates.find((mime) => MediaRecorder.isTypeSupported(mime));
}

export function useAudioRecording() {
  const [isRecording, setIsRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [waveform, setWaveform] = useState<number[]>([]);
  const [error, setError] = useState<string | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const contextRef = useRef<AudioContext | null>(null);
  const intervalRef = useRef<number | null>(null);
  const startedAtRef = useRef(0);
  const elapsedRef = useRef(0);
  const peaksRef = useRef<number[]>([]);
  const cancelledRef = useRef(false);
  const mimeRef = useRef("audio/webm");
  const limitsRef = useRef<RecordingOptions>({ maxSeconds: 120, maxBytes: 10_000_000 });

  const release = useCallback(() => {
    if (intervalRef.current !== null) {
      window.clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    void contextRef.current?.close().catch(() => undefined);
    contextRef.current = null;
    recorderRef.current = null;
    setIsRecording(false);
  }, []);

  const start = useCallback(
    async (options: RecordingOptions) => {
      release();
      setError(null);
      setElapsed(0);
      setWaveform([]);
      elapsedRef.current = 0;
      peaksRef.current = [];
      cancelledRef.current = false;
      limitsRef.current = options;

      const mimeType = supportedAudioMime();
      if (!mimeType) {
        setError("Audio recording is not supported in this browser");
        return false;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        streamRef.current = stream;
        mimeRef.current = mimeType;
        const recorder = new MediaRecorder(stream, { mimeType });
        recorderRef.current = recorder;
        chunksRef.current = [];
        recorder.ondataavailable = (event) => {
          if (event.data.size > 0) chunksRef.current.push(event.data);
        };

        const context = new AudioContext();
        contextRef.current = context;
        const analyser = context.createAnalyser();
        analyser.fftSize = 256;
        context.createMediaStreamSource(stream).connect(analyser);
        const samples = new Uint8Array(analyser.frequencyBinCount);

        recorder.start(100);
        startedAtRef.current = Date.now();
        setIsRecording(true);
        intervalRef.current = window.setInterval(() => {
          analyser.getByteTimeDomainData(samples);
          let sum = 0;
          for (const sample of samples) sum += Math.abs((sample - 128) / 128);
          const peak = Math.min(1, (sum / samples.length) * 3.2);
          peaksRef.current.push(peak);
          const seconds = (Date.now() - startedAtRef.current) / 1000;
          elapsedRef.current = seconds;
          setElapsed(seconds);
          setWaveform(averagePeaks(peaksRef.current));
        }, 100);
        return true;
      } catch {
        setError("Microphone permission is required to record a voice message");
        release();
        return false;
      }
    },
    [release]
  );

  const stop = useCallback(
    (cancel = false): Promise<RecordingResult | null> =>
      new Promise((resolve) => {
        const recorder = recorderRef.current;
        if (!recorder) {
          resolve(null);
          return;
        }
        cancelledRef.current = cancel;
        const duration = Math.max(0.1, elapsedRef.current);
        recorder.onstop = () => {
          const chunks = chunksRef.current;
          const mimeType = mimeRef.current;
          release();
          if (cancel) {
            resolve(null);
            return;
          }
          if (chunks.reduce((total, chunk) => total + chunk.size, 0) > limitsRef.current.maxBytes) {
            setError("Voice message is too large");
            resolve(null);
            return;
          }
          resolve({
            blob: new Blob(chunks, { type: mimeType }),
            duration,
            waveform: averagePeaks(peaksRef.current),
            mimeType
          });
        };
        recorder.stop();
      }),
    [release]
  );

  useEffect(() => release, [release]);

  return {
    start,
    stop,
    cancel: () => void stop(true),
    isRecording,
    elapsed,
    waveform,
    error,
    maxSeconds: limitsRef.current.maxSeconds
  };
}
