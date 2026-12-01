import { createHmac, timingSafeEqual } from "node:crypto";
import { env } from "../../config/env.js";

const TTL_SECONDS = 15 * 60;

function signatureFor(id: string, expires: number): string {
  return createHmac("sha256", env.MEDIA_SIGNING_SECRET)
    .update(`${id}.${expires}`)
    .digest("hex");
}

export function signedMediaUrl(id: string): { url: string; expiresAt: string } {
  const expires = Math.floor(Date.now() / 1000) + TTL_SECONDS;
  const sig = signatureFor(id, expires);
  return {
    url: `/api/media/${encodeURIComponent(id)}?expires=${expires}&sig=${sig}`,
    expiresAt: new Date(expires * 1000).toISOString()
  };
}

export function isValidMediaSignature(id: string, expires: number, sig: string): boolean {
  const expected = Buffer.from(signatureFor(id, expires), "hex");
  const received = Buffer.from(sig, "hex");
  return received.length === expected.length && timingSafeEqual(received, expected);
}
