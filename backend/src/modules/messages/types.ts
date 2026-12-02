import type { CallLog, MediaFile, Message, MessageAttachment, Prisma, User } from "@prisma/client";
import { signedMediaUrl, signedThumbnailUrl } from "../media/signed-url.js";

export type UserDto = {
  id: string;
  username: string;
  displayName: string;
  avatarUrl?: string;
  createdAt: string;
  isOnline?: boolean;
};

export type MessageMediaDto = {
  id: string;
  url: string;
  kind: MediaFile["kind"];
  duration: number;
  mimeType: string;
  size: number;
  waveform: number[] | null;
  originalFilename?: string;
  width?: number;
  height?: number;
  thumbnailUrl?: string;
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
  media?: MessageMediaDto;
  attachments?: MessageMediaDto[];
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

export function toMediaDto(media: MediaFile): MessageMediaDto {
  return {
    id: media.id,
    url: signedMediaUrl(media.id).url,
    kind: media.kind,
    duration: media.duration ?? 0,
    mimeType: media.mimeType,
    size: media.size,
    waveform: waveformFromJson(media.waveform),
    originalFilename: media.originalFilename ?? undefined,
    width: media.width ?? undefined,
    height: media.height ?? undefined,
    thumbnailUrl: media.thumbnailKey ? signedThumbnailUrl(media.id).url : undefined
  };
}

type MessageLike = Message & {
  mediaFile?: MediaFile | null;
  attachments?: Array<MessageAttachment & { mediaFile: MediaFile }>;
};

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
    media: media ? toMediaDto(media) : undefined,
    attachments: message.attachments?.map((attachment) => toMediaDto(attachment.mediaFile))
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
