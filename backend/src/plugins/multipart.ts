import multipart from "@fastify/multipart";
import type { FastifyInstance } from "fastify";
import { env } from "../config/env.js";

export async function multipartPlugin(app: FastifyInstance): Promise<void> {
  await app.register(multipart, {
    limits: {
      fileSize: Math.max(
        env.MAX_VOICE_BYTES,
        env.MAX_VIDEO_NOTE_BYTES,
        env.MAX_IMAGE_BYTES,
        env.MAX_VIDEO_BYTES,
        env.MAX_FILE_BYTES
      ),
      files: env.MAX_ATTACHMENTS,
      fields: 8,
      parts: env.MAX_ATTACHMENTS + 8
    }
  });
}
