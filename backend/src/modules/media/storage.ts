import type { Readable } from "node:stream";

export type ByteRange = { start: number; end: number };

export type SaveFileInput = {
  stream: Readable;
  storageKey: string;
  maxBytes: number;
};

export interface Storage {
  save(input: SaveFileInput): Promise<{ size: number }>;
  read(storageKey: string, range?: ByteRange): Promise<Readable>;
  delete(storageKey: string): Promise<void>;
}
