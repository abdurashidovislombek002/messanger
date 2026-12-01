import { MessagesSquare } from "lucide-react";
import { cn, formatListTime, messagePreview } from "../../lib/utils";
import { useAuthStore } from "../../store/auth";
import { useUiStore } from "../../store/ui";
import type { ConversationDto } from "../../types/api";
import { Avatar } from "../ui/Avatar";
import { Spinner } from "../ui/Spinner";
import { TypingIndicator } from "./TypingIndicator";

export interface ConversationListProps {
  conversations: ConversationDto[];
  activeId: string | null;
  isLoading: boolean;
  onSelect: (conversationId: string) => void;
}

export function ConversationList({
  conversations,
  activeId,
  isLoading,
  onSelect
}: ConversationListProps) {
  const meId = useAuthStore((state) => state.user?.id ?? "");
  const typingByConversation = useUiStore((state) => state.typingByConversation);

  if (isLoading && conversations.length === 0) {
    return (
      <div className="flex flex-1 items-center justify-center py-16">
        <Spinner size="md" />
      </div>
    );
  }

  if (conversations.length === 0) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center px-6 py-16 text-center">
        <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-50 text-brand-500 dark:bg-brand-500/10 dark:text-brand-300">
          <MessagesSquare className="h-7 w-7" />
        </div>
        <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
          No conversations yet
        </p>
        <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">
          Search for someone to start chatting.
        </p>
      </div>
    );
  }

  return (
    <div className="flex-1 space-y-1 overflow-y-auto px-2 py-2">
      {conversations.map((conversation) => {
        const other = conversation.otherUser;
        const isActive = conversation.id === activeId;
        const typing = Boolean(typingByConversation[conversation.id]);
        const last = conversation.lastMessage;
        const ownLast = last?.senderId === meId;
        const preview = typing ? null : `${ownLast ? "You: " : ""}${messagePreview(last)}`;

        return (
          <button
            key={conversation.id}
            type="button"
            onClick={() => onSelect(conversation.id)}
            className={cn(
              "flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left transition",
              isActive
                ? "bg-brand-500 text-white shadow-sm"
                : "hover:bg-slate-100 dark:hover:bg-white/5"
            )}
          >
            <Avatar
              name={other.displayName || other.username}
              src={other.avatarUrl}
              online={other.isOnline}
              showStatus
              size="md"
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <span
                  className={cn(
                    "truncate text-sm font-semibold",
                    isActive ? "text-white" : "text-slate-800 dark:text-slate-100"
                  )}
                >
                  {other.displayName || other.username}
                </span>
                <span
                  className={cn(
                    "shrink-0 text-[11px] tabular-nums",
                    isActive ? "text-white/70" : "text-slate-400 dark:text-slate-500"
                  )}
                >
                  {last ? formatListTime(last.createdAt) : ""}
                </span>
              </div>
              <div className="mt-0.5 flex items-center justify-between gap-2">
                {typing ? (
                  <TypingIndicator
                    className={cn(isActive && "[&_span]:bg-white/70")}
                    label="typing"
                  />
                ) : (
                  <span
                    className={cn(
                      "truncate text-xs",
                      isActive ? "text-white/75" : "text-slate-500 dark:text-slate-400"
                    )}
                  >
                    {preview}
                  </span>
                )}
                {conversation.unreadCount > 0 ? (
                  <span
                    className={cn(
                      "flex h-5 min-w-[20px] shrink-0 items-center justify-center rounded-full px-1.5 text-[11px] font-semibold",
                      isActive ? "bg-white text-brand-600" : "bg-brand-500 text-white"
                    )}
                  >
                    {conversation.unreadCount > 99 ? "99+" : conversation.unreadCount}
                  </span>
                ) : null}
              </div>
            </div>
          </button>
        );
      })}
    </div>
  );
}
