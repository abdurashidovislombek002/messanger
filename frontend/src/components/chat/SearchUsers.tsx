import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Search, UserRoundPlus } from "lucide-react";
import { searchUsers } from "../../lib/api";
import { queryKeys } from "../../lib/queryClient";
import { cn } from "../../lib/utils";
import { useAuthStore } from "../../store/auth";
import type { UserDto } from "../../types/api";
import { Avatar } from "../ui/Avatar";
import { Modal } from "../ui/Modal";
import { Spinner } from "../ui/Spinner";

export interface SearchUsersProps {
  open: boolean;
  onClose: () => void;
  onSelect: (user: UserDto) => void;
  isCreating?: boolean;
}

export function SearchUsers({ open, onClose, onSelect, isCreating = false }: SearchUsersProps) {
  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");
  const meId = useAuthStore((state) => state.user?.id);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(query.trim()), 250);
    return () => window.clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    if (!open) {
      setQuery("");
      setDebounced("");
    }
  }, [open]);

  const results = useQuery({
    queryKey: queryKeys.users(debounced),
    queryFn: () => searchUsers(debounced),
    enabled: open && debounced.length >= 1,
    staleTime: 10_000
  });

  const people = (results.data ?? []).filter((user) => user.id !== meId);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="New message"
      description="Find someone by username or name."
    >
      <div className="space-y-4">
        <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 dark:border-white/10 dark:bg-black/20">
          <Search className="h-4 w-4 text-slate-400" />
          <input
            autoFocus
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search people…"
            className="h-11 w-full bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400 dark:text-white dark:placeholder:text-slate-500"
          />
          {results.isFetching ? <Spinner size="sm" /> : null}
        </div>

        <div className="min-h-[120px]">
          {debounced.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-10 text-center">
              <div className="mb-2 flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-400 dark:bg-white/5 dark:text-slate-500">
                <UserRoundPlus className="h-6 w-6" />
              </div>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Start typing to search for people.
              </p>
            </div>
          ) : results.isLoading ? (
            <div className="flex items-center justify-center py-10">
              <Spinner size="md" />
            </div>
          ) : people.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
              No people found for “{debounced}”.
            </div>
          ) : (
            <ul className="space-y-1">
              {people.map((user) => (
                <li key={user.id}>
                  <button
                    type="button"
                    disabled={isCreating}
                    onClick={() => onSelect(user)}
                    className={cn(
                      "flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left transition hover:bg-slate-100 disabled:opacity-60 dark:hover:bg-white/5"
                    )}
                  >
                    <Avatar
                      name={user.displayName || user.username}
                      src={user.avatarUrl}
                      online={user.isOnline}
                      showStatus
                      size="md"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-slate-800 dark:text-slate-100">
                        {user.displayName || user.username}
                      </p>
                      <p className="truncate text-xs text-slate-400 dark:text-slate-500">
                        @{user.username}
                      </p>
                    </div>
                    {user.isOnline ? (
                      <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-300">
                        Online
                      </span>
                    ) : null}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </Modal>
  );
}
