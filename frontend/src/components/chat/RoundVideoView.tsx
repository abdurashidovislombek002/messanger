import { useEffect, useRef, useState } from "react";
import { Play, Volume2, VolumeX } from "lucide-react";
import { useMediaSource } from "../../hooks/useMediaSource";
import { cn, formatDuration, resolveMediaUrl } from "../../lib/utils";

export interface RoundVideoViewProps {
  mediaId: string;
  url: string;
  duration: number;
  own?: boolean;
}

const RADIUS = 46;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

let activeVideo: HTMLVideoElement | null = null;

export function RoundVideoView({ mediaId, url, duration, own = false }: RoundVideoViewProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const { src: source, onError, retry, failed } = useMediaSource(mediaId, url);
  const [active, setActive] = useState(false);
  const [muted, setMuted] = useState(true);
  const [paused, setPaused] = useState(true);
  const [current, setCurrent] = useState(0);
  const [total, setTotal] = useState(duration || 0);

  const src = resolveMediaUrl(source);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const onTime = () => setCurrent(video.currentTime);
    const onLoaded = () => {
      if (Number.isFinite(video.duration) && video.duration > 0) setTotal(video.duration);
    };
    const onPlay = () => setPaused(false);
    const onPause = () => setPaused(true);
    video.addEventListener("timeupdate", onTime);
    video.addEventListener("loadedmetadata", onLoaded);
    video.addEventListener("durationchange", onLoaded);
    video.addEventListener("play", onPlay);
    video.addEventListener("pause", onPause);
    return () => {
      video.removeEventListener("timeupdate", onTime);
      video.removeEventListener("loadedmetadata", onLoaded);
      video.removeEventListener("durationchange", onLoaded);
      video.removeEventListener("play", onPlay);
      video.removeEventListener("pause", onPause);
    };
  }, [src]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.muted = muted;
    if (active) {
      video.loop = false;
      if (video.paused && !paused) void video.play().catch(() => undefined);
    } else {
      video.loop = true;
      video.muted = true;
      if (video.paused) void video.play().catch(() => undefined);
    }
  }, [active, muted, paused]);

  useEffect(() => {
    const video = videoRef.current;
    return () => {
      if (video && activeVideo === video) {
        video.pause();
        activeVideo = null;
      }
    };
  }, []);

  const activate = () => {
    const video = videoRef.current;
    if (!video) return;
    if (activeVideo && activeVideo !== video) activeVideo.pause();
    activeVideo = video;
    if (!active) {
      setActive(true);
      setMuted(false);
      video.currentTime = 0;
      setPaused(false);
      void video.play().catch(() => undefined);
      return;
    }
    if (video.paused) {
      setPaused(false);
      void video.play().catch(() => undefined);
    } else {
      setPaused(true);
      video.pause();
    }
  };

  const toggleMute = () => {
    setMuted((value) => !value);
  };

  const progress = total > 0 ? Math.min(1, current / total) : 0;
  const size = 168;

  if (failed) {
    return (
      <div
        className="flex flex-col items-center justify-center gap-2 rounded-full bg-black/80 p-4 text-center text-xs text-white ring-1 ring-black/10 dark:ring-white/10"
        style={{ width: size, height: size }}
      >
        <span>Video note could not load</span>
        <button
          type="button"
          onClick={retry}
          className="rounded-full bg-white/20 px-2.5 py-1 font-semibold transition hover:bg-white/30"
        >
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className={cn("relative", own ? "text-white" : "text-slate-900 dark:text-white")}>
      <button
        type="button"
        onClick={activate}
        className="group relative block overflow-hidden rounded-full bg-black/80 shadow-bubble ring-1 ring-black/10 dark:ring-white/10"
        style={{ width: size, height: size }}
        aria-label={paused ? "Play video note" : "Pause video note"}
      >
        <video
          ref={videoRef}
          src={src}
          className="h-full w-full object-cover"
          playsInline
          muted
          loop
          autoPlay
          preload="metadata"
          onError={onError}
        />
        <svg
          className="pointer-events-none absolute inset-0 h-full w-full -rotate-90"
          viewBox="0 0 100 100"
          aria-hidden
        >
          <circle
            cx="50"
            cy="50"
            r={RADIUS}
            fill="none"
            stroke="rgba(255,255,255,0.25)"
            strokeWidth="2"
          />
          <circle
            cx="50"
            cy="50"
            r={RADIUS}
            fill="none"
            stroke="white"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeDasharray={CIRCUMFERENCE}
            strokeDashoffset={CIRCUMFERENCE * (1 - progress)}
            className="transition-[stroke-dashoffset] duration-150"
          />
        </svg>
        {!active || paused ? (
          <span className="absolute inset-0 flex items-center justify-center bg-black/30 transition group-hover:bg-black/40">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-white/90 text-slate-900 shadow">
              <Play className="ml-0.5 h-5 w-5 fill-current" />
            </span>
          </span>
        ) : null}
        <span className="absolute bottom-2.5 left-1/2 -translate-x-1/2 rounded-full bg-black/55 px-2 py-0.5 text-[11px] font-medium tabular-nums text-white">
          {formatDuration(active || current > 0 ? current : total)}
        </span>
      </button>
      <button
        type="button"
        onClick={toggleMute}
        className="absolute -bottom-1 right-1 flex h-8 w-8 items-center justify-center rounded-full bg-white text-slate-700 shadow ring-1 ring-slate-200 transition hover:bg-slate-100 dark:bg-[#24303f] dark:text-slate-100 dark:ring-white/10 dark:hover:bg-[#2d3a4b]"
        aria-label={muted ? "Unmute video note" : "Mute video note"}
      >
        {muted || !active ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
      </button>
    </div>
  );
}
