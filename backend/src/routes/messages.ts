import { randomUUID } from "node:crypto";
import type { FastifyInstance, FastifyRequest } from "fastify";
import { env } from "../config/env.js";
import { emitMessageNew } from "../modules/calls/signaling.js";
import { discardUploadedMedia } from "../modules/media/media-files.js";
import { storage } from "../modules/media/storage-instance.js";
import {
  extensionForMime,
  maxBytesFor,
  parseWaveform,
  validateDuration,
  validateFileMime,
  type UploadKind
} from "../modules/media/validation.js";
import {
  createAttachmentMessage,
  createMediaMessage,
  createTextMessage,
  findExistingMessage
} from "../modules/messages/service.js";
import type { MessageDto } from "../modules/messages/types.js";
import {
  attachmentMessageSchema,
  textMessageSchema,
  uploadFieldsSchema
} from "../schemas/messages.js";
import { HttpError } from "../utils/http-error.js";
import { parseOrThrow } from "../utils/validate.js";

type SavedUpload = { storageKey: string; size: number; mimeType: string };

async function collectUpload(request: FastifyRequest, kind: UploadKind) {
  const fields: Record<string, unknown> = {};
  let saved: SavedUpload | undefined;
  let fileError: HttpError | undefined;

  for await (const part of request.parts()) {
    if (part.type === "file") {
      if (part.fieldname !== "file" || saved) {
        part.file.resume();
        fileError ??= new HttpError(400, "Only one file field is allowed", "VALIDATION_ERROR");
        continue;
      }

      try {
        validateFileMime(part.mimetype, kind);
      } catch (error) {
        part.file.resume();
        fileError = error as HttpError;
        continue;
      }

      const mimeType = part.mimetype.toLowerCase();
      const storageKey = `${kind.toLowerCase()}/${randomUUID()}.${extensionForMime(mimeType)}`;
      try {
        const { size } = await storage.save({
          stream: part.file,
          storageKey,
          maxBytes: maxBytesFor(kind)
        });
        saved = { storageKey, size, mimeType };
      } catch (error) {
        await storage.delete(storageKey).catch(() => undefined);
        throw error;
      }
    } else if (part.type === "field") {
      fields[part.fieldname] = part.value;
    }
  }

  if (fileError) {
    if (saved) await storage.delete(saved.storageKey).catch(() => undefined);
    throw fileError;
  }
  if (!saved) throw new HttpError(400, "Missing file field", "VALIDATION_ERROR");

  try {
    const parsed = parseOrThrow(uploadFieldsSchema, fields);
    return {
      parsed,
      saved,
      duration: validateDuration(parsed.duration, kind),
      waveform: parseWaveform(parsed.waveform)
    };
  } catch (error) {
    await storage.delete(saved.storageKey).catch(() => undefined);
    throw error;
  }
}

export async function messageRoutes(app: FastifyInstance): Promise<void> {
  app.post(
    "/api/messages/text",
    {
      config: { rateLimit: { max: env.NODE_ENV === "test" ? 5000 : 120, timeWindow: "1 minute" } }
    },
    async (request) => {
      const body = parseOrThrow(textMessageSchema, request.body);
      const message = await createTextMessage({
        conversationId: body.conversationId,
        senderId: request.user!.id,
        text: body.text,
        clientId: body.clientId
      });
      return emitMessageNew(app.io, body.conversationId, message);
    }
  );

  const upload = async (request: FastifyRequest, kind: UploadKind): Promise<MessageDto> => {
    const { parsed, saved, duration, waveform } = await collectUpload(request, kind);
    try {
      const existing = await findExistingMessage(
        request.user!.id,
        parsed.conversationId,
        parsed.clientId
      );
      if (existing) {
        await storage.delete(saved.storageKey).catch(() => undefined);
        return existing;
      }

      const message = await createMediaMessage({
        conversationId: parsed.conversationId,
        senderId: request.user!.id,
        kind,
        duration,
        waveform,
        clientId: parsed.clientId,
        storageKey: saved.storageKey,
        mimeType: saved.mimeType,
        size: saved.size
      });
      return await emitMessageNew(app.io, parsed.conversationId, message);
    } catch (error) {
      await storage.delete(saved.storageKey).catch(() => undefined);
      throw error;
    }
  };

  const uploadConfig = {
    rateLimit: { max: env.NODE_ENV === "test" ? 5000 : 30, timeWindow: "1 minute" }
  };
  app.post("/api/messages/voice", { config: uploadConfig }, async (request) =>
    upload(request, "VOICE")
  );
  app.post("/api/messages/video-note", { config: uploadConfig }, async (request) =>
    upload(request, "VIDEO_NOTE")
  );

  app.post(
    "/api/messages/attachments",
    {
      config: { rateLimit: { max: env.NODE_ENV === "test" ? 5000 : 60, timeWindow: "1 minute" } }
    },
    async (request) => {
      const body = parseOrThrow(attachmentMessageSchema, request.body);
      if (body.mediaIds.length > env.MAX_ATTACHMENTS) {
        throw new HttpError(
          400,
          `A message can have at most ${env.MAX_ATTACHMENTS} attachments`,
          "VALIDATION_ERROR"
        );
      }
      if (new Set(body.mediaIds).size !== body.mediaIds.length) {
        throw new HttpError(400, "Duplicate attachment", "VALIDATION_ERROR");
      }

      const existing = await findExistingMessage(
        request.user!.id,
        body.conversationId,
        body.clientId
      );
      if (existing) {
        await discardUploadedMedia(body.mediaIds, request.user!.id);
        return existing;
      }

      const message = await createAttachmentMessage({
        conversationId: body.conversationId,
        senderId: request.user!.id,
        caption: body.caption,
        clientId: body.clientId,
        mediaIds: body.mediaIds
      });
      return emitMessageNew(app.io, body.conversationId, message);
    }
  );
}
