import type { FastifyInstance } from "fastify";
import { env } from "../config/env.js";

function iceServers(): RTCIceServer[] {
  const servers: RTCIceServer[] = [{ urls: env.STUN_URL }];
  if (env.TURN_URL) {
    const turn: RTCIceServer = { urls: env.TURN_URL };
    if (env.TURN_USERNAME) turn.username = env.TURN_USERNAME;
    if (env.TURN_CREDENTIAL) turn.credential = env.TURN_CREDENTIAL;
    servers.push(turn);
  }
  return servers;
}

export async function configRoutes(app: FastifyInstance): Promise<void> {
  app.get("/api/config", { config: { public: true } }, async () => ({
    iceServers: iceServers(),
    maxVoiceSeconds: env.MAX_VOICE_SECONDS,
    maxVideoNoteSeconds: env.MAX_VIDEO_NOTE_SECONDS,
    maxVoiceBytes: env.MAX_VOICE_BYTES,
    maxVideoNoteBytes: env.MAX_VIDEO_NOTE_BYTES,
    maxImageBytes: env.MAX_IMAGE_BYTES,
    maxVideoBytes: env.MAX_VIDEO_BYTES,
    maxFileBytes: env.MAX_FILE_BYTES,
    maxAttachments: env.MAX_ATTACHMENTS
  }));
}
