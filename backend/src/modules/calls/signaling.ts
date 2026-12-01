import type { CallStatus, MessageStatus } from "@prisma/client";
import type { Server as SocketIOServer, Socket } from "socket.io";
import { z } from "zod";
import { prisma } from "../../db/prisma.js";
import { HttpError } from "../../utils/http-error.js";
import { parseOrThrow } from "../../utils/validate.js";
import { verifyAccessToken } from "../auth/tokens.js";
import { callManager, type ActiveCall } from "./manager.js";
import { createCallMessage } from "../messages/service.js";
import type { MessageDto } from "../messages/types.js";

const RING_TIMEOUT_MS = 30_000;
const cuid = z.string().cuid();
const userRoom = (userId: string): string => `user:${userId}`;
export const conversationRoom = (conversationId: string): string =>
  `conversation:${conversationId}`;

const typingSchema = z.object({ conversationId: cuid }).strict();
const descriptionSchema = z
  .object({ type: z.enum(["offer", "answer", "pranswer", "rollback"]), sdp: z.string().optional() })
  .passthrough();
const inviteSchema = z.object({ calleeId: cuid, offer: descriptionSchema }).strict();
const respondSchema = z
  .object({ callId: cuid, accept: z.boolean(), answer: descriptionSchema.optional() })
  .strict();
const iceSchema = z.object({ callId: cuid, candidate: z.unknown() }).strict();
const offerSchema = z.object({ callId: cuid, offer: descriptionSchema }).strict();
const answerSchema = z.object({ callId: cuid, answer: descriptionSchema }).strict();
const callIdSchema = z.object({ callId: cuid }).strict();

function userIdOf(socket: Socket): string {
  return socket.data.userId as string;
}

function safe<T>(socket: Socket, handler: (payload: T) => Promise<void>) {
  return (payload: unknown): void => {
    void handler(payload as T).catch((error: unknown) => {
      socket.emit("error", {
        message: error instanceof Error ? error.message : "Unexpected socket error"
      });
    });
  };
}

function emitToUser<T>(io: SocketIOServer, userId: string, event: string, payload: T): void {
  io.to(userRoom(userId)).emit(event, payload);
}

async function assertParticipant(
  userId: string,
  conversationId: string
): Promise<{ user1Id: string; user2Id: string }> {
  const conversation = await prisma.conversation.findFirst({
    where: { id: conversationId, OR: [{ user1Id: userId }, { user2Id: userId }] },
    select: { user1Id: true, user2Id: true }
  });
  if (!conversation) throw new HttpError(403, "Not a conversation participant", "FORBIDDEN");
  return conversation;
}

function formatDuration(totalSeconds: number): string {
  const seconds = Math.max(0, Math.round(totalSeconds));
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  if (minutes === 0) return `${rest}s`;
  return `${minutes}m ${rest.toString().padStart(2, "0")}s`;
}

function callMessageText(status: CallStatus, startedAt: Date, endedAt: Date): string {
  if (status === "COMPLETED") {
    return `Video call - ${formatDuration((endedAt.getTime() - startedAt.getTime()) / 1000)}`;
  }
  if (status === "DECLINED") return "Video call declined";
  if (status === "BUSY") return "Missed video call (busy)";
  if (status === "OFFLINE") return "Missed video call (offline)";
  if (status === "MISSED" || status === "TIMEOUT") return "Missed video call";
  return "Video call";
}

async function emitCallMessage(
  io: SocketIOServer,
  conversationId: string | undefined,
  callerId: string,
  status: CallStatus,
  startedAt: Date,
  endedAt: Date
): Promise<void> {
  if (!conversationId) return;
  try {
    const message = await createCallMessage({
      conversationId,
      senderId: callerId,
      text: callMessageText(status, startedAt, endedAt)
    });
    await emitMessageNew(io, conversationId, message);
  } catch {
    // A call log must never fail because the chat history entry could not be written.
  }
}

async function findConversationBetween(
  userA: string,
  userB: string
): Promise<{ id: string; user1Id: string; user2Id: string } | null> {
  const [user1Id, user2Id] = [userA, userB].sort();
  return prisma.conversation.findUnique({
    where: { user1Id_user2Id: { user1Id, user2Id } },
    select: { id: true, user1Id: true, user2Id: true }
  });
}

async function rejectCall(
  io: SocketIOServer,
  callerId: string,
  calleeId: string,
  conversationId: string,
  reason: "offline" | "busy"
): Promise<void> {
  const at = new Date();
  const status: CallStatus = reason === "offline" ? "OFFLINE" : "BUSY";
  const log = await prisma.callLog.create({
    data: { callerId, calleeId, status, startedAt: at, endedAt: at }
  });
  emitToUser(io, callerId, "call:rejected", { callId: log.id, reason });
  emitToUser(io, callerId, "call:state", { callId: log.id, state: reason });
  await emitCallMessage(io, conversationId, callerId, status, at, at);
}

async function finishCall(
  io: SocketIOServer,
  callId: string,
  status: CallStatus
): Promise<ActiveCall | undefined> {
  const active = callManager.getCall(callId);
  if (!active) return undefined;
  if (active.timer) clearTimeout(active.timer);
  const endedAt = new Date();
  await prisma.callLog.update({ where: { id: callId }, data: { status, endedAt } });
  const removed = callManager.removeCall(callId) ?? active;
  await emitCallMessage(
    io,
    removed.conversationId,
    removed.callerId,
    status,
    removed.startedAt,
    endedAt
  );
  return removed;
}

function peerId(active: ActiveCall, userId: string): string | undefined {
  if (active.callerId === userId) return active.calleeId;
  if (active.calleeId === userId) return active.callerId;
  return undefined;
}

async function onTimeout(io: SocketIOServer, callId: string): Promise<void> {
  const active = callManager.getCall(callId);
  if (!active || active.status !== "RINGING") return;
  await finishCall(io, callId, "MISSED");
  emitToUser(io, active.callerId, "call:rejected", { callId, reason: "timeout" });
  emitToUser(io, active.calleeId, "call:missed", { callId, callerId: active.callerId });
  io.to(userRoom(active.callerId)).to(userRoom(active.calleeId)).emit("call:state", {
    callId,
    state: "timeout"
  });
}

async function onInvite(io: SocketIOServer, socket: Socket, raw: unknown): Promise<void> {
  const { calleeId, offer } = parseOrThrow(inviteSchema, raw);
  const callerId = userIdOf(socket);
  if (calleeId === callerId) {
    throw new HttpError(400, "You cannot call yourself", "VALIDATION_ERROR");
  }

  const conversation = await findConversationBetween(callerId, calleeId);
  if (!conversation) {
    throw new HttpError(
      403,
      "You can only call someone you already have a conversation with",
      "FORBIDDEN"
    );
  }

  if (callManager.isBusy(callerId) || callManager.isBusy(calleeId)) {
    await rejectCall(io, callerId, calleeId, conversation.id, "busy");
    return;
  }
  const calleeSocketId = callManager.primarySocketId(calleeId);
  if (!calleeSocketId) {
    await rejectCall(io, callerId, calleeId, conversation.id, "offline");
    return;
  }

  const startedAt = new Date();
  const log = await prisma.callLog.create({
    data: { callerId, calleeId, status: "RINGING", startedAt }
  });
  const call: ActiveCall = {
    id: log.id,
    callerId,
    calleeId,
    conversationId: conversation.id,
    callerSocketId: socket.id,
    calleeSocketId,
    status: "RINGING",
    startedAt
  };
  callManager.addCall(call);
  callManager.updateCall(call.id, {
    timer: setTimeout(() => void onTimeout(io, call.id), RING_TIMEOUT_MS)
  });

  emitToUser(io, calleeId, "call:incoming", { callId: call.id, callerId, offer });
  emitToUser(io, callerId, "call:state", { callId: call.id, state: "ringing" });
}

async function onRespond(io: SocketIOServer, socket: Socket, raw: unknown): Promise<void> {
  const { callId, accept, answer } = parseOrThrow(respondSchema, raw);
  const active = callManager.getCall(callId);
  if (!active || active.status !== "RINGING" || active.calleeId !== userIdOf(socket)) return;
  if (accept && !answer) {
    throw new HttpError(400, "An answer is required to accept a call", "VALIDATION_ERROR");
  }
  if (active.timer) clearTimeout(active.timer);
  callManager.updateCall(callId, { timer: undefined });

  if (!accept) {
    await finishCall(io, callId, "DECLINED");
    emitToUser(io, active.callerId, "call:rejected", { callId, reason: "declined" });
    io.to(userRoom(active.callerId)).to(userRoom(active.calleeId)).emit("call:state", {
      callId,
      state: "ended"
    });
    return;
  }

  callManager.updateCall(callId, { status: "CONNECTED" });
  await prisma.callLog.update({ where: { id: callId }, data: { status: "CONNECTED" } });
  emitToUser(io, active.callerId, "call:answered", { callId, answer });
  io.to(userRoom(active.callerId)).to(userRoom(active.calleeId)).emit("call:connected", { callId });
  io.to(userRoom(active.callerId)).to(userRoom(active.calleeId)).emit("call:state", {
    callId,
    state: "connected"
  });
}

async function forward<T extends { callId: string }>(
  io: SocketIOServer,
  socket: Socket,
  raw: unknown,
  event: string,
  schema: z.ZodType<T>
): Promise<void> {
  const payload = parseOrThrow(schema, raw);
  const active = callManager.getCall(payload.callId);
  const peer = active ? peerId(active, userIdOf(socket)) : undefined;
  if (peer) emitToUser(io, peer, event, payload);
}

async function onEnd(io: SocketIOServer, socket: Socket, raw: unknown): Promise<void> {
  const { callId } = parseOrThrow(callIdSchema, raw);
  const active = callManager.getCall(callId);
  const peer = active ? peerId(active, userIdOf(socket)) : undefined;
  if (!peer) return;
  await finishCall(io, callId, "COMPLETED");
  emitToUser(io, peer, "call:ended", { callId });
  io.to(userRoom(active!.callerId)).to(userRoom(active!.calleeId)).emit("call:state", {
    callId,
    state: "ended"
  });
}

async function endCallsForUser(io: SocketIOServer, userId: string): Promise<void> {
  for (const call of callManager.callsForUser(userId)) {
    const peer = peerId(call, userId);
    await finishCall(io, call.id, "COMPLETED");
    if (peer) emitToUser(io, peer, "call:ended", { callId: call.id });
    io.to(userRoom(call.callerId)).to(userRoom(call.calleeId)).emit("call:state", {
      callId: call.id,
      state: "ended"
    });
  }
}

async function markPendingDelivered(io: SocketIOServer, userId: string): Promise<void> {
  const pending = await prisma.message.findMany({
    where: {
      status: "SENT",
      senderId: { not: userId },
      conversation: { OR: [{ user1Id: userId }, { user2Id: userId }] }
    },
    select: { id: true, conversationId: true },
    orderBy: { createdAt: "asc" },
    take: 500
  });
  if (pending.length === 0) return;
  await prisma.message.updateMany({
    where: { id: { in: pending.map((message) => message.id) } },
    data: { status: "DELIVERED" }
  });
  for (const message of pending) {
    await emitMessageStatus(io, message.conversationId, message.id, "DELIVERED", userId);
  }
}

async function onConnection(io: SocketIOServer, socket: Socket): Promise<void> {
  const userId = userIdOf(socket);
  callManager.addSocket(userId, socket.id);
  socket.join(userRoom(userId));
  io.emit("presence:update", { userId, online: true });

  const typing = (isTyping: boolean) =>
    safe<unknown>(socket, async (payload) => {
      const { conversationId } = parseOrThrow(typingSchema, payload);
      const conversation = await assertParticipant(userId, conversationId);
      const otherId = conversation.user1Id === userId ? conversation.user2Id : conversation.user1Id;
      emitToUser(io, otherId, "typing:update", { conversationId, userId, isTyping });
    });

  socket.on("typing:start", typing(true));
  socket.on("typing:stop", typing(false));
  socket.on(
    "call:invite",
    safe<unknown>(socket, (payload) => onInvite(io, socket, payload))
  );
  socket.on(
    "call:respond",
    safe<unknown>(socket, (payload) => onRespond(io, socket, payload))
  );
  socket.on(
    "call:ice",
    safe<unknown>(socket, (payload) => forward(io, socket, payload, "call:ice", iceSchema))
  );
  socket.on(
    "call:offer",
    safe<unknown>(socket, (payload) => forward(io, socket, payload, "call:offer", offerSchema))
  );
  socket.on(
    "call:sdp-answer",
    safe<unknown>(socket, (payload) =>
      forward(io, socket, payload, "call:sdp-answer", answerSchema)
    )
  );
  socket.on(
    "call:end",
    safe<unknown>(socket, (payload) => onEnd(io, socket, payload))
  );

  socket.on("disconnect", () => {
    callManager.removeSocket(userId, socket.id);
    if (!callManager.isOnline(userId)) {
      io.emit("presence:update", { userId, online: false });
      void endCallsForUser(io, userId).catch(() => undefined);
    }
  });

  // Handlers are attached before the first database round-trip so events
  // emitted immediately after connecting are not lost.
  void (async () => {
    try {
      const conversations = await prisma.conversation.findMany({
        where: { OR: [{ user1Id: userId }, { user2Id: userId }] },
        select: { id: true }
      });
      for (const conversation of conversations) socket.join(conversationRoom(conversation.id));
      await markPendingDelivered(io, userId);
    } catch (error) {
      socket.emit("error", {
        message: error instanceof Error ? error.message : "Connection setup failed"
      });
    }
  })();
}

export function setupSocketIO(io: SocketIOServer): void {
  io.use((socket, next) => {
    const authToken = socket.handshake.auth?.token;
    const header = /^Bearer\s+(.+)$/i.exec(socket.handshake.headers.authorization ?? "");
    const token = typeof authToken === "string" ? authToken : header?.[1];
    const payload = token ? verifyAccessToken(token.trim()) : null;
    if (!payload) {
      next(new Error("unauthorized"));
      return;
    }
    socket.data.userId = payload.sub;
    socket.data.username = payload.username;
    next();
  });

  io.on("connection", (socket) => {
    void onConnection(io, socket).catch((error: unknown) => {
      socket.emit("error", {
        message: error instanceof Error ? error.message : "Connection failed"
      });
    });
  });
}

async function emitToConversation(
  io: SocketIOServer,
  conversationId: string,
  event: string,
  payload: unknown
): Promise<void> {
  const conversation = await prisma.conversation.findUnique({
    where: { id: conversationId },
    select: { user1Id: true, user2Id: true }
  });
  if (!conversation) return;
  io.to(userRoom(conversation.user1Id)).to(userRoom(conversation.user2Id)).emit(event, payload);
}

export async function emitMessageNew(
  io: SocketIOServer,
  conversationId: string,
  message: MessageDto
): Promise<MessageDto> {
  const conversation = await prisma.conversation.findUnique({
    where: { id: conversationId },
    select: { user1Id: true, user2Id: true }
  });
  if (!conversation) return message;

  const recipientId =
    conversation.user1Id === message.senderId ? conversation.user2Id : conversation.user1Id;
  let delivered = message;
  if (message.status === "SENT" && callManager.isOnline(recipientId)) {
    const updated = await prisma.message.update({
      where: { id: message.id },
      data: { status: "DELIVERED" }
    });
    delivered = {
      ...message,
      status: updated.status,
      updatedAt: updated.updatedAt.toISOString()
    };
  }

  io.to(userRoom(conversation.user1Id))
    .to(userRoom(conversation.user2Id))
    .emit("message:new", delivered);

  if (delivered.status !== message.status) {
    io.to(userRoom(conversation.user1Id))
      .to(userRoom(conversation.user2Id))
      .emit("message:status", {
        messageId: delivered.id,
        status: delivered.status,
        userId: recipientId
      });
  }
  return delivered;
}

export async function emitMessageStatus(
  io: SocketIOServer,
  conversationId: string,
  messageId: string,
  status: MessageStatus,
  userId: string
): Promise<void> {
  await emitToConversation(io, conversationId, "message:status", { messageId, status, userId });
}
