import { createHmac, timingSafeEqual } from "node:crypto";
import { env, publicBaseUrl } from "../../config/env.js";

export type MediaVariant = "full" | "thumbnail";

function signatureFor(id: string, variant: MediaVariant, expires: number): string {
  const payload = variant === "thumbnail" ? `${id}.thumbnail.${expires}` : `${id}.${expires}`;
  return createHmac("sha256", env.MEDIA_SIGNING_SECRET).update(payload).digest("hex");
}

function buildUrl(id: string, variant: MediaVariant): { url: string; expiresAt: string } {
  const expires = Math.floor(Date.now() / 1000) + env.MEDIA_URL_TTL_SECONDS;
  const sig = signatureFor(id, variant, expires);
  const path =
    variant === "thumbnail"
      ? `/api/media/${encodeURIComponent(id)}/thumbnail`
      : `/api/media/${encodeURIComponent(id)}`;
  return {
    url: `${publicBaseUrl}${path}?expires=${expires}&sig=${sig}`,
    expiresAt: new Date(expires * 1000).toISOString()
  };
}

export function signedMediaUrl(id: string): { url: string; expiresAt: string } {
  return buildUrl(id, "full");
}

export function signedThumbnailUrl(id: string): { url: string; expiresAt: string } {
  return buildUrl(id, "thumbnail");
}

export function isValidMediaSignature(
  id: string,
  expires: number,
  sig: string,
  variant: MediaVariant = "full"
): boolean {
  const expected = Buffer.from(signatureFor(id, variant, expires), "hex");
  const received = Buffer.from(sig, "hex");
  return received.length === expected.length && timingSafeEqual(received, expected);
}
