import { ChevronLeft, Video } from "lucide-react";
import { cn } from "../../lib/utils";
import type { ConversationDto } from "../../types/api";
import { Avatar } from "../ui/Avatar";
import { Button } from "../ui/Button";
import { TypingIndicator } from "./TypingIndicator";

export interface ChatHeaderProps {
  conversation: ConversationDto;
  typing: boolean;
  onBack: () => void;
  onStartCall: (peerId: string) => void;
  callDisabled?: boolean;
}

export function ChatHeader({
  conversation,
  typing,
  onBack,
  onStartCall,
  callDisabled
}: ChatHeaderProps) {
  const other = conversation.otherUser;
  const name = other.displayName || other.username;

  return (
    <header className="flex items-center gap-2 border-b border-slate-200/80 bg-white px-2 py-2 dark:border-white/5 dark:bg-[#17212b] sm:px-4 sm:py-3">
      <button
        type="button"
        onClick={onBack}
        className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 transition hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/10 md:hidden"
        aria-label="Back to conversations"
      >
        <ChevronLeft className="h-6 w-6" />
      </button>

      <Avatar name={name} src={other.avatarUrl} online={other.isOnline} showStatus size="md" />

      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold text-slate-900 dark:text-white sm:text-base">
          {name}
        </p>
        <div className="mt-0.5 flex items-center gap-1.5 text-xs">
          {typing ? (
            <TypingIndicator label="typing…" />
          ) : (
            <span
              className={cn(
                "font-medium",
                other.isOnline ? "text-emerald-500" : "text-slate-400 dark:text-slate-500"
              )}
            >
              {other.isOnline ? "Online" : "Offline"}
            </span>
          )}
          <span className="text-slate-300 dark:text-slate-600">·</span>
          <span className="truncate text-slate-400 dark:text-slate-500">@{other.username}</span>
        </div>
      </div>

      <div className="flex items-center gap-1">
        <Button
          variant="subtle"
          size="md"
          iconOnly
          onClick={() => onStartCall(other.id)}
          disabled={callDisabled}
          aria-label="Start video call"
          title="Video call"
        >
          <Video className="h-5 w-5" />
        </Button>
      </div>
    </header>
  );
}
