import { createReadStream, createWriteStream } from "node:fs";
import { access, mkdir, unlink } from "node:fs/promises";
import { dirname, resolve, sep } from "node:path";
import type { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { env } from "../../config/env.js";
import { HttpError } from "../../utils/http-error.js";
import { createByteLimiter, type ByteRange, type SaveFileInput, type Storage } from "./storage.js";

export class LocalStorage implements Storage {
  private readonly root = resolve(process.cwd(), env.MEDIA_DIR);

  private pathFor(storageKey: string): string {
    const target = resolve(this.root, storageKey);
    if (target !== this.root && !target.startsWith(this.root + sep)) {
      throw new HttpError(400, "Invalid storage key", "INVALID_STORAGE_KEY");
    }
    return target;
  }

  async save({ stream, storageKey, maxBytes }: SaveFileInput): Promise<{ size: number }> {
    const filePath = this.pathFor(storageKey);
    await mkdir(dirname(filePath), { recursive: true });

    let size = 0;
    const limiter = createByteLimiter(maxBytes, (length) => {
      size += length;
    });
    await pipeline(stream, limiter, createWriteStream(filePath));
    return { size };
  }

  async read(storageKey: string, range?: ByteRange): Promise<Readable> {
    const filePath = this.pathFor(storageKey);
    try {
      await access(filePath);
    } catch {
      throw new HttpError(404, "Media file not found", "NOT_FOUND");
    }
    return createReadStream(filePath, range ? { start: range.start, end: range.end } : undefined);
  }

  async delete(storageKey: string): Promise<void> {
    try {
      await unlink(this.pathFor(storageKey));
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (code !== "ENOENT") throw error;
    }
  }
}
