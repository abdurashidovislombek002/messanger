import { create } from "zustand";
import type { AuthResponse, TokenPair, UserDto } from "../types/api";

const STORAGE = {
  accessToken: "messenger:accessToken",
  refreshToken: "messenger:refreshToken",
  user: "messenger:user"
} as const;

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string | null): void {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // Storage may be unavailable in private browsing; keep the in-memory session.
  }
}

function storedUser(): UserDto | null {
  const raw = read(STORAGE.user);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as UserDto;
  } catch {
    return null;
  }
}

interface AuthState {
  accessToken: string | null;
  refreshToken: string | null;
  user: UserDto | null;
  isAuthenticated: boolean;
  setSession: (session: AuthResponse) => void;
  setTokens: (tokens: TokenPair) => void;
  setUser: (user: UserDto) => void;
  logout: () => void;
}

const initialAccessToken = read(STORAGE.accessToken);
const initialRefreshToken = read(STORAGE.refreshToken);

export const useAuthStore = create<AuthState>((set) => ({
  accessToken: initialAccessToken,
  refreshToken: initialRefreshToken,
  user: storedUser(),
  isAuthenticated: Boolean(initialAccessToken && initialRefreshToken),
  setSession: (session) => {
    write(STORAGE.accessToken, session.accessToken);
    write(STORAGE.refreshToken, session.refreshToken);
    write(STORAGE.user, JSON.stringify(session.user));
    set({
      accessToken: session.accessToken,
      refreshToken: session.refreshToken,
      user: session.user,
      isAuthenticated: true
    });
  },
  setTokens: (tokens) => {
    write(STORAGE.accessToken, tokens.accessToken);
    write(STORAGE.refreshToken, tokens.refreshToken);
    set({ accessToken: tokens.accessToken, refreshToken: tokens.refreshToken });
  },
  setUser: (user) => {
    write(STORAGE.user, JSON.stringify(user));
    set({ user });
  },
  logout: () => {
    Object.values(STORAGE).forEach((key) => write(key, null));
    set({
      accessToken: null,
      refreshToken: null,
      user: null,
      isAuthenticated: false
    });
  }
}));
