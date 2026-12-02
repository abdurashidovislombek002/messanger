import { randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { env } from "../config/env.js";
import {
  assertSafeFilename,
  FileSniffer,
  sanitizeFilename,
  type DetectedFile
} from "../modules/media/attachments.js";
import { processImage, processVideo } from "../modules/media/processing.js";
import { storage } from "../modules/media/storage-instance.js";
import { toMediaDto } from "../modules/messages/types.js";
import { assertConversationParticipant } from "../modules/messages/service.js";
import { prisma } from "../db/prisma.js";
import { attachmentUploadQuerySchema } from "../schemas/messages.js";
import { HttpError } from "../utils/http-error.js";
import { parseOrThrow } from "../utils/validate.js";

export async function uploadRoutes(app: FastifyInstance): Promise<void> {
  app.post(
    "/api/uploads",
    {
      config: { rateLimit: { max: env.NODE_ENV === "test" ? 5000 : 30, timeWindow: "1 minute" } }
    },
    async (request) => {
      const userId = request.user!.id;
      const { conversationId } = parseOrThrow(attachmentUploadQuerySchema, request.query);
      await assertConversationParticipant(userId, conversationId);

      let storageKey: string | null = null;
      let detected: DetectedFile | null = null;
      let originalFilename = "";
      let savedSize = 0;
      let saveError: HttpError | undefined;

      for await (const part of request.parts()) {
        if (part.type === "file") {
          if (part.fieldname !== "file" || storageKey) {
            part.file.resume();
            saveError ??= new HttpError(400, "Only one file field is allowed", "VALIDATION_ERROR");
            continue;
          }
          try {
            originalFilename = sanitizeFilename(part.filename);
            assertSafeFilename(originalFilename);
          } catch (error) {
            part.file.resume();
            saveError = error as HttpError;
            continue;
          }

          storageKey = `attachments/${randomUUID()}`;
          const key = storageKey;
          const sniffer = new FileSniffer(part.mimetype, (file) => {
            detected = file;
          });
          sniffer.on("error", () => undefined);
          part.file.on("error", (error) => sniffer.destroy(error));
          part.file.pipe(sniffer);

          try {
            const saved = await storage.save({
              stream: sniffer,
              storageKey: key,
              maxBytes: Math.max(env.MAX_IMAGE_BYTES, env.MAX_VIDEO_BYTES, env.MAX_FILE_BYTES)
            });
            savedSize = saved.size;
          } catch (error) {
            part.file.unpipe(sniffer);
            part.file.resume();
            sniffer.destroy();
            await storage.delete(key).catch(() => undefined);
            throw error;
          }
        }
      }

      if (saveError) {
        if (storageKey) await storage.delete(storageKey).catch(() => undefined);
        throw saveError;
      }
      if (!storageKey || !detected) {
        if (storageKey) await storage.delete(storageKey).catch(() => undefined);
        throw new HttpError(400, "Missing file field", "VALIDATION_ERROR");
      }

      const key = storageKey as string;
      const file = detected as DetectedFile;
      let width: number | undefined;
      let height: number | undefined;
      let duration: number | undefined;
      let thumbnailKey: string | undefined;
      let thumbnailMimeType: string | undefined;

      try {
        if (file.kind === "IMAGE") {
          const processed = await processImage(key, env.MAX_IMAGE_BYTES);
          width = processed.width;
          height = processed.height;
          thumbnailKey = processed.thumbnail.key;
          thumbnailMimeType = processed.thumbnail.mimeType;
        } else if (file.kind === "VIDEO") {
          const processed = await processVideo(key);
          width = processed.width;
          height = processed.height;
          duration = processed.duration;
          thumbnailKey = processed.thumbnail?.key;
          thumbnailMimeType = processed.thumbnail?.mimeType;
        }
      } catch (error) {
        await storage.delete(key).catch(() => undefined);
        if (thumbnailKey) await storage.delete(thumbnailKey).catch(() => undefined);
        throw error;
      }

      let media;
      try {
        media = await prisma.$transaction(async (tx) => {
          const created = await tx.mediaFile.create({
            data: {
              url: "",
              originalFilename,
              duration: duration ?? null,
              mimeType: file.mimeType,
              size: savedSize,
              width: width ?? null,
              height: height ?? null,
              storageKey: key,
              thumbnailKey: thumbnailKey ?? null,
              thumbnailMimeType: thumbnailMimeType ?? null,
              kind: file.kind,
              ownerId: userId
            }
          });
          return tx.mediaFile.update({
            where: { id: created.id },
            data: { url: `/api/media/${created.id}` }
          });
        });
      } catch (error) {
        await storage.delete(key).catch(() => undefined);
        if (thumbnailKey) await storage.delete(thumbnailKey).catch(() => undefined);
        throw error;
      }

      return toMediaDto(media);
    }
  );
}
