import { useEffect, useRef, useState } from "react";
import { ArrowDown, Loader2, MessageSquareDashed } from "lucide-react";
import { cn } from "../../lib/utils";
import type { MessageDto } from "../../types/api";
import { MessageBubble } from "./MessageBubble";
import { TypingIndicator } from "./TypingIndicator";

export interface MessageListProps {
  conversationId: string | null;
  messages: MessageDto[];
  isLoading: boolean;
  isFetchingNextPage: boolean;
  hasNextPage: boolean;
  fetchNextPage: () => void;
  typing: boolean;
  meId: string;
  otherName: string;
}

function dayLabel(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const now = new Date();
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (date.toDateString() === now.toDateString()) return "Today";
  if (date.toDateString() === yesterday.toDateString()) return "Yesterday";
  return date.toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" });
}

export function MessageList({
  conversationId,
  messages,
  isLoading,
  isFetchingNextPage,
  hasNextPage,
  fetchNextPage,
  typing,
  meId,
  otherName
}: MessageListProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const nearBottomRef = useRef(true);
  const [atBottom, setAtBottom] = useState(true);
  const previousConversationRef = useRef<string | null>(null);
  const previousHeightRef = useRef(0);
  const restorePendingRef = useRef(false);

  const lastMessage = messages[messages.length - 1] ?? null;
  const lastId = lastMessage?.id ?? null;

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    if (previousConversationRef.current !== conversationId) {
      previousConversationRef.current = conversationId;
      nearBottomRef.current = true;
      el.scrollTop = el.scrollHeight;
    }
  }, [conversationId, messages.length]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || !lastId) return;
    const own = lastMessage?.senderId === meId;
    if (nearBottomRef.current || own) {
      el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastId]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || !restorePendingRef.current) return;
    const delta = el.scrollHeight - previousHeightRef.current;
    el.scrollTop += delta;
    restorePendingRef.current = false;
  }, [messages.length]);

  const handleScroll = () => {
    const el = containerRef.current;
    if (!el) return;
    const near = el.scrollHeight - el.scrollTop - el.clientHeight < 120;
    nearBottomRef.current = near;
    setAtBottom(near);
  };

  const loadEarlier = () => {
    const el = containerRef.current;
    if (el) {
      previousHeightRef.current = el.scrollHeight;
      restorePendingRef.current = true;
    }
    fetchNextPage();
  };

  const scrollToBottom = () => {
    const el = containerRef.current;
    if (!el) return;
    nearBottomRef.current = true;
    setAtBottom(true);
    el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  };

  if (isLoading && messages.length === 0) {
    return (
      <div className="flex flex-1 items-center justify-center bg-slate-50 dark:bg-[#0e1621]">
        <Loader2 className="h-7 w-7 animate-spin text-brand-500" />
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      onScroll={handleScroll}
      className="relative flex-1 overflow-y-auto bg-[linear-gradient(180deg,rgba(255,255,255,0)_0%,rgba(255,255,255,0)_100%)] bg-slate-50 px-3 py-4 dark:bg-[#0e1621] sm:px-6"
    >
      {hasNextPage ? (
        <div className="mb-3 flex justify-center">
          <button
            type="button"
            onClick={loadEarlier}
            disabled={isFetchingNextPage}
            className="inline-flex items-center gap-2 rounded-full bg-white px-3 py-1.5 text-xs font-medium text-slate-500 shadow-sm ring-1 ring-slate-200 transition hover:text-slate-700 disabled:opacity-60 dark:bg-[#1c2734] dark:text-slate-300 dark:ring-white/10 dark:hover:text-white"
          >
            {isFetchingNextPage ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
            Load earlier messages
          </button>
        </div>
      ) : null}

      {messages.length === 0 ? (
        <div className="flex h-full flex-col items-center justify-center py-16 text-center">
          <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-50 text-brand-500 dark:bg-brand-500/10 dark:text-brand-300">
            <MessageSquareDashed className="h-7 w-7" />
          </div>
          <p className="text-sm font-medium text-slate-600 dark:text-slate-300">No messages yet</p>
          <p className="mt-1 max-w-xs text-xs text-slate-400 dark:text-slate-500">
            Send {otherName || "them"} a message to start the conversation.
          </p>
        </div>
      ) : (
        <div className="mx-auto flex max-w-3xl flex-col gap-2">
          {messages.map((message, index) => {
            const previous = messages[index - 1];
            const showDay =
              !previous ||
              new Date(previous.createdAt).toDateString() !==
                new Date(message.createdAt).toDateString();
            return (
              <div key={message.id} className="flex flex-col gap-2">
                {showDay ? (
                  <div className="my-1 flex justify-center">
                    <span className="rounded-full bg-white/80 px-3 py-1 text-[11px] font-medium text-slate-500 shadow-sm ring-1 ring-slate-200/70 dark:bg-white/5 dark:text-slate-400 dark:ring-white/5">
                      {dayLabel(message.createdAt)}
                    </span>
                  </div>
                ) : null}
                <MessageBubble message={message} own={message.senderId === meId} />
              </div>
            );
          })}
        </div>
      )}

      {typing ? (
        <div className="mx-auto mt-2 flex max-w-3xl justify-start">
          <div className="rounded-2xl rounded-bl-md bg-white px-3 py-2 ring-1 ring-slate-200/70 dark:bg-[#1c2734] dark:ring-white/5">
            <TypingIndicator label={`${otherName} is typing`} />
          </div>
        </div>
      ) : null}

      <button
        type="button"
        onClick={scrollToBottom}
        className={cn(
          "sticky bottom-2 left-full ml-auto flex h-9 w-9 items-center justify-center rounded-full bg-white text-slate-500 shadow-panel ring-1 ring-slate-200 transition hover:text-slate-700 dark:bg-[#1c2734] dark:text-slate-300 dark:ring-white/10 dark:hover:text-white",
          atBottom ? "pointer-events-none opacity-0" : "opacity-100"
        )}
        aria-label="Scroll to latest"
      >
        <ArrowDown className="h-4 w-4" />
      </button>
    </div>
  );
}
