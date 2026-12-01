import { createReadStream, createWriteStream } from "node:fs";
import { mkdir, unlink } from "node:fs/promises";
import { dirname, resolve, sep } from "node:path";
import { Transform, type Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { env } from "../../config/env.js";
import { HttpError } from "../../utils/http-error.js";
import type { ByteRange, SaveFileInput, Storage } from "./storage.js";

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
    const byteCap = new Transform({
      transform(chunk: Buffer, _encoding, callback) {
        size += chunk.length;
        if (size > maxBytes) {
          callback(new HttpError(413, "Uploaded file is too large", "FILE_TOO_LARGE"));
          return;
        }
        callback(null, chunk);
      }
    });

    await pipeline(stream, byteCap, createWriteStream(filePath));
    return { size };
  }

  async read(storageKey: string, range?: ByteRange): Promise<Readable> {
    const filePath = this.pathFor(storageKey);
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

export const storage: Storage = new LocalStorage();
