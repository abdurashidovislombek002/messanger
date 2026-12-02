import { execFile } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { Readable, type Readable as ReadableStream } from "node:stream";
import { pipeline } from "node:stream/promises";
import { createWriteStream } from "node:fs";
import sharp from "sharp";
import { HttpError } from "../../utils/http-error.js";
import { storage } from "./storage-instance.js";

export type StoredThumbnail = {
  key: string;
  mimeType: string;
};

export type ProcessedImage = {
  width: number;
  height: number;
  thumbnail: StoredThumbnail;
};

export type ProcessedVideo = {
  width?: number;
  height?: number;
  duration?: number;
  thumbnail?: StoredThumbnail;
};

function run(command: string, args: string[], encoding: "buffer" | "utf8"): Promise<string | Buffer | null> {
  return new Promise((resolve) => {
    execFile(
      command,
      args,
      { encoding, maxBuffer: 30 * 1024 * 1024, timeout: 30_000, windowsHide: true },
      (error, stdout) => {
        if (error) {
          resolve(null);
          return;
        }
        resolve(stdout);
      }
    );
  });
}

async function readAll(stream: ReadableStream, maxBytes: number): Promise<Buffer> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of stream) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk as Uint8Array);
    size += buffer.length;
    if (size > maxBytes) throw new HttpError(413, "File is too large", "FILE_TOO_LARGE");
    chunks.push(buffer);
  }
  return Buffer.concat(chunks);
}

async function saveThumbnail(buffer: Buffer): Promise<StoredThumbnail> {
  const key = `thumbnails/${randomUUID()}.jpg`;
  await storage.save({
    stream: Readable.from(buffer),
    storageKey: key,
    maxBytes: buffer.length,
    contentType: "image/jpeg"
  });
  return { key, mimeType: "image/jpeg" };
}

export async function processImage(storageKey: string, maxBytes: number): Promise<ProcessedImage> {
  const input = await readAll(await storage.read(storageKey), maxBytes);
  try {
    const image = sharp(input, { failOn: "error" }).rotate();
    const metadata = await image.metadata();
    if (!metadata.width || !metadata.height) throw new Error("missing dimensions");
    const thumbnail = await sharp(input)
      .rotate()
      .resize({ width: 720, height: 720, fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: 80, mozjpeg: true })
      .toBuffer();
    return {
      width: metadata.width,
      height: metadata.height,
      thumbnail: await saveThumbnail(thumbnail)
    };
  } catch {
    throw new HttpError(415, "Could not process this image", "INVALID_IMAGE");
  }
}

export async function processVideo(storageKey: string): Promise<ProcessedVideo> {
  const directory = await mkdtemp(join(tmpdir(), "messenger-video-"));
  const inputPath = join(directory, "input");
  try {
    await pipeline(await storage.read(storageKey), createWriteStream(inputPath));
    const probe = await run(
      "ffprobe",
      [
        "-v",
        "error",
        "-select_streams",
        "v:0",
        "-show_entries",
        "stream=width,height:format=duration",
        "-of",
        "json",
        inputPath
      ],
      "utf8"
    );
    let width: number | undefined;
    let height: number | undefined;
    let duration: number | undefined;
    if (typeof probe === "string") {
      try {
        const parsed = JSON.parse(probe) as {
          streams?: Array<{ width?: number; height?: number }>;
          format?: { duration?: string };
        };
        width = parsed.streams?.[0]?.width;
        height = parsed.streams?.[0]?.height;
        const seconds = Number(parsed.format?.duration);
        if (Number.isFinite(seconds) && seconds > 0) duration = Math.max(1, Math.round(seconds));
      } catch {
        // ffprobe output is best-effort; the video itself remains usable.
      }
    }

    let thumbnail: StoredThumbnail | undefined;
    const poster = await run(
      "ffmpeg",
      [
        "-hide_banner",
        "-loglevel",
        "error",
        "-ss",
        "0.2",
        "-i",
        inputPath,
        "-frames:v",
        "1",
        "-vf",
        "scale='min(720,iw)':-2",
        "-f",
        "image2pipe",
        "-vcodec",
        "mjpeg",
        "pipe:1"
      ],
      "buffer"
    );
    if (Buffer.isBuffer(poster) && poster.length > 0) {
      thumbnail = await saveThumbnail(poster);
    }
    return { width, height, duration, thumbnail };
  } catch (error) {
    if (error instanceof HttpError) throw error;
    return {};
  } finally {
    await rm(directory, { recursive: true, force: true }).catch(() => undefined);
  }
}
