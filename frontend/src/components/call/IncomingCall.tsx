import { Phone, PhoneOff, Video } from "lucide-react";
import { Avatar } from "../ui/Avatar";

export interface IncomingCallProps {
  callerName: string;
  callerUsername: string;
  callerAvatar?: string;
  onAccept: () => void;
  onDecline: () => void;
}

export function IncomingCall({
  callerName,
  callerUsername,
  callerAvatar,
  onAccept,
  onDecline
}: IncomingCallProps) {
  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-between bg-gradient-to-b from-slate-900 via-[#0e1621] to-black px-6 py-12 text-white">
      <div className="flex flex-col items-center gap-2 pt-6 text-center">
        <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-white/80">
          <Video className="h-4 w-4" /> Incoming video call
        </span>
      </div>

      <div className="flex flex-col items-center">
        <div className="relative mb-6">
          <span className="absolute inset-0 animate-pulse-ring rounded-full bg-brand-400/40" />
          <span
            className="absolute inset-0 animate-pulse-ring rounded-full bg-brand-400/30"
            style={{ animationDelay: "600ms" }}
          />
          <Avatar name={callerName} src={callerAvatar} size="xl" className="relative" />
        </div>
        <h2 className="text-2xl font-semibold">{callerName}</h2>
        <p className="mt-1 text-sm text-white/60">@{callerUsername}</p>
        <p className="mt-6 text-sm text-white/50">is calling you…</p>
      </div>

      <div className="flex w-full max-w-xs items-center justify-between gap-8">
        <div className="flex flex-col items-center gap-2">
          <button
            type="button"
            onClick={onDecline}
            className="flex h-16 w-16 items-center justify-center rounded-full bg-rose-500 text-white shadow-xl transition hover:bg-rose-600 active:scale-95"
            aria-label="Decline call"
          >
            <PhoneOff className="h-7 w-7" />
          </button>
          <span className="text-xs text-white/60">Decline</span>
        </div>
        <div className="flex flex-col items-center gap-2">
          <button
            type="button"
            onClick={onAccept}
            className="flex h-16 w-16 animate-pulse items-center justify-center rounded-full bg-emerald-500 text-white shadow-xl transition hover:bg-emerald-600 active:scale-95"
            aria-label="Accept call"
          >
            <Phone className="h-7 w-7" />
          </button>
          <span className="text-xs text-white/60">Accept</span>
        </div>
      </div>
    </div>
  );
}
