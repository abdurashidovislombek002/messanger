import { Prisma } from "@prisma/client";
import { prisma } from "../../db/prisma.js";
import { HttpError } from "../../utils/http-error.js";
import { toUserDto, type UserDto } from "../messages/types.js";
import { hashPassword, verifyPassword } from "./password.js";
import {
  REFRESH_TOKEN_TTL_MS,
  hashToken,
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken
} from "./tokens.js";

type TokenPair = { accessToken: string; refreshToken: string };
type RegisterInput = {
  username: string;
  email: string;
  password: string;
  displayName?: string;
};
type LoginInput = { emailOrUsername: string; password: string };

async function issueTokenPair(userId: string, username: string): Promise<TokenPair> {
  const accessToken = signAccessToken({ id: userId, username });
  const refreshToken = signRefreshToken(userId);
  await prisma.refreshToken.create({
    data: {
      userId,
      tokenHash: hashToken(refreshToken),
      expiresAt: new Date(Date.now() + REFRESH_TOKEN_TTL_MS)
    }
  });
  return { accessToken, refreshToken };
}

export async function registerUser(input: RegisterInput): Promise<{ user: UserDto } & TokenPair> {
  const existing = await prisma.user.findFirst({
    where: { OR: [{ email: input.email }, { username: input.username }] },
    select: { id: true }
  });
  if (existing) throw new HttpError(409, "Username or email is already in use", "CONFLICT");

  const passwordHash = await hashPassword(input.password);
  try {
    const user = await prisma.user.create({
      data: {
        username: input.username,
        email: input.email,
        passwordHash,
        displayName: input.displayName ?? input.username
      }
    });
    return { user: toUserDto(user), ...(await issueTokenPair(user.id, user.username)) };
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new HttpError(409, "Username or email is already in use", "CONFLICT");
    }
    throw error;
  }
}

export async function loginUser(input: LoginInput): Promise<{ user: UserDto } & TokenPair> {
  const user = await prisma.user.findFirst({
    where: { OR: [{ email: input.emailOrUsername }, { username: input.emailOrUsername }] }
  });
  if (!user || !(await verifyPassword(user.passwordHash, input.password))) {
    throw new HttpError(401, "Invalid credentials", "INVALID_CREDENTIALS");
  }
  return { user: toUserDto(user), ...(await issueTokenPair(user.id, user.username)) };
}

export async function refreshSession(refreshToken: string): Promise<TokenPair> {
  const payload = verifyRefreshToken(refreshToken);
  if (!payload) throw new HttpError(401, "Invalid refresh token", "INVALID_REFRESH_TOKEN");

  const tokenHash = hashToken(refreshToken);
  const now = new Date();
  const stored = await prisma.refreshToken.findUnique({ where: { tokenHash } });
  if (!stored || stored.userId !== payload.sub || stored.expiresAt <= now) {
    throw new HttpError(401, "Invalid refresh token", "INVALID_REFRESH_TOKEN");
  }

  if (stored.revokedAt) {
    // Reuse means the token family is compromised. Revoke outside the failed
    // transaction so the revocation is committed before the error is returned.
    await prisma.refreshToken.updateMany({
      where: { userId: stored.userId, revokedAt: null },
      data: { revokedAt: now }
    });
    throw new HttpError(401, "Refresh token was already rotated", "INVALID_REFRESH_TOKEN");
  }

  return prisma.$transaction(async (tx) => {
    const current = await tx.refreshToken.findUnique({ where: { id: stored.id } });
    if (!current || current.revokedAt) {
      throw new HttpError(401, "Invalid refresh token", "INVALID_REFRESH_TOKEN");
    }

    const user = await tx.user.findUnique({ where: { id: stored.userId } });
    if (!user) throw new HttpError(401, "Invalid refresh token", "INVALID_REFRESH_TOKEN");

    await tx.refreshToken.update({ where: { id: stored.id }, data: { revokedAt: now } });
    const accessToken = signAccessToken({ id: user.id, username: user.username });
    const newRefreshToken = signRefreshToken(user.id);
    await tx.refreshToken.create({
      data: {
        userId: user.id,
        tokenHash: hashToken(newRefreshToken),
        expiresAt: new Date(now.getTime() + REFRESH_TOKEN_TTL_MS)
      }
    });
    return { accessToken, refreshToken: newRefreshToken };
  });
}

export async function logoutSession(refreshToken: string): Promise<boolean> {
  await prisma.refreshToken.updateMany({
    where: { tokenHash: hashToken(refreshToken) },
    data: { revokedAt: new Date() }
  });
  return true;
}
