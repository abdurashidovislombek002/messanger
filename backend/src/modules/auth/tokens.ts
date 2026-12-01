import { createHash, randomUUID } from "node:crypto";
import jwt from "jsonwebtoken";
import { env } from "../../config/env.js";

export const REFRESH_TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000;

export type AccessPayload = { sub: string; username: string; type: "access" };
export type RefreshPayload = { sub: string; jti: string; type: "refresh" };

export function signAccessToken(user: { id: string; username: string }): string {
  return jwt.sign({ type: "access", username: user.username }, env.JWT_ACCESS_SECRET, {
    subject: user.id,
    expiresIn: "15m"
  });
}

export function signRefreshToken(userId: string): string {
  return jwt.sign({ type: "refresh", jti: randomUUID() }, env.JWT_REFRESH_SECRET, {
    subject: userId,
    expiresIn: "30d"
  });
}

export function verifyAccessToken(token: string): AccessPayload | null {
  try {
    const payload = jwt.verify(token, env.JWT_ACCESS_SECRET);
    if (
      typeof payload === "string" ||
      payload.type !== "access" ||
      typeof payload.sub !== "string" ||
      typeof payload.username !== "string"
    ) {
      return null;
    }
    return { sub: payload.sub, username: payload.username, type: "access" };
  } catch {
    return null;
  }
}

export function verifyRefreshToken(token: string): RefreshPayload | null {
  try {
    const payload = jwt.verify(token, env.JWT_REFRESH_SECRET);
    if (
      typeof payload === "string" ||
      payload.type !== "refresh" ||
      typeof payload.sub !== "string" ||
      typeof payload.jti !== "string"
    ) {
      return null;
    }
    return { sub: payload.sub, jti: payload.jti, type: "refresh" };
  } catch {
    return null;
  }
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}
