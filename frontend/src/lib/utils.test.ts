import { describe, expect, it } from "vitest";
import { API_URL } from "./api";
import {
  averagePeaks,
  formatDuration,
  messagePreview,
  patchMessage,
  removeMessage,
  resolveMediaUrl,
  upsertMessage,
  type MessageCache
} from "./utils";
import type { MessageDto } from "../types/api";

function message(overrides: Partial<MessageDto> = {}): MessageDto {
  return {
    id: "m1",
    conversationId: "c1",
    senderId: "u1",
    type: "TEXT",
    text: "hello",
    status: "SENT",
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...overrides
  };
}

function cache(items: MessageDto[]): MessageCache {
  return { pages: [{ items, nextCursor: null }], pageParams: [null] };
}

describe("messagePreview", () => {
  it("describes each message kind", () => {
    expect(messagePreview(null)).toBe("No messages yet");
    expect(messagePreview(message({ text: "hi" }))).toBe("hi");
    expect(messagePreview(message({ type: "VOICE" }))).toBe("Voice message");
    expect(messagePreview(message({ type: "VIDEO_NOTE" }))).toBe("Video note");
    expect(messagePreview(message({ type: "CALL", text: "Missed video call" }))).toBe(
      "Missed video call"
    );
    expect(messagePreview(message({ type: "CALL", text: undefined }))).toBe("Video call");
  });
});

describe("formatDuration", () => {
  it("formats seconds as minutes and padded seconds", () => {
    expect(formatDuration(0)).toBe("0:00");
    expect(formatDuration(5)).toBe("0:05");
    expect(formatDuration(65)).toBe("1:05");
    expect(formatDuration(-10)).toBe("0:00");
  });
});

describe("averagePeaks", () => {
  it("returns an empty array without samples", () => {
    expect(averagePeaks([])).toEqual([]);
  });

  it("bounds the waveform to a fixed number of buckets", () => {
    const peaks = averagePeaks([0, 0.2, 0.5, 1, 0.4, 0.9], 4);
    expect(peaks.length).toBeLessThanOrEqual(4);
    for (const peak of peaks) {
      expect(peak).toBeGreaterThanOrEqual(0.08);
      expect(peak).toBeLessThanOrEqual(1);
    }
  });
});

describe("resolveMediaUrl", () => {
  it("leaves absolute and local object URLs untouched", () => {
    expect(resolveMediaUrl("https://cdn.example.com/a.webm")).toBe(
      "https://cdn.example.com/a.webm"
    );
    expect(resolveMediaUrl("blob:abc")).toBe("blob:abc");
  });

  it("prefixes API-relative media paths", () => {
    expect(resolveMediaUrl("/api/media/1")).toBe(`${API_URL}/api/media/1`);
    expect(resolveMediaUrl("api/media/1")).toBe(`${API_URL}/api/media/1`);
  });
});

describe("message cache helpers", () => {
  it("creates a cache when none exists", () => {
    const result = upsertMessage(undefined, message());
    expect(result.pages[0].items).toHaveLength(1);
  });

  it("replaces an existing message by id", () => {
    const result = upsertMessage(cache([message({ status: "SENT" })]), message({ status: "READ" }));
    expect(result.pages[0].items).toHaveLength(1);
    expect(result.pages[0].items[0].status).toBe("READ");
  });

  it("replaces an optimistic message by clientId", () => {
    const result = upsertMessage(
      cache([message({ id: "optimistic-1", clientId: "client-1" })]),
      message({ id: "real-1", clientId: "client-1" })
    );
    expect(result.pages[0].items).toHaveLength(1);
    expect(result.pages[0].items[0].id).toBe("real-1");
  });

  it("prepends new messages", () => {
    const result = upsertMessage(cache([message()]), message({ id: "m2" }));
    expect(result.pages[0].items.map((item) => item.id)).toEqual(["m2", "m1"]);
  });

  it("patches and removes messages", () => {
    const patched = patchMessage(cache([message()]), "m1", { status: "DELIVERED" });
    expect(patched?.pages[0].items[0].status).toBe("DELIVERED");
    const removed = removeMessage(cache([message()]), "m1");
    expect(removed?.pages[0].items).toHaveLength(0);
  });
});
