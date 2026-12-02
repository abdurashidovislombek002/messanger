import {
  DeleteObjectCommand,
  GetObjectCommand,
  S3Client,
  type S3ClientConfig
} from "@aws-sdk/client-s3";
import { Upload } from "@aws-sdk/lib-storage";
import type { Readable } from "node:stream";
import { env } from "../../config/env.js";
import { HttpError } from "../../utils/http-error.js";
import { createByteLimiter, type ByteRange, type SaveFileInput, type Storage } from "./storage.js";

type StoredError = { name?: string; message?: string; $metadata?: { httpStatusCode?: number } };

function isMissing(error: unknown): boolean {
  const candidate = error as StoredError;
  return (
    candidate.name === "NoSuchKey" ||
    candidate.name === "NotFound" ||
    candidate.$metadata?.httpStatusCode === 404
  );
}

export class S3Storage implements Storage {
  private readonly client: S3Client;
  private readonly bucket: string;

  constructor() {
    const config: S3ClientConfig = {
      region: env.S3_REGION,
      forcePathStyle: env.S3_FORCE_PATH_STYLE,
      credentials: {
        accessKeyId: env.S3_ACCESS_KEY_ID!,
        secretAccessKey: env.S3_SECRET_ACCESS_KEY!
      }
    };
    if (env.S3_ENDPOINT) config.endpoint = env.S3_ENDPOINT;
    this.client = new S3Client(config);
    this.bucket = env.S3_BUCKET!;
  }

  async save({ stream, storageKey, maxBytes, contentType }: SaveFileInput): Promise<{ size: number }> {
    let size = 0;
    const limiter = createByteLimiter(maxBytes, (length) => {
      size += length;
    });
    stream.pipe(limiter);

    const upload = new Upload({
      client: this.client,
      params: {
        Bucket: this.bucket,
        Key: storageKey,
        Body: limiter,
        ContentType: contentType
      },
      queueSize: 2,
      partSize: 5 * 1024 * 1024,
      leavePartsOnError: false
    });

    try {
      await upload.done();
    } catch (error) {
      await this.delete(storageKey).catch(() => undefined);
      throw error;
    }
    return { size };
  }

  async read(storageKey: string, range?: ByteRange): Promise<Readable> {
    try {
      const response = await this.client.send(
        new GetObjectCommand({
          Bucket: this.bucket,
          Key: storageKey,
          ...(range ? { Range: `bytes=${range.start}-${range.end}` } : {})
        })
      );
      if (!response.Body) throw new HttpError(404, "Media file not found", "NOT_FOUND");
      return response.Body as Readable;
    } catch (error) {
      if (isMissing(error)) throw new HttpError(404, "Media file not found", "NOT_FOUND");
      throw error;
    }
  }

  async delete(storageKey: string): Promise<void> {
    try {
      await this.client.send(
        new DeleteObjectCommand({ Bucket: this.bucket, Key: storageKey })
      );
    } catch (error) {
      if (!isMissing(error)) throw error;
    }
  }
}
