import { Prisma } from "@prisma/client";
import { prisma } from "../../db/prisma.js";
import { HttpError } from "../../utils/http-error.js";
import { sanitizeText } from "../../utils/sanitize.js";
import { toMessageDto, type MessageDto } from "./types.js";

export const messageInclude = {
  mediaFile: true,
  attachments: {
    orderBy: { position: "asc" as const },
    include: { mediaFile: true }
  }
} as const;

export async function assertConversationParticipant(
  userId: string,
  conversationId: string
): Promise<{ id: string; user1Id: string; user2Id: string }> {
  const conversation = await prisma.conversation.findFirst({
    where: { id: conversationId, OR: [{ user1Id: userId }, { user2Id: userId }] },
    select: { id: true, user1Id: true, user2Id: true }
  });
  if (!conversation) throw new HttpError(403, "Not a conversation participant", "FORBIDDEN");
  return conversation;
}

export async function findExistingMessage(
  senderId: string,
  conversationId: string,
  clientId?: string
): Promise<MessageDto | null> {
  await assertConversationParticipant(senderId, conversationId);
  if (!clientId) return null;

  const message = await prisma.message.findUnique({
    where: { senderId_clientId: { senderId, clientId } },
    include: messageInclude
  });
  if (!message) return null;
  if (message.conversationId !== conversationId) {
    throw new HttpError(409, "clientId already used in another conversation", "CONFLICT");
  }
  return toMessageDto(message);
}

export async function createTextMessage(input: {
  conversationId: string;
  senderId: string;
  text: string;
  clientId?: string;
}): Promise<MessageDto> {
  const existing = await findExistingMessage(input.senderId, input.conversationId, input.clientId);
  if (existing) return existing;

  const text = sanitizeText(input.text);
  if (!text) throw new HttpError(400, "Text cannot be empty", "VALIDATION_ERROR");

  const [message] = await prisma.$transaction([
    prisma.message.create({
      data: {
        conversationId: input.conversationId,
        senderId: input.senderId,
        type: "TEXT",
        status: "SENT",
        text,
        clientId: input.clientId
      },
      include: messageInclude
    }),
    prisma.conversation.update({
      where: { id: input.conversationId },
      data: { updatedAt: new Date() }
    })
  ]);
  return toMessageDto(message);
}

export async function createCallMessage(input: {
  conversationId: string;
  senderId: string;
  text: string;
}): Promise<MessageDto> {
  await assertConversationParticipant(input.senderId, input.conversationId);
  const text = sanitizeText(input.text) || "Video call";
  const [message] = await prisma.$transaction([
    prisma.message.create({
      data: {
        conversationId: input.conversationId,
        senderId: input.senderId,
        type: "CALL",
        status: "SENT",
        text
      },
      include: messageInclude
    }),
    prisma.conversation.update({
      where: { id: input.conversationId },
      data: { updatedAt: new Date() }
    })
  ]);
  return toMessageDto(message);
}

export async function createMediaMessage(input: {
  conversationId: string;
  senderId: string;
  kind: "VOICE" | "VIDEO_NOTE";
  duration: number;
  waveform: number[] | null;
  clientId?: string;
  storageKey: string;
  mimeType: string;
  size: number;
}): Promise<MessageDto> {
  const existing = await findExistingMessage(input.senderId, input.conversationId, input.clientId);
  if (existing) return existing;

  const message = await prisma.$transaction(async (tx) => {
    const media = await tx.mediaFile.create({
      data: {
        url: "",
        duration: input.duration,
        mimeType: input.mimeType,
        size: input.size,
        waveform: input.waveform ?? Prisma.JsonNull,
        storageKey: input.storageKey,
        kind: input.kind,
        ownerId: input.senderId
      }
    });
    await tx.mediaFile.update({
      where: { id: media.id },
      data: { url: `/api/media/${media.id}` }
    });
    await tx.conversation.update({
      where: { id: input.conversationId },
      data: { updatedAt: new Date() }
    });
    return tx.message.create({
      data: {
        conversationId: input.conversationId,
        senderId: input.senderId,
        type: input.kind,
        status: "SENT",
        clientId: input.clientId,
        mediaFileId: media.id
      },
      include: messageInclude
    });
  });
  return toMessageDto(message);
}

export async function createAttachmentMessage(input: {
  conversationId: string;
  senderId: string;
  caption?: string;
  clientId?: string;
  mediaIds: string[];
}): Promise<MessageDto> {
  const existing = await findExistingMessage(input.senderId, input.conversationId, input.clientId);
  if (existing) return existing;

  const uniqueIds = [...new Set(input.mediaIds)];
  const mediaFiles = await prisma.mediaFile.findMany({
    where: { id: { in: uniqueIds }, ownerId: input.senderId },
    include: {
      _count: { select: { messages: true, attachmentLinks: true } }
    }
  });
  if (mediaFiles.length !== uniqueIds.length) {
    throw new HttpError(404, "Uploaded file not found", "NOT_FOUND");
  }
  if (mediaFiles.some((media) => media._count.messages > 0 || media._count.attachmentLinks > 0)) {
    throw new HttpError(400, "Uploaded file was already attached", "VALIDATION_ERROR");
  }

  const allImages = mediaFiles.every((media) => media.kind === "IMAGE");
  const allVideos = mediaFiles.every((media) => media.kind === "VIDEO");
  const type = allImages ? "IMAGE" : allVideos ? "VIDEO" : "FILE";
  const caption = input.caption ? sanitizeText(input.caption) : "";

  const message = await prisma.$transaction(async (tx) => {
    await tx.conversation.update({
      where: { id: input.conversationId },
      data: { updatedAt: new Date() }
    });
    const created = await tx.message.create({
      data: {
        conversationId: input.conversationId,
        senderId: input.senderId,
        type,
        status: "SENT",
        clientId: input.clientId,
        text: caption || null
      }
    });
    await tx.messageAttachment.createMany({
      data: uniqueIds.map((mediaFileId, position) => ({
        messageId: created.id,
        mediaFileId,
        position
      }))
    });
    return tx.message.findUniqueOrThrow({
      where: { id: created.id },
      include: messageInclude
    });
  });
  return toMessageDto(message);
}
