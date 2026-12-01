import { LogOut, MessageCircle, Plus } from "lucide-react";
import { cn } from "../../lib/utils";
import type { ConversationDto, UserDto } from "../../types/api";
import { Avatar } from "../ui/Avatar";
import { Button } from "../ui/Button";
import { ThemeToggle } from "../ui/ThemeToggle";
import { ConversationList } from "./ConversationList";

export interface SidebarProps {
  conversations: ConversationDto[];
  activeId: string | null;
  isLoading: boolean;
  currentUser: UserDto | null;
  onSelect: (conversationId: string) => void;
  onNewChat: () => void;
  onLogout: () => void;
  className?: string;
}

export function Sidebar({
  conversations,
  activeId,
  isLoading,
  currentUser,
  onSelect,
  onNewChat,
  onLogout,
  className
}: SidebarProps) {
  const name = currentUser?.displayName || currentUser?.username || "You";
  const totalUnread = conversations.reduce(
    (sum, conversation) => sum + conversation.unreadCount,
    0
  );

  return (
    <aside
      className={cn(
        "flex h-full w-full flex-col border-r border-slate-200/80 bg-white dark:border-white/5 dark:bg-[#17212b] md:w-[340px]",
        className
      )}
    >
      <div className="flex items-center justify-between gap-2 px-4 pb-2 pt-4">
        <div className="flex items-center gap-2">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-500 text-white">
            <MessageCircle className="h-5 w-5" />
          </span>
          <div>
            <p className="text-sm font-bold text-slate-900 dark:text-white">Messenger</p>
            <p className="text-[11px] text-slate-400 dark:text-slate-500">
              {totalUnread > 0 ? `${totalUnread} unread` : "All caught up"}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1">
          <ThemeToggle />
          <Button
            variant="icon"
            size="md"
            onClick={onLogout}
            aria-label="Sign out"
            title="Sign out"
          >
            <LogOut className="h-5 w-5" />
          </Button>
        </div>
      </div>

      <div className="px-4 pb-3">
        <button
          type="button"
          onClick={onNewChat}
          className="flex w-full items-center gap-3 rounded-2xl bg-slate-100 px-3 py-2.5 text-left transition hover:bg-slate-200/80 dark:bg-black/20 dark:hover:bg-black/30"
        >
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-brand-500 text-white">
            <Plus className="h-5 w-5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold text-slate-800 dark:text-slate-100">
              New message
            </span>
            <span className="block text-xs text-slate-400 dark:text-slate-500">
              Search people by username
            </span>
          </span>
        </button>
      </div>

      <ConversationList
        conversations={conversations}
        activeId={activeId}
        isLoading={isLoading}
        onSelect={onSelect}
      />

      <div className="flex items-center gap-3 border-t border-slate-200/80 px-4 py-3 dark:border-white/5">
        <Avatar name={name} src={currentUser?.avatarUrl} online showStatus size="sm" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-slate-800 dark:text-slate-100">
            {name}
          </p>
          <p className="truncate text-xs text-slate-400 dark:text-slate-500">
            @{currentUser?.username ?? "account"}
          </p>
        </div>
      </div>
    </aside>
  );
}
