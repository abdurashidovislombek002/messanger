import { beforeEach, describe, expect, it } from "vitest";
import type { AuthResponse } from "../types/api";
import { useAuthStore } from "./auth";

const session: AuthResponse = {
  accessToken: "access-1",
  refreshToken: "refresh-1",
  user: {
    id: "u1",
    username: "alice",
    displayName: "Alice",
    createdAt: "2026-01-01T00:00:00.000Z"
  }
};

describe("auth store", () => {
  beforeEach(() => {
    localStorage.clear();
    useAuthStore.getState().logout();
  });

  it("persists a session and marks the user authenticated", () => {
    useAuthStore.getState().setSession(session);
    const state = useAuthStore.getState();
    expect(state.isAuthenticated).toBe(true);
    expect(state.accessToken).toBe("access-1");
    expect(state.user?.username).toBe("alice");
    expect(localStorage.getItem("messenger:accessToken")).toBe("access-1");
    expect(localStorage.getItem("messenger:refreshToken")).toBe("refresh-1");
  });

  it("rotates tokens without dropping the user", () => {
    useAuthStore.getState().setSession(session);
    useAuthStore.getState().setTokens({ accessToken: "access-2", refreshToken: "refresh-2" });
    const state = useAuthStore.getState();
    expect(state.accessToken).toBe("access-2");
    expect(state.refreshToken).toBe("refresh-2");
    expect(state.user?.id).toBe("u1");
  });

  it("clears the session on logout", () => {
    useAuthStore.getState().setSession(session);
    useAuthStore.getState().logout();
    const state = useAuthStore.getState();
    expect(state.isAuthenticated).toBe(false);
    expect(state.accessToken).toBeNull();
    expect(state.user).toBeNull();
    expect(localStorage.getItem("messenger:accessToken")).toBeNull();
  });
});
