import { extname } from "node:path";
import { Transform } from "node:stream";
import { env } from "../../config/env.js";
import { HttpError } from "../../utils/http-error.js";

export type AttachmentKind = "IMAGE" | "VIDEO" | "FILE";

export type DetectedFile = {
  kind: AttachmentKind;
  mimeType: string;
  extension: string;
};

const DANGEROUS_EXTENSIONS = new Set([
  ".app",
  ".apk",
  ".bat",
  ".bin",
  ".cjs",
  ".cmd",
  ".com",
  ".cpl",
  ".dll",
  ".dmg",
  ".exe",
  ".gadget",
  ".htm",
  ".html",
  ".hta",
  ".iso",
  ".jar",
  ".js",
  ".jse",
  ".jsx",
  ".lnk",
  ".mjs",
  ".msi",
  ".msp",
  ".ps1",
  ".psm1",
  ".py",
  ".rb",
  ".reg",
  ".scr",
  ".sh",
  ".svg",
  ".ts",
  ".tsx",
  ".vb",
  ".vbe",
  ".vbs",
  ".ws",
  ".wsf",
  ".xhtml",
  ".xml"
]);

const MIME_EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/gif": "gif",
  "image/webp": "webp",
  "image/avif": "avif",
  "video/mp4": "mp4",
  "video/webm": "webm",
  "application/pdf": "pdf",
  "application/zip": "zip",
  "application/vnd.rar": "rar",
  "application/x-7z-compressed": "7z",
  "application/gzip": "gz",
  "application/msword": "doc",
  "application/rtf": "rtf",
  "audio/mpeg": "mp3",
  "audio/wav": "wav",
  "audio/ogg": "ogg",
  "audio/mp4": "m4a",
  "text/plain": "txt"
};

const IMAGE_MIMES = new Set([
  "image/jpeg",
  "image/png",
  "image/gif",
  "image/webp",
  "image/avif"
]);
const VIDEO_MIMES = new Set(["video/mp4", "video/webm"]);

function startsWith(buffer: Buffer, bytes: number[]): boolean {
  if (buffer.length < bytes.length) return false;
  return bytes.every((byte, index) => buffer[index] === byte);
}

function ascii(buffer: Buffer, start: number, end: number): string {
  return buffer.subarray(start, end).toString("latin1");
}

function hasTextMarker(buffer: Buffer, marker: string): boolean {
  return buffer.includes(Buffer.from(marker, "latin1"));
}

function looksLikeMarkup(text: string): boolean {
  const start = text.trimStart().slice(0, 80).toLowerCase();
  return (
    start.startsWith("<svg") ||
    start.startsWith("<html") ||
    start.startsWith("<!doctype") ||
    start.startsWith("<?xml") ||
    start.startsWith("<script")
  );
}

function detectFromMagic(buffer: Buffer): DetectedFile | null {
  if (buffer.length === 0) return null;

  if (startsWith(buffer, [0xff, 0xd8, 0xff])) {
    return { kind: "IMAGE", mimeType: "image/jpeg", extension: "jpg" };
  }
  if (startsWith(buffer, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
    return { kind: "IMAGE", mimeType: "image/png", extension: "png" };
  }
  if (ascii(buffer, 0, 6) === "GIF87a" || ascii(buffer, 0, 6) === "GIF89a") {
    return { kind: "IMAGE", mimeType: "image/gif", extension: "gif" };
  }
  if (ascii(buffer, 0, 4) === "RIFF" && ascii(buffer, 8, 12) === "WEBP") {
    return { kind: "IMAGE", mimeType: "image/webp", extension: "webp" };
  }
  if (ascii(buffer, 4, 8) === "ftyp") {
    const brand = ascii(buffer, 8, 12);
    if (brand === "avif" || brand === "avis") {
      return { kind: "IMAGE", mimeType: "image/avif", extension: "avif" };
    }
    if (brand === "M4A " || brand === "M4B " || brand === "M4P ") {
      return { kind: "FILE", mimeType: "audio/mp4", extension: "m4a" };
    }
    if (
      ["isom", "iso2", "iso3", "iso4", "iso5", "iso6", "mp41", "mp42", "avc1", "dash", "m4v "].includes(
        brand
      )
    ) {
      return { kind: "VIDEO", mimeType: "video/mp4", extension: "mp4" };
    }
  }
  if (startsWith(buffer, [0x1a, 0x45, 0xdf, 0xa3])) {
    if (hasTextMarker(buffer, "webm")) {
      return { kind: "VIDEO", mimeType: "video/webm", extension: "webm" };
    }
    return null;
  }
  if (ascii(buffer, 0, 4) === "OggS") {
    if (hasTextMarker(buffer, "theora")) {
      return { kind: "FILE", mimeType: "video/ogg", extension: "ogv" };
    }
    return { kind: "FILE", mimeType: "audio/ogg", extension: "ogg" };
  }
  if (ascii(buffer, 0, 4) === "RIFF" && ascii(buffer, 8, 12) === "WAVE") {
    return { kind: "FILE", mimeType: "audio/wav", extension: "wav" };
  }
  if (ascii(buffer, 0, 3) === "ID3" || startsWith(buffer, [0xff, 0xfb]) || startsWith(buffer, [0xff, 0xf3])) {
    return { kind: "FILE", mimeType: "audio/mpeg", extension: "mp3" };
  }
  if (ascii(buffer, 0, 5) === "%PDF-") {
    return { kind: "FILE", mimeType: "application/pdf", extension: "pdf" };
  }
  if (startsWith(buffer, [0x50, 0x4b, 0x03, 0x04]) || startsWith(buffer, [0x50, 0x4b, 0x05, 0x06])) {
    return { kind: "FILE", mimeType: "application/zip", extension: "zip" };
  }
  if (ascii(buffer, 0, 4) === "Rar!") {
    return { kind: "FILE", mimeType: "application/vnd.rar", extension: "rar" };
  }
  if (startsWith(buffer, [0x37, 0x7a, 0xbc, 0xaf, 0x27, 0x1c])) {
    return { kind: "FILE", mimeType: "application/x-7z-compressed", extension: "7z" };
  }
  if (startsWith(buffer, [0x1f, 0x8b])) {
    return { kind: "FILE", mimeType: "application/gzip", extension: "gz" };
  }
  if (startsWith(buffer, [0xd0, 0xcf, 0x11, 0xe0])) {
    return { kind: "FILE", mimeType: "application/msword", extension: "doc" };
  }
  if (ascii(buffer, 0, 5) === "{\\rtf") {
    return { kind: "FILE", mimeType: "application/rtf", extension: "rtf" };
  }
  if (startsWith(buffer, [0x7f, 0x45, 0x4c, 0x46]) || startsWith(buffer, [0x4d, 0x5a])) {
    return null;
  }

  if (!buffer.includes(0)) {
    const text = buffer.toString("utf8");
    if (!text.includes("\ufffd") && !looksLikeMarkup(text)) {
      return { kind: "FILE", mimeType: "text/plain", extension: "txt" };
    }
  }
  return null;
}

const KIND_MIMES: Record<AttachmentKind, Set<string>> = {
  IMAGE: IMAGE_MIMES,
  VIDEO: VIDEO_MIMES,
  FILE: new Set(Object.keys(MIME_EXTENSIONS).filter((mime) => !IMAGE_MIMES.has(mime) && !VIDEO_MIMES.has(mime)))
};

export function normalizeMimeType(value: string): string {
  return value.split(";")[0]?.trim().toLowerCase() ?? "";
}

export function sanitizeFilename(value: string | undefined): string {
  const basename = (value ?? "").split(/[\\/]/).pop() ?? "";
  const cleaned = basename
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f<>:"|?*]/g, "_")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 180);
  return cleaned || "file";
}

export function assertSafeFilename(filename: string): void {
  const extension = extname(filename).toLowerCase();
  if (DANGEROUS_EXTENSIONS.has(extension)) {
    throw new HttpError(415, "This file type is not allowed", "UNSUPPORTED_FILE_TYPE");
  }
}

export function detectAttachment(buffer: Buffer, declaredMime: string): DetectedFile {
  const detected = detectFromMagic(buffer);
  if (!detected) {
    throw new HttpError(415, "Unsupported or unrecognized file type", "UNSUPPORTED_FILE_TYPE");
  }
  if (!KIND_MIMES[detected.kind].has(detected.mimeType)) {
    throw new HttpError(415, "This file type is not allowed", "UNSUPPORTED_FILE_TYPE");
  }

  const declared = normalizeMimeType(declaredMime);
  if (
    (detected.kind === "IMAGE" && declared.startsWith("video/")) ||
    (detected.kind === "VIDEO" && declared.startsWith("image/")) ||
    (detected.kind === "FILE" && (declared.startsWith("image/") || declared.startsWith("video/")))
  ) {
    throw new HttpError(415, "File content does not match its declared type", "MIME_MISMATCH");
  }
  return detected;
}

export function maxBytesForAttachment(kind: AttachmentKind): number {
  if (kind === "IMAGE") return env.MAX_IMAGE_BYTES;
  if (kind === "VIDEO") return env.MAX_VIDEO_BYTES;
  return env.MAX_FILE_BYTES;
}

export function extensionForAttachment(mimeType: string): string {
  return MIME_EXTENSIONS[mimeType] ?? "bin";
}

export class FileSniffer extends Transform {
  private buffer = Buffer.alloc(0);
  private size = 0;
  private limit = Math.max(env.MAX_IMAGE_BYTES, env.MAX_VIDEO_BYTES, env.MAX_FILE_BYTES);
  private detected: DetectedFile | null = null;

  constructor(
    private readonly declaredMime: string,
    private readonly onDetected: (file: DetectedFile) => void
  ) {
    super();
  }

  private inspect(): void {
    const detected = detectAttachment(this.buffer, this.declaredMime);
    this.detected = detected;
    this.limit = maxBytesForAttachment(detected.kind);
    this.onDetected(detected);
    if (this.size > this.limit) {
      throw new HttpError(413, "Uploaded file is too large", "FILE_TOO_LARGE");
    }
  }

  override _transform(
    chunk: Buffer,
    _encoding: BufferEncoding,
    callback: (error?: Error | null, data?: Buffer) => void
  ): void {
    this.size += chunk.length;
    try {
      if (!this.detected && this.buffer.length < 64) {
        this.buffer = Buffer.concat([this.buffer, chunk]);
        if (this.buffer.length < 64) {
          callback();
          return;
        }
        this.inspect();
        const data = this.buffer;
        this.buffer = Buffer.alloc(0);
        callback(null, data);
        return;
      }
      if (!this.detected) this.inspect();
      if (this.size > this.limit) {
        throw new HttpError(413, "Uploaded file is too large", "FILE_TOO_LARGE");
      }
      callback(null, chunk);
    } catch (error) {
      callback(error as Error);
    }
  }

  override _flush(callback: (error?: Error | null, data?: Buffer) => void): void {
    try {
      if (!this.detected) {
        this.inspect();
        const data = this.buffer;
        this.buffer = Buffer.alloc(0);
        callback(null, data);
        return;
      }
      callback();
    } catch (error) {
      callback(error as Error);
    }
  }
}
