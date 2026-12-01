import { useEffect, useRef, useState } from "react";
import { Mic, MicOff, Minimize2, PhoneOff, SwitchCamera, Video, VideoOff } from "lucide-react";
import type { CallActions } from "../../hooks/useCall";
import { useCallStore } from "../../store/call";
import { cn, formatDuration } from "../../lib/utils";
import { Avatar } from "../ui/Avatar";
import { Spinner } from "../ui/Spinner";

export interface CallScreenProps {
  actions: CallActions;
  peerName: string;
  peerUsername: string;
  peerAvatar?: string;
}

export function CallScreen({ actions, peerName, peerUsername, peerAvatar }: CallScreenProps) {
  const status = useCallStore((state) => state.status);
  const localStream = useCallStore((state) => state.localStream);
  const remoteStream = useCallStore((state) => state.remoteStream);
  const micEnabled = useCallStore((state) => state.micEnabled);
  const cameraEnabled = useCallStore((state) => state.cameraEnabled);
  const [seconds, setSeconds] = useState(0);

  const localRef = useRef<HTMLVideoElement | null>(null);
  const remoteRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    if (localRef.current) localRef.current.srcObject = localStream;
  }, [localStream]);

  useEffect(() => {
    const video = remoteRef.current;
    if (!video) return;
    video.srcObject = remoteStream;
    if (remoteStream) void video.play().catch(() => undefined);
  }, [remoteStream]);

  useEffect(() => {
    if (status !== "connected") {
      setSeconds(0);
      return;
    }
    const timer = window.setInterval(() => setSeconds((value) => value + 1), 1000);
    return () => window.clearInterval(timer);
  }, [status]);

  const statusLabel =
    status === "connected"
      ? formatDuration(seconds)
      : status === "connecting"
        ? "Connecting…"
        : "Calling…";

  const hasRemoteVideo = Boolean(remoteStream && remoteStream.getVideoTracks().length > 0);

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-[#0b121b] text-white">
      <div className="relative flex-1 overflow-hidden">
        <video
          ref={remoteRef}
          autoPlay
          playsInline
          className={cn("h-full w-full object-cover", hasRemoteVideo ? "opacity-100" : "opacity-0")}
        />

        {!hasRemoteVideo ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-gradient-to-b from-[#101d2c] to-[#0b121b]">
            <div className="relative">
              <span className="absolute inset-0 animate-pulse-ring rounded-full bg-brand-400/30" />
              <Avatar name={peerName} src={peerAvatar} size="xl" className="relative" />
            </div>
            <div className="text-center">
              <h2 className="text-xl font-semibold">{peerName}</h2>
              <p className="mt-1 text-sm text-white/50">@{peerUsername}</p>
            </div>
            {status !== "connected" ? (
              <div className="mt-2 flex items-center gap-2 rounded-full bg-white/10 px-4 py-2 text-sm text-white/70">
                <Spinner size="sm" className="text-white" />
                {statusLabel}
              </div>
            ) : null}
          </div>
        ) : null}

        <div className="absolute left-4 top-4 flex items-center gap-2 rounded-full bg-black/40 px-3 py-1.5 text-xs font-medium backdrop-blur">
          <span
            className={cn(
              "h-2 w-2 rounded-full",
              status === "connected" ? "bg-emerald-400" : "animate-pulse bg-amber-400"
            )}
          />
          {status === "connected" ? `${peerName} · ${statusLabel}` : statusLabel}
        </div>

        <div className="absolute bottom-4 right-4 aspect-[3/4] w-28 overflow-hidden rounded-2xl border border-white/15 bg-black/50 shadow-lg sm:w-40">
          <video
            ref={localRef}
            autoPlay
            playsInline
            muted
            className={cn("h-full w-full -scale-x-100 object-cover", !cameraEnabled && "opacity-0")}
          />
          {!cameraEnabled ? (
            <div className="absolute inset-0 flex items-center justify-center bg-slate-900">
              <VideoOff className="h-6 w-6 text-white/60" />
            </div>
          ) : null}
        </div>
      </div>

      <div className="flex items-center justify-center gap-3 bg-[#0e1621] px-4 py-5 safe-bottom sm:gap-5">
        <ControlButton
          onClick={actions.toggleMic}
          active={micEnabled}
          label={micEnabled ? "Mute" : "Unmute"}
        >
          {micEnabled ? <Mic className="h-6 w-6" /> : <MicOff className="h-6 w-6" />}
        </ControlButton>

        <ControlButton
          onClick={actions.toggleCamera}
          active={cameraEnabled}
          label={cameraEnabled ? "Turn camera off" : "Turn camera on"}
        >
          {cameraEnabled ? <Video className="h-6 w-6" /> : <VideoOff className="h-6 w-6" />}
        </ControlButton>

        <ControlButton
          onClick={() => void actions.switchCamera()}
          label="Flip camera"
          disabled={!cameraEnabled}
        >
          <SwitchCamera className="h-6 w-6" />
        </ControlButton>

        <ControlButton onClick={() => actions.setMinimized(true)} label="Minimize">
          <Minimize2 className="h-6 w-6" />
        </ControlButton>

        <button
          type="button"
          onClick={actions.endCall}
          className="flex h-14 w-14 items-center justify-center rounded-full bg-rose-500 text-white shadow-lg transition hover:bg-rose-600 active:scale-95"
          aria-label="End call"
        >
          <PhoneOff className="h-7 w-7" />
        </button>
      </div>
    </div>
  );
}

function ControlButton({
  onClick,
  active = true,
  label,
  disabled = false,
  children
}: {
  onClick: () => void;
  active?: boolean;
  label: string;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className={cn(
        "flex h-12 w-12 items-center justify-center rounded-full transition active:scale-95 disabled:opacity-40",
        active
          ? "bg-white/10 text-white hover:bg-white/20"
          : "bg-white text-slate-900 hover:bg-slate-200"
      )}
    >
      {children}
    </button>
  );
}
