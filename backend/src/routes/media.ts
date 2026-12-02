import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import { env } from "../config/env.js";
import { storage } from "../modules/media/storage-instance.js";
import {
  isValidMediaSignature,
  signedMediaUrl,
  type MediaVariant
} from "../modules/media/signed-url.js";
import type { ByteRange } from "../modules/media/storage.js";
import { prisma } from "../db/prisma.js";
import { HttpError } from "../utils/http-error.js";
import { parseOrThrow } from "../utils/validate.js";
import { messageIdParamSchema } from "../schemas/messages.js";

const signedUrlQuerySchema = z
  .object({
    expires: z.coerce.number().int().positive(),
    sig: z.string().regex(/^[a-f0-9]{64}$/i)
  })
  .strict();

const mediaRouteConfig = {
  public: true,
  helmet: {
    crossOriginResourcePolicy: { policy: "cross-origin" }
  }
} as const;

function parseRange(header: string, size: number): ByteRange | null {
  const match = /^bytes=(\d*)-(\d*)$/.exec(header);
  if (!match || (!match[1] && !match[2])) return null;

  let start: number;
  let end: number;
  if (!match[1]) {
    const suffix = Number(match[2]);
    start = Math.max(0, size - suffix);
    end = size - 1;
  } else {
    start = Number(match[1]);
    end = match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
  }
  if (!Number.isFinite(start) || !Number.isFinite(end) || start > end || start >= size) return null;
  return { start, end };
}

function safeFilename(name: string | null): string {
  const base = (name ?? "file").split(/[\\/]/).pop() ?? "file";
  // eslint-disable-next-line no-control-regex
  return base.replace(/[\u0000-\u001f\u007f"<>]/g, "_").slice(0, 180) || "file";
}

function contentDisposition(kind: string, name: string | null): string {
  const filename = safeFilename(name);
  const ascii = filename.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "_");
  return `${kind === "FILE" ? "attachment" : "inline"}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(filename)}`;
}

async function sendMedia(
  request: FastifyRequest,
  reply: FastifyReply,
  variant: MediaVariant
): Promise<FastifyReply> {
  const { id } = parseOrThrow(messageIdParamSchema, request.params);
  const { expires, sig } = parseOrThrow(signedUrlQuerySchema, request.query);
  if (
    expires < Math.floor(Date.now() / 1000) ||
    !isValidMediaSignature(id, expires, sig, variant)
  ) {
    throw new HttpError(403, "Invalid or expired media URL", "INVALID_SIGNATURE");
  }

  const media = await prisma.mediaFile.findUnique({ where: { id } });
  if (!media) throw new HttpError(404, "Media file not found", "NOT_FOUND");

  const storageKey = variant === "thumbnail" ? media.thumbnailKey : media.storageKey;
  const mimeType = variant === "thumbnail" ? media.thumbnailMimeType : media.mimeType;
  if (!storageKey || !mimeType) {
    throw new HttpError(404, "Media variant not found", "NOT_FOUND");
  }

  let range: ByteRange | undefined;
  if (variant === "full" && request.headers.range) {
    const parsed = parseRange(request.headers.range, media.size);
    if (!parsed) {
      reply.header("Content-Range", `bytes */${media.size}`);
      return reply.status(416).send({
        error: { code: "INVALID_RANGE", message: "Unsatisfiable byte range" }
      });
    }
    range = parsed;
  }

  const stream = await storage.read(storageKey, range);
  const contentLength = range ? range.end - range.start + 1 : media.size;

  reply.header("Content-Type", mimeType);
  reply.header("Accept-Ranges", "bytes");
  reply.header("Content-Length", contentLength);
  reply.header("Cache-Control", `private, max-age=${Math.min(env.MEDIA_URL_TTL_SECONDS, 3600)}`);
  reply.header("Cross-Origin-Resource-Policy", "cross-origin");
  reply.header("X-Content-Type-Options", "nosniff");
  reply.header(
    "Content-Disposition",
    contentDisposition(variant === "thumbnail" ? "IMAGE" : media.kind, media.originalFilename)
  );
  if (range) {
    reply.status(206);
    reply.header("Content-Range", `bytes ${range.start}-${range.end}/${media.size}`);
  }
  return reply.send(stream);
}

export async function mediaRoutes(app: FastifyInstance): Promise<void> {
  app.get(
    "/api/media/:id/url",
    {
      config: { rateLimit: { max: env.NODE_ENV === "test" ? 5000 : 120, timeWindow: "1 minute" } }
    },
    async (request) => {
      const { id } = parseOrThrow(messageIdParamSchema, request.params);
      const userId = request.user!.id;
      const media = await prisma.mediaFile.findUnique({ where: { id }, select: { id: true } });
      if (!media) throw new HttpError(404, "Media file not found", "NOT_FOUND");

      const accessible = await prisma.mediaFile.findFirst({
        where: {
          id,
          OR: [
            {
              messages: {
                some: {
                  conversation: { OR: [{ user1Id: userId }, { user2Id: userId }] }
                }
              }
            },
            {
              attachmentLinks: {
                some: {
                  message: {
                    conversation: { OR: [{ user1Id: userId }, { user2Id: userId }] }
                  }
                }
              }
            }
          ]
        },
        select: { id: true }
      });
      if (!accessible) throw new HttpError(403, "Not a conversation participant", "FORBIDDEN");
      return signedMediaUrl(media.id);
    }
  );

  app.get("/api/media/:id", { config: mediaRouteConfig }, async (request, reply) =>
    sendMedia(request, reply, "full")
  );

  app.get("/api/media/:id/thumbnail", { config: mediaRouteConfig }, async (request, reply) =>
    sendMedia(request, reply, "thumbnail")
  );
}
