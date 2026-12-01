import { env } from "../../config/env.js";
import { HttpError } from "../../utils/http-error.js";

export type UploadKind = "VOICE" | "VIDEO_NOTE";

const allowedMime: Record<UploadKind, Set<string>> = {
  VOICE: new Set(["audio/webm", "audio/mp4", "audio/mpeg"]),
  VIDEO_NOTE: new Set(["video/webm", "video/mp4"])
};

const extensions: Record<string, string> = {
  "audio/webm": "webm",
  "audio/mp4": "m4a",
  "audio/mpeg": "mp3",
  "video/webm": "webm",
  "video/mp4": "mp4"
};

export function validateFileMime(mimeType: string, kind: UploadKind): void {
  if (!allowedMime[kind].has(mimeType.toLowerCase())) {
    throw new HttpError(415, `Unsupported ${kind.toLowerCase()} mime type`, "UNSUPPORTED_MIME_TYPE");
  }
}

export function extensionForMime(mimeType: string): string {
  return extensions[mimeType.toLowerCase()] ?? "bin";
}

export function maxBytesFor(kind: UploadKind): number {
  return kind === "VOICE" ? env.MAX_VOICE_BYTES : env.MAX_VIDEO_NOTE_BYTES;
}

export function validateDuration(raw: number, kind: UploadKind): number {
  const max = kind === "VOICE" ? env.MAX_VOICE_SECONDS : env.MAX_VIDEO_NOTE_SECONDS;
  const rounded = Math.round(raw);
  if (!Number.isFinite(rounded) || rounded <= 0) {
    throw new HttpError(400, "Invalid duration", "INVALID_DURATION");
  }
  if (rounded > max) {
    throw new HttpError(
      400,
      `Duration exceeds the ${max} second limit`,
      "INVALID_DURATION"
    );
  }
  return rounded;
}

export function parseWaveform(raw: unknown): number[] | null {
  if (raw === undefined || raw === null || raw === "") return null;
  if (typeof raw !== "string") return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    const values = parsed
      .filter((item): item is number => typeof item === "number" && Number.isFinite(item))
      .slice(0, 256)
      .map((item) => Math.min(1, Math.max(0, item)));
    return values.length > 0 ? values : null;
  } catch {
    return null;
  }
}
