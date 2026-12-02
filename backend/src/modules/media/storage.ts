import { Transform, type Readable } from "node:stream";
import { HttpError } from "../../utils/http-error.js";

export type ByteRange = { start: number; end: number };

export type SaveFileInput = {
  stream: Readable;
  storageKey: string;
  maxBytes: number;
  contentType?: string;
};

export interface Storage {
  save(input: SaveFileInput): Promise<{ size: number }>;
  read(storageKey: string, range?: ByteRange): Promise<Readable>;
  delete(storageKey: string): Promise<void>;
}

export function createByteLimiter(
  maxBytes: number,
  onBytes?: (chunkLength: number) => void
): Transform {
  let size = 0;
  return new Transform({
    transform(chunk: Buffer, _encoding, callback) {
      size += chunk.length;
      if (size > maxBytes) {
        callback(new HttpError(413, "Uploaded file is too large", "FILE_TOO_LARGE"));
        return;
      }
      onBytes?.(chunk.length);
      callback(null, chunk);
    }
  });
}
