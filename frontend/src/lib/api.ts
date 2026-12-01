import { useAuthStore } from "../store/auth";
import type {
  AppConfig,
  AuthResponse,
  CallLogDto,
  ConversationDto,
  MessageDto,
  MessagePage,
  TokenPair,
  UserDto
} from "../types/api";

export const API_URL = (import.meta.env.VITE_API_URL || "http://localhost:3000").replace(
  /\/+$/,
  ""
);

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code: string,
    readonly details?: unknown
  ) {
    super(message);
    this.name = "ApiError";
  }
}

type ApiOptions = RequestInit & { skipRefresh?: boolean };

function errorFromBody(body: unknown, status: number): ApiError {
  const shaped = body as {
    error?: { code?: unknown; message?: unknown; details?: unknown };
  } | null;
  const error = shaped?.error;
  if (error && typeof error === "object") {
    return new ApiError(
      typeof error.message === "string" ? error.message : "Request failed",
      status,
      typeof error.code === "string" ? error.code : "UNKNOWN",
      error.details
    );
  }
  return new ApiError("Request failed", status, "UNKNOWN", body);
}

async function readBody(response: Response): Promise<unknown> {
  const text = await response.text();
  if (!text) return null;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return text;
  }
}

let refreshInFlight: Promise<TokenPair> | null = null;

function refreshTokens(): Promise<TokenPair> {
  // One refresh serves every request that failed during the same access-token window.
  if (!refreshInFlight) {
    refreshInFlight = performRefresh().finally(() => {
      refreshInFlight = null;
    });
  }
  return refreshInFlight;
}

async function performRefresh(): Promise<TokenPair> {
  const refreshToken = useAuthStore.getState().refreshToken;
  if (!refreshToken) throw new ApiError("Session expired", 401, "UNAUTHORIZED");

  const response = await fetch(`${API_URL}/api/auth/refresh`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ refreshToken })
  });
  const body = await readBody(response);
  if (!response.ok) {
    useAuthStore.getState().logout();
    throw errorFromBody(body, response.status);
  }
  const tokens = body as TokenPair;
  useAuthStore.getState().setTokens(tokens);
  return tokens;
}

async function request<T>(path: string, options: ApiOptions = {}): Promise<T> {
  const { skipRefresh = false, ...init } = options;
  const headers = new Headers(init.headers);
  const isBinary = init.body instanceof FormData || init.body instanceof Blob;
  if (init.body !== undefined && !isBinary && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  const token = useAuthStore.getState().accessToken;
  if (token) headers.set("Authorization", `Bearer ${token}`);

  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}`, { ...init, headers });
  } catch {
    throw new ApiError("Network error. Check your connection.", 0, "NETWORK");
  }

  if (response.status === 401 && !skipRefresh && !path.startsWith("/api/auth/")) {
    await refreshTokens();
    return request<T>(path, { ...options, skipRefresh: true });
  }

  const body = await readBody(response);
  if (!response.ok) throw errorFromBody(body, response.status);
  return body as T;
}

export function getConfig(): Promise<AppConfig> {
  return request<AppConfig>("/api/config", { skipRefresh: true });
}

export function register(input: {
  username: string;
  email: string;
  password: string;
  displayName?: string;
}): Promise<AuthResponse> {
  return request<AuthResponse>("/api/auth/register", {
    method: "POST",
    body: JSON.stringify(input),
    skipRefresh: true
  });
}

export function login(input: { emailOrUsername: string; password: string }): Promise<AuthResponse> {
  return request<AuthResponse>("/api/auth/login", {
    method: "POST",
    body: JSON.stringify(input),
    skipRefresh: true
  });
}

export function logout(refreshToken: string): Promise<{ ok: true }> {
  return request<{ ok: true }>("/api/auth/logout", {
    method: "POST",
    body: JSON.stringify({ refreshToken }),
    skipRefresh: true
  });
}

export function getMe(): Promise<UserDto> {
  return request<UserDto>("/api/users/me");
}

export function searchUsers(query: string): Promise<UserDto[]> {
  return request<UserDto[]>(`/api/users/search?q=${encodeURIComponent(query)}`);
}

export function getConversations(): Promise<ConversationDto[]> {
  return request<ConversationDto[]>("/api/conversations");
}

export function createConversation(username: string): Promise<ConversationDto> {
  return request<ConversationDto>("/api/conversations", {
    method: "POST",
    body: JSON.stringify({ username })
  });
}

export function getMessages(
  conversationId: string,
  cursor?: string | null,
  limit = 30
): Promise<MessagePage> {
  const params = new URLSearchParams({ limit: String(limit) });
  if (cursor) params.set("cursor", cursor);
  return request<MessagePage>(`/api/conversations/${conversationId}/messages?${params.toString()}`);
}

export function markConversationRead(conversationId: string): Promise<{ ok: true }> {
  return request<{ ok: true }>(`/api/conversations/${conversationId}/read`, { method: "POST" });
}

export function sendTextMessage(input: {
  conversationId: string;
  text: string;
  clientId?: string;
}): Promise<MessageDto> {
  return request<MessageDto>("/api/messages/text", {
    method: "POST",
    body: JSON.stringify(input)
  });
}

export interface MediaUpload {
  conversationId: string;
  file: Blob;
  filename: string;
  duration: number;
  waveform?: number[] | null;
  clientId?: string;
}

function uploadBody(input: MediaUpload): FormData {
  const form = new FormData();
  form.append("conversationId", input.conversationId);
  form.append("duration", String(Math.round(input.duration)));
  if (input.waveform) form.append("waveform", JSON.stringify(input.waveform));
  if (input.clientId) form.append("clientId", input.clientId);
  form.append("file", input.file, input.filename);
  return form;
}

export function sendVoiceNote(input: MediaUpload): Promise<MessageDto> {
  return request<MessageDto>("/api/messages/voice", {
    method: "POST",
    body: uploadBody(input)
  });
}

export function sendVideoNote(input: MediaUpload): Promise<MessageDto> {
  return request<MessageDto>("/api/messages/video-note", {
    method: "POST",
    body: uploadBody(input)
  });
}

export function getMediaUrl(mediaId: string): Promise<{ url: string; expiresAt: string }> {
  return request<{ url: string; expiresAt: string }>(`/api/media/${mediaId}/url`);
}

export function getCallLogs(): Promise<CallLogDto[]> {
  return request<CallLogDto[]>("/api/calls/logs");
}
