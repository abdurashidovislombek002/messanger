import multipart from "@fastify/multipart";
import type { FastifyInstance } from "fastify";
import { env } from "../config/env.js";

export async function multipartPlugin(app: FastifyInstance): Promise<void> {
  await app.register(multipart, {
    limits: {
      fileSize: Math.max(env.MAX_VOICE_BYTES, env.MAX_VIDEO_NOTE_BYTES),
      files: 1,
      fields: 8,
      parts: 12
    }
  });
}
