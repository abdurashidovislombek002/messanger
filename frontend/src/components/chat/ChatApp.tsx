import { useEffect } from "react";
import { MessageCircle, Plus, X } from "lucide-react";
import { useAuth, useConfig } from "../../hooks/useAuth";
import { useCall } from "../../hooks/useCall";
import { useConnectionStatus } from "../../hooks/useConnectionStatus";
import { useConversations } from "../../hooks/useConversations";
import { useMessages } from "../../hooks/useMessages";
import { useRealtime } from "../../hooks/useRealtime";
import { cn } from "../../lib/utils";
import { useAuthStore } from "../../store/auth";
import { useCallStore } from "../../store/call";
import { useUiStore } from "../../store/ui";
import type { UserDto } from "../../types/api";
import { Button } from "../ui/Button";
import { CallOverlay } from "../call/CallOverlay";
import { ChatHeader } from "./ChatHeader";
import { Composer } from "./Composer";
import { MessageList } from "./MessageList";
import { SearchUsers } from "./SearchUsers";
import { Sidebar } from "./Sidebar";
import { Spinner } from "../ui/Spinner";

const DEFAULTS = {
  maxVoiceSeconds: 300,
  maxVideoNoteSeconds: 60,
  maxVoiceBytes: 15_000_000,
  maxVideoNoteBytes: 50_000_000,
  maxImageBytes: 10_000_000,
  maxVideoBytes: 100_000_000,
  maxFileBytes: 25_000_000,
  maxAttachments: 10
};

export function ChatApp() {
  const { logout } = useAuth();
  const currentUser = useAuthStore((state) => state.user);
  const activeId = useUiStore((state) => state.activeConversationId);
  const setActiveConversation = useUiStore((state) => state.setActiveConversation);
  const isSearchOpen = useUiStore((state) => state.isSearchOpen);
  const setSearchOpen = useUiStore((state) => state.setSearchOpen);
  const typingByConversation = useUiStore((state) => state.typingByConversation);
  const callBusy = useCallStore((state) => Boolean(state.active || state.incoming));
  const toast = useUiStore((state) => state.toast);
  const clearToast = useUiStore((state) => state.clearToast);

  const { conversations, isLoading, isCreating, selectConversation, startConversation } =
    useConversations();
  const configQuery = useConfig();
  const call = useCall();
  const connection = useConnectionStatus();
  useRealtime();

  const activeConversation =
    conversations.find((conversation) => conversation.id === activeId) ?? null;
  const messages = useMessages(activeConversation?.id ?? null);

  const config = configQuery.data;
  const limits = {
    maxVoiceSeconds: config?.maxVoiceSeconds ?? DEFAULTS.maxVoiceSeconds,
    maxVideoNoteSeconds: config?.maxVideoNoteSeconds ?? DEFAULTS.maxVideoNoteSeconds,
    maxVoiceBytes: config?.maxVoiceBytes ?? DEFAULTS.maxVoiceBytes,
    maxVideoNoteBytes: config?.maxVideoNoteBytes ?? DEFAULTS.maxVideoNoteBytes,
    maxImageBytes: config?.maxImageBytes ?? DEFAULTS.maxImageBytes,
    maxVideoBytes: config?.maxVideoBytes ?? DEFAULTS.maxVideoBytes,
    maxFileBytes: config?.maxFileBytes ?? DEFAULTS.maxFileBytes,
    maxAttachments: config?.maxAttachments ?? DEFAULTS.maxAttachments
  };

  useEffect(() => {
    if (activeId && !isLoading && conversations.length > 0 && !activeConversation) {
      setActiveConversation(conversations[0]?.id ?? null);
    }
  }, [activeId, isLoading, conversations, activeConversation, setActiveConversation]);

  const handleSelectUser = (user: UserDto) => {
    setSearchOpen(false);
    void startConversation(user.username);
  };

  const meId = currentUser?.id ?? "";
  const isTyping = activeId ? Boolean(typingByConversation[activeId]) : false;

  return (
    <div className="flex h-full w-full overflow-hidden bg-slate-50 dark:bg-[#0e1621]">
      <div
        className={cn("h-full w-full shrink-0 md:w-[340px]", activeId ? "hidden md:flex" : "flex")}
      >
        <Sidebar
          conversations={conversations}
          activeId={activeId}
          isLoading={isLoading}
          currentUser={currentUser}
          onSelect={selectConversation}
          onNewChat={() => setSearchOpen(true)}
          onLogout={logout}
        />
      </div>

      <main
        className={cn(
          "relative h-full min-w-0 flex-1 flex-col",
          activeConversation ? "flex" : "hidden md:flex"
        )}
      >
        {activeConversation ? (
          <>
            <ChatHeader
              conversation={activeConversation}
              typing={isTyping}
              onBack={() => setActiveConversation(null)}
              onStartCall={(peerId) => void call.startCall(peerId)}
              callDisabled={callBusy}
            />
            <MessageList
              conversationId={activeConversation.id}
              messages={messages.messages}
              isLoading={messages.isLoading}
              isFetchingNextPage={messages.isFetchingNextPage}
              hasNextPage={Boolean(messages.hasNextPage)}
              fetchNextPage={() => void messages.fetchNextPage()}
              typing={isTyping}
              meId={meId}
              otherName={
                activeConversation.otherUser.displayName || activeConversation.otherUser.username
              }
            />
            <Composer
              conversationId={activeConversation.id}
              onSendText={messages.sendText}
              onSendVoice={messages.sendVoice}
              onSendVideo={messages.sendVideo}
              onSendAttachments={messages.sendAttachments}
              maxVoiceSeconds={limits.maxVoiceSeconds}
              maxVideoNoteSeconds={limits.maxVideoNoteSeconds}
              maxVoiceBytes={limits.maxVoiceBytes}
              maxVideoNoteBytes={limits.maxVideoNoteBytes}
              maxImageBytes={limits.maxImageBytes}
              maxVideoBytes={limits.maxVideoBytes}
              maxFileBytes={limits.maxFileBytes}
              maxAttachments={limits.maxAttachments}
            />
          </>
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center gap-4 bg-slate-50 px-6 text-center dark:bg-[#0e1621]">
            <div className="flex h-20 w-20 items-center justify-center rounded-3xl bg-brand-500/10 text-brand-500 dark:text-brand-300">
              <MessageCircle className="h-10 w-10" />
            </div>
            <div>
              <h1 className="text-xl font-semibold text-slate-800 dark:text-white">
                Pick up a conversation
              </h1>
              <p className="mt-1 max-w-sm text-sm text-slate-500 dark:text-slate-400">
                Choose a chat from the sidebar or start a new one. Voice and video notes are just a
                tap away.
              </p>
            </div>
            <Button variant="primary" onClick={() => setSearchOpen(true)}>
              <Plus className="h-4 w-4" /> New message
            </Button>
            {isLoading ? <Spinner size="sm" /> : null}
          </div>
        )}
      </main>

      <SearchUsers
        open={isSearchOpen}
        onClose={() => setSearchOpen(false)}
        onSelect={handleSelectUser}
        isCreating={isCreating}
      />

      <CallOverlay actions={call} conversations={conversations} />

      {!connection.online || !connection.connected ? (
        <div className="pointer-events-none fixed bottom-4 left-1/2 z-[55] -translate-x-1/2 rounded-full bg-slate-900/95 px-4 py-2 text-xs font-medium text-white shadow-panel dark:bg-[#24303f]">
          {connection.online ? "Reconnecting..." : "You are offline"}
        </div>
      ) : null}

      {toast ? (
        <div className="pointer-events-none fixed left-1/2 top-4 z-[60] flex -translate-x-1/2 items-center gap-3 rounded-full bg-slate-900/95 py-2 pl-4 pr-2 text-sm text-white shadow-panel dark:bg-[#24303f]">
          <span className="max-w-[70vw] truncate">{toast.message}</span>
          <button
            type="button"
            onClick={() => clearToast(toast.id)}
            className="pointer-events-auto flex h-6 w-6 items-center justify-center rounded-full bg-white/10 transition hover:bg-white/20"
            aria-label="Dismiss notification"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : null}
    </div>
  );
}
