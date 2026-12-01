import type { MediaFile, Message, Prisma, User, CallLog } from "@prisma/client";
import { signedMediaUrl } from "../media/signed-url.js";

export type UserDto = {
  id: string;
  username: string;
  displayName: string;
  avatarUrl?: string;
  createdAt: string;
  isOnline?: boolean;
};

export type MessageDto = {
  id: string;
  conversationId: string;
  senderId: string;
  type: Message["type"];
  text?: string;
  clientId?: string;
  status: Message["status"];
  createdAt: string;
  updatedAt: string;
  media?: {
    id: string;
    url: string;
    duration: number;
    mimeType: string;
    size: number;
    waveform: number[] | null;
  };
};

export type ConversationDto = {
  id: string;
  otherUser: UserDto;
  lastMessage: MessageDto | null;
  unreadCount: number;
  createdAt: string;
  updatedAt: string;
};

export type CallLogDto = {
  id: string;
  callerId: string;
  calleeId: string;
  status: CallLog["status"];
  startedAt: string;
  endedAt?: string;
};

type UserLike = Pick<User, "id" | "username" | "displayName" | "avatarUrl" | "createdAt">;

export function toUserDto(user: UserLike, isOnline?: boolean): UserDto {
  return {
    id: user.id,
    username: user.username,
    displayName: user.displayName ?? user.username,
    avatarUrl: user.avatarUrl ?? undefined,
    createdAt: user.createdAt.toISOString(),
    isOnline
  };
}

function waveformFromJson(value: Prisma.JsonValue | null): number[] | null {
  if (!Array.isArray(value)) return null;
  const values = value
    .filter((item): item is number => typeof item === "number" && Number.isFinite(item))
    .slice(0, 256)
    .map((item) => Math.min(1, Math.max(0, item)));
  return values.length > 0 ? values : null;
}

type MessageLike = Message & { mediaFile?: MediaFile | null };

export function toMessageDto(message: MessageLike): MessageDto {
  const media = message.mediaFile;
  return {
    id: message.id,
    conversationId: message.conversationId,
    senderId: message.senderId,
    type: message.type,
    text: message.text ?? undefined,
    clientId: message.clientId ?? undefined,
    status: message.status,
    createdAt: message.createdAt.toISOString(),
    updatedAt: message.updatedAt.toISOString(),
    media: media
      ? {
          id: media.id,
          url: signedMediaUrl(media.id).url,
          duration: media.duration,
          mimeType: media.mimeType,
          size: media.size,
          waveform: waveformFromJson(media.waveform)
        }
      : undefined
  };
}

type CallLogLike = Pick<
  CallLog,
  "id" | "callerId" | "calleeId" | "status" | "startedAt" | "endedAt"
>;

export function toCallLogDto(log: CallLogLike): CallLogDto {
  return {
    id: log.id,
    callerId: log.callerId,
    calleeId: log.calleeId,
    status: log.status,
    startedAt: log.startedAt.toISOString(),
    endedAt: log.endedAt?.toISOString() ?? undefined
  };
}
