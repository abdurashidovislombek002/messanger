import type { MediaFile, Message, MessageAttachment, User } from "@prisma/client";
import type { FastifyInstance } from "fastify";
import { callManager } from "../modules/calls/manager.js";
import { emitMessageStatus } from "../modules/calls/signaling.js";
import { toMessageDto, toUserDto, type ConversationDto } from "../modules/messages/types.js";
import { assertConversationParticipant, messageInclude } from "../modules/messages/service.js";
import { userSelect } from "../modules/users/service.js";
import { listMessagesQuerySchema, messageIdParamSchema } from "../schemas/messages.js";
import { usernameBodySchema } from "../schemas/users.js";
import { prisma } from "../db/prisma.js";
import { HttpError } from "../utils/http-error.js";
import { parseOrThrow } from "../utils/validate.js";

const conversationInclude = {
  user1: { select: userSelect },
  user2: { select: userSelect },
  messages: {
    take: 1,
    orderBy: { createdAt: "desc" as const },
    include: messageInclude
  }
} as const;

type UserRow = Pick<User, "id" | "username" | "displayName" | "avatarUrl" | "createdAt">;
type MessageRow = Message & {
  mediaFile: MediaFile | null;
  attachments: Array<MessageAttachment & { mediaFile: MediaFile }>;
};
type ConversationRow = {
  id: string;
  user1Id: string;
  user2Id: string;
  createdAt: Date;
  updatedAt: Date;
  user1: UserRow;
  user2: UserRow;
  messages: MessageRow[];
};

function toConversationDto(
  conversation: ConversationRow,
  viewerId: string,
  unreadCount: number
): ConversationDto {
  const other = conversation.user1Id === viewerId ? conversation.user2 : conversation.user1;
  const last = conversation.messages[0];
  return {
    id: conversation.id,
    otherUser: toUserDto(other, callManager.isOnline(other.id)),
    lastMessage: last ? toMessageDto(last) : null,
    unreadCount,
    createdAt: conversation.createdAt.toISOString(),
    updatedAt: conversation.updatedAt.toISOString()
  };
}

export async function conversationRoutes(app: FastifyInstance): Promise<void> {
  app.get("/api/conversations", async (request) => {
    const userId = request.user!.id;
    const conversations = await prisma.conversation.findMany({
      where: { OR: [{ user1Id: userId }, { user2Id: userId }] },
      include: conversationInclude,
      orderBy: { updatedAt: "desc" }
    });
    const grouped = await prisma.message.groupBy({
      by: ["conversationId"],
      where: {
        conversationId: { in: conversations.map((conversation) => conversation.id) },
        senderId: { not: userId },
        status: { not: "READ" }
      },
      _count: { _all: true }
    });
    const counts = new Map(grouped.map((row) => [row.conversationId, row._count._all]));
    return conversations.map((conversation) =>
      toConversationDto(conversation, userId, counts.get(conversation.id) ?? 0)
    );
  });

  app.post("/api/conversations", async (request) => {
    const userId = request.user!.id;
    const { username } = parseOrThrow(usernameBodySchema, request.body);
    const other = await prisma.user.findFirst({
      where: { username: { equals: username, mode: "insensitive" } },
      select: userSelect
    });
    if (!other) throw new HttpError(404, "User not found", "NOT_FOUND");
    if (other.id === userId)
      throw new HttpError(400, "Cannot chat with yourself", "VALIDATION_ERROR");

    const [user1Id, user2Id] = [userId, other.id].sort();
    const conversation = await prisma.conversation.upsert({
      where: { user1Id_user2Id: { user1Id, user2Id } },
      create: { user1Id, user2Id },
      update: {},
      include: conversationInclude
    });
    const unreadCount = await prisma.message.count({
      where: { conversationId: conversation.id, senderId: { not: userId }, status: { not: "READ" } }
    });
    return toConversationDto(conversation, userId, unreadCount);
  });

  app.get("/api/conversations/:id/messages", async (request) => {
    const userId = request.user!.id;
    const { id } = parseOrThrow(messageIdParamSchema, request.params);
    const { cursor, limit } = parseOrThrow(listMessagesQuerySchema, request.query);
    await assertConversationParticipant(userId, id);

    if (cursor) {
      const found = await prisma.message.findFirst({
        where: { id: cursor, conversationId: id },
        select: { id: true }
      });
      if (!found) throw new HttpError(400, "Invalid cursor", "VALIDATION_ERROR");
    }

    const rows = await prisma.message.findMany({
      where: { conversationId: id },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      take: limit + 1,
      include: messageInclude
    });
    const items = rows.slice(0, limit).map(toMessageDto);
    return { items, nextCursor: rows.length > limit ? (items.at(-1)?.id ?? null) : null };
  });

  app.post("/api/conversations/:id/read", async (request) => {
    const userId = request.user!.id;
    const { id } = parseOrThrow(messageIdParamSchema, request.params);
    await assertConversationParticipant(userId, id);

    const pending = await prisma.message.findMany({
      where: { conversationId: id, senderId: { not: userId }, status: { not: "READ" } },
      select: { id: true }
    });
    if (pending.length > 0) {
      await prisma.message.updateMany({
        where: { conversationId: id, senderId: { not: userId }, status: { not: "READ" } },
        data: { status: "READ" }
      });
      for (const message of pending) {
        await emitMessageStatus(app.io, id, message.id, "READ", userId);
      }
    }
    return { ok: true };
  });
}
