import { Maximize2, PhoneOff } from "lucide-react";
import type { CallActions } from "../../hooks/useCall";
import { useCallStore } from "../../store/call";
import type { ConversationDto } from "../../types/api";
import { Avatar } from "../ui/Avatar";
import { CallScreen } from "./CallScreen";
import { IncomingCall } from "./IncomingCall";

export interface CallOverlayProps {
  actions: CallActions;
  conversations: ConversationDto[];
}

export function CallOverlay({ actions, conversations }: CallOverlayProps) {
  const active = useCallStore((state) => state.active);
  const incoming = useCallStore((state) => state.incoming);
  const minimized = useCallStore((state) => state.minimized);

  const peerId = active?.peerId ?? incoming?.callerId ?? null;
  const peer = peerId
    ? conversations.find((conversation) => conversation.otherUser.id === peerId)?.otherUser
    : undefined;
  const peerName = peer?.displayName || peer?.username || "Unknown caller";
  const peerUsername = peer?.username || "unknown";

  if (incoming && !active) {
    return (
      <IncomingCall
        callerName={peerName}
        callerUsername={peerUsername}
        callerAvatar={peer?.avatarUrl}
        onAccept={() => void actions.acceptIncoming()}
        onDecline={actions.declineIncoming}
      />
    );
  }

  if (!active) return null;

  if (minimized) {
    return (
      <div className="fixed bottom-4 left-4 z-50 flex items-center gap-3 rounded-2xl bg-[#17212b] px-3 py-2 text-white shadow-panel ring-1 ring-white/10">
        <Avatar name={peerName} src={peer?.avatarUrl} size="sm" />
        <div className="min-w-0">
          <p className="max-w-[140px] truncate text-sm font-semibold">{peerName}</p>
          <p className="text-[11px] text-white/60">Call in progress</p>
        </div>
        <button
          type="button"
          onClick={() => actions.setMinimized(false)}
          className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 transition hover:bg-white/20"
          aria-label="Return to call"
        >
          <Maximize2 className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={actions.endCall}
          className="flex h-9 w-9 items-center justify-center rounded-full bg-rose-500 transition hover:bg-rose-600"
          aria-label="End call"
        >
          <PhoneOff className="h-4 w-4" />
        </button>
      </div>
    );
  }

  return (
    <CallScreen
      actions={actions}
      peerName={peerName}
      peerUsername={peerUsername}
      peerAvatar={peer?.avatarUrl}
    />
  );
}
