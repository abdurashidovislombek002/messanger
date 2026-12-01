import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { env } from "../config/env.js";
import { storage } from "../modules/media/local-storage.js";
import { isValidMediaSignature, signedMediaUrl } from "../modules/media/signed-url.js";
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

export async function mediaRoutes(app: FastifyInstance): Promise<void> {
  app.get(
    "/api/media/:id/url",
    {
      config: { rateLimit: { max: env.NODE_ENV === "test" ? 5000 : 120, timeWindow: "1 minute" } }
    },
    async (request) => {
      const { id } = parseOrThrow(messageIdParamSchema, request.params);
      const userId = request.user!.id;
      const media = await prisma.mediaFile.findFirst({
        where: {
          id,
          messages: {
            some: {
              conversation: {
                OR: [{ user1Id: userId }, { user2Id: userId }]
              }
            }
          }
        },
        select: { id: true }
      });
      if (!media) throw new HttpError(404, "Media file not found", "NOT_FOUND");
      return signedMediaUrl(media.id);
    }
  );

  app.get("/api/media/:id", { config: { public: true } }, async (request, reply) => {
    const { id } = parseOrThrow(messageIdParamSchema, request.params);
    const { expires, sig } = parseOrThrow(signedUrlQuerySchema, request.query);
    if (expires < Math.floor(Date.now() / 1000) || !isValidMediaSignature(id, expires, sig)) {
      throw new HttpError(403, "Invalid or expired media URL", "INVALID_SIGNATURE");
    }

    const media = await prisma.mediaFile.findUnique({ where: { id } });
    if (!media) throw new HttpError(404, "Media file not found", "NOT_FOUND");

    let range: ByteRange | undefined;
    if (request.headers.range) {
      const parsed = parseRange(request.headers.range, media.size);
      if (!parsed) {
        reply.header("Content-Range", `bytes */${media.size}`);
        return reply.status(416).send({
          error: { code: "INVALID_RANGE", message: "Unsatisfiable byte range" }
        });
      }
      range = parsed;
    }

    reply.header("Content-Type", media.mimeType);
    reply.header("Accept-Ranges", "bytes");
    reply.header("Cache-Control", "private, max-age=900");
    reply.header("Content-Length", range ? range.end - range.start + 1 : media.size);
    if (range) {
      reply.status(206);
      reply.header("Content-Range", `bytes ${range.start}-${range.end}/${media.size}`);
    }
    return reply.send(await storage.read(media.storageKey, range));
  });
}
