import type { InfiniteData } from "@tanstack/react-query";
import { API_URL } from "./api";
import type { MessageDto, MessagePage } from "../types/api";

export function cn(...values: Array<string | false | null | undefined>): string {
  return values.filter(Boolean).join(" ");
}

export function resolveMediaUrl(url?: string | null): string {
  if (!url) return "";
  if (/^https?:\/\//i.test(url) || url.startsWith("blob:") || url.startsWith("data:")) return url;
  if (url.startsWith("/")) return `${API_URL}${url}`;
  return `${API_URL}/${url}`;
}

export function messagePreview(message?: MessageDto | null): string {
  if (!message) return "No messages yet";
  if (message.type === "VOICE") return "Voice message";
  if (message.type === "VIDEO_NOTE") return "Video note";
  if (message.type === "CALL") return message.text ?? "Video call";
  if (message.type === "IMAGE") {
    return message.text || (message.attachments?.length === 1 ? "Photo" : "Photos");
  }
  if (message.type === "VIDEO") {
    return message.text || (message.attachments?.length === 1 ? "Video" : "Videos");
  }
  if (message.type === "FILE") {
    const count = message.attachments?.length ?? 0;
    return message.text || (count === 1 ? "File" : count > 1 ? `${count} files` : "File");
  }
  return message.text ?? "";
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  const exponent = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  const value = bytes / 1024 ** exponent;
  const rounded = value >= 10 || exponent === 0 ? Math.round(value) : Number(value.toFixed(1));
  return `${rounded} ${units[exponent]}`;
}

export function extensionForMime(mimeType: string): string {
  const mime = mimeType.toLowerCase();
  if (mime.startsWith("video/")) {
    if (mime.includes("webm")) return "webm";
    if (mime.includes("mp4")) return "mp4";
    if (mime.includes("quicktime")) return "mov";
    if (mime.includes("ogg")) return "ogv";
    return "webm";
  }
  if (mime.includes("webm")) return "webm";
  if (mime.includes("mp4") || mime.includes("m4a") || mime.includes("aac")) return "m4a";
  if (mime.includes("mpeg")) return "mp3";
  if (mime.includes("ogg")) return "ogg";
  if (mime.includes("wav")) return "wav";
  return "bin";
}

export function initials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

export function formatDuration(totalSeconds: number): string {
  const seconds = Math.max(0, Math.floor(totalSeconds || 0));
  const minutes = Math.floor(seconds / 60);
  return `${minutes}:${String(seconds % 60).padStart(2, "0")}`;
}

export function formatListTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const now = new Date();
  const sameDay = date.toDateString() === now.toDateString();
  if (sameDay) {
    return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  }
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (date.toDateString() === yesterday.toDateString()) return "Yesterday";
  return date.toLocaleDateString([], { month: "short", day: "numeric" });
}

export function formatMessageTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

export function clientId(prefix: string): string {
  const uuid =
    globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  return `${prefix}-${uuid}`.slice(0, 100);
}

export function averagePeaks(samples: number[], buckets = 48): number[] {
  if (samples.length === 0) return [];
  const size = Math.max(1, Math.ceil(samples.length / buckets));
  const result: number[] = [];
  for (let i = 0; i < samples.length; i += size) {
    const chunk = samples.slice(i, i + size);
    result.push(chunk.reduce((sum, value) => sum + value, 0) / chunk.length);
  }
  return result.slice(0, buckets).map((value) => Math.min(1, Math.max(0.08, value)));
}

export type MessageCache = InfiniteData<MessagePage, string | null>;

export function upsertMessage(data: MessageCache | undefined, message: MessageDto): MessageCache {
  if (!data) return { pages: [{ items: [message], nextCursor: null }], pageParams: [null] };
  const pages = data.pages.map((page) => ({ ...page, items: [...page.items] }));
  for (const page of pages) {
    const index = page.items.findIndex(
      (item) => item.id === message.id || (message.clientId && item.clientId === message.clientId)
    );
    if (index >= 0) {
      page.items[index] = message;
      return { ...data, pages };
    }
  }
  pages[0]?.items.unshift(message);
  return { ...data, pages };
}

export function removeMessage(
  data: MessageCache | undefined,
  messageId: string
): MessageCache | undefined {
  if (!data) return data;
  return {
    ...data,
    pages: data.pages.map((page) => ({
      ...page,
      items: page.items.filter((item) => item.id !== messageId)
    }))
  };
}

export function patchMessage(
  data: MessageCache | undefined,
  messageId: string,
  patch: Partial<MessageDto>
): MessageCache | undefined {
  if (!data) return data;
  return {
    ...data,
    pages: data.pages.map((page) => ({
      ...page,
      items: page.items.map((item) => (item.id === messageId ? { ...item, ...patch } : item))
    }))
  };
}
