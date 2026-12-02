import { useEffect, useMemo, useRef, useState, type MouseEvent } from "react";
import { Pause, Play } from "lucide-react";
import { useMediaSource } from "../../hooks/useMediaSource";
import { cn, formatDuration, resolveMediaUrl } from "../../lib/utils";

let activeAudio: HTMLAudioElement | null = null;

const SPEEDS: readonly number[] = [1, 1.5, 2];

export interface VoicePlayerProps {
  mediaId: string;
  url: string;
  duration: number;
  waveform?: number[] | null;
  own?: boolean;
}

const FALLBACK_BARS = [
  0.3, 0.55, 0.8, 0.45, 0.65, 0.35, 0.9, 0.5, 0.7, 0.4, 0.6, 0.85, 0.5, 0.3, 0.75, 0.55, 0.4, 0.8,
  0.6, 0.35, 0.7, 0.5, 0.9, 0.45, 0.6, 0.75, 0.4, 0.55
];

export function VoicePlayer({ mediaId, url, duration, waveform, own = false }: VoicePlayerProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const { src: source, onError, retry, failed } = useMediaSource(mediaId, url);
  const [playing, setPlaying] = useState(false);
  const [current, setCurrent] = useState(0);
  const [total, setTotal] = useState(duration || 0);
  const [speed, setSpeed] = useState<number>(1);

  const bars = useMemo(() => {
    const source = waveform && waveform.length > 0 ? waveform : FALLBACK_BARS;
    return source.slice(0, 48).map((value) => Math.min(1, Math.max(0.12, value)));
  }, [waveform]);

  const src = useMemo(() => resolveMediaUrl(source), [source]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const onTime = () => setCurrent(audio.currentTime);
    const onLoaded = () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) setTotal(audio.duration);
    };
    const onPlay = () => setPlaying(true);
    const onPause = () => setPlaying(false);
    const onEnded = () => {
      setPlaying(false);
      setCurrent(0);
      audio.currentTime = 0;
    };
    audio.addEventListener("timeupdate", onTime);
    audio.addEventListener("loadedmetadata", onLoaded);
    audio.addEventListener("durationchange", onLoaded);
    audio.addEventListener("play", onPlay);
    audio.addEventListener("pause", onPause);
    audio.addEventListener("ended", onEnded);
    return () => {
      audio.removeEventListener("timeupdate", onTime);
      audio.removeEventListener("loadedmetadata", onLoaded);
      audio.removeEventListener("durationchange", onLoaded);
      audio.removeEventListener("play", onPlay);
      audio.removeEventListener("pause", onPause);
      audio.removeEventListener("ended", onEnded);
    };
  }, [src]);

  useEffect(() => {
    if (audioRef.current) audioRef.current.playbackRate = speed;
  }, [speed]);

  useEffect(() => {
    setCurrent(0);
    setPlaying(false);
    setTotal(duration || 0);
  }, [src, duration]);

  useEffect(() => {
    const audio = audioRef.current;
    return () => {
      if (audio && activeAudio === audio) {
        audio.pause();
        activeAudio = null;
      }
    };
  }, []);

  const toggle = () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) {
      if (activeAudio && activeAudio !== audio) activeAudio.pause();
      activeAudio = audio;
      void audio.play().catch(() => undefined);
    } else {
      audio.pause();
    }
  };

  const seek = (event: MouseEvent<HTMLDivElement>) => {
    const audio = audioRef.current;
    const rect = event.currentTarget.getBoundingClientRect();
    if (!audio || rect.width <= 0) return;
    const ratio = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
    const target = ratio * (total || duration || 0);
    audio.currentTime = target;
    setCurrent(target);
  };

  const progress = total > 0 ? Math.min(1, current / total) : 0;
  const playedBars = Math.round(progress * bars.length);

  if (failed) {
    return (
      <div className="flex min-w-[200px] items-center justify-between gap-3 px-1 py-2 text-xs">
        <span className={own ? "text-white/80" : "text-slate-500 dark:text-slate-400"}>
          Voice message could not load
        </span>
        <button
          type="button"
          onClick={retry}
          className={cn(
            "rounded-full px-2.5 py-1 font-semibold transition",
            own
              ? "bg-white/20 text-white hover:bg-white/30"
              : "bg-slate-200 text-slate-700 hover:bg-slate-300 dark:bg-white/10 dark:text-slate-100"
          )}
        >
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className={cn("flex min-w-[200px] items-center gap-3", own ? "text-white" : "")}>
      <audio ref={audioRef} src={src} preload="metadata" onError={onError} />
      <button
        type="button"
        onClick={toggle}
        aria-label={playing ? "Pause voice message" : "Play voice message"}
        className={cn(
          "flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition",
          own
            ? "bg-white/20 text-white hover:bg-white/30"
            : "bg-brand-500 text-white hover:bg-brand-600"
        )}
      >
        {playing ? <Pause className="h-4 w-4" /> : <Play className="ml-0.5 h-4 w-4" />}
      </button>

      <div className="min-w-0 flex-1">
        <div
          className="flex h-8 cursor-pointer items-center gap-[2px]"
          onClick={seek}
          role="slider"
          aria-label="Seek voice message"
          aria-valuemin={0}
          aria-valuemax={Math.round(total)}
          aria-valuenow={Math.round(current)}
          tabIndex={0}
          onKeyDown={(event) => {
            const audio = audioRef.current;
            if (!audio) return;
            if (event.key === "ArrowRight") audio.currentTime = Math.min(total, current + 5);
            if (event.key === "ArrowLeft") audio.currentTime = Math.max(0, current - 5);
          }}
        >
          {bars.map((height, index) => (
            <span
              key={index}
              className={cn(
                "flex-1 rounded-full transition-colors",
                index < playedBars
                  ? own
                    ? "bg-white"
                    : "bg-brand-500"
                  : own
                    ? "bg-white/35"
                    : "bg-slate-300 dark:bg-slate-600"
              )}
              style={{ height: `${Math.max(12, height * 100)}%` }}
            />
          ))}
        </div>
        <div
          className={cn(
            "mt-1 flex items-center gap-2 text-[11px]",
            own ? "text-white/80" : "text-slate-500 dark:text-slate-400"
          )}
        >
          <span className="tabular-nums">
            {formatDuration(playing || current > 0 ? current : total)}
          </span>
          <button
            type="button"
            onClick={() => setSpeed((value) => SPEEDS[(SPEEDS.indexOf(value) + 1) % SPEEDS.length])}
            className={cn(
              "rounded-full px-1.5 py-0.5 font-semibold transition",
              own
                ? "bg-white/20 hover:bg-white/30"
                : "bg-slate-200 max-h-max hover:bg-slate-300 dark:bg-white/10 dark:hover:bg-white/20"
            )}
            aria-label="Playback speed"
          >
            {speed}x
          </button>
        </div>
      </div>
    </div>
  );
}
