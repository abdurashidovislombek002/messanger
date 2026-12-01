import { create } from "zustand";
import type { Theme } from "../types/api";

const THEME_KEY = "messenger:theme";

function initialTheme(): Theme {
  try {
    const stored = localStorage.getItem(THEME_KEY);
    if (stored === "light" || stored === "dark") return stored;
  } catch {
    // Fall through to the OS preference.
  }
  return typeof matchMedia === "function" && matchMedia("(prefers-color-scheme: light)").matches
    ? "light"
    : "dark";
}

export function applyTheme(theme: Theme): void {
  document.documentElement.classList.toggle("dark", theme === "dark");
  document.documentElement.style.colorScheme = theme;
}

interface Toast {
  id: number;
  message: string;
}

interface UiState {
  activeConversationId: string | null;
  theme: Theme;
  searchQuery: string;
  isSearchOpen: boolean;
  typingByConversation: Record<string, boolean>;
  toast: Toast | null;
  setActiveConversation: (id: string | null) => void;
  setTheme: (theme: Theme) => void;
  toggleTheme: () => void;
  setSearchQuery: (query: string) => void;
  setSearchOpen: (open: boolean) => void;
  setTyping: (conversationId: string, isTyping: boolean) => void;
  showToast: (message: string) => void;
  clearToast: (id: number) => void;
}

let toastSequence = 0;

export const useUiStore = create<UiState>((set, get) => ({
  activeConversationId: null,
  theme: initialTheme(),
  searchQuery: "",
  isSearchOpen: false,
  typingByConversation: {},
  toast: null,
  setActiveConversation: (activeConversationId) => set({ activeConversationId }),
  setTheme: (theme) => {
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      // Theme still applies for this session.
    }
    applyTheme(theme);
    set({ theme });
  },
  toggleTheme: () => get().setTheme(get().theme === "dark" ? "light" : "dark"),
  setSearchQuery: (searchQuery) => set({ searchQuery }),
  setSearchOpen: (isSearchOpen) => set({ isSearchOpen }),
  setTyping: (conversationId, isTyping) =>
    set((state) => ({
      typingByConversation: { ...state.typingByConversation, [conversationId]: isTyping }
    })),
  showToast: (message) => {
    const toast = { id: ++toastSequence, message };
    set({ toast });
    window.setTimeout(() => {
      if (get().toast?.id === toast.id) set({ toast: null });
    }, 4000);
  },
  clearToast: (id) => set((state) => (state.toast?.id === id ? { toast: null } : state))
}));
