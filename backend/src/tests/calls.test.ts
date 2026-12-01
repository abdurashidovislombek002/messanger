import type { FastifyInstance } from "fastify";
import type { Socket } from "socket.io-client";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "../db/prisma.js";
import {
  auth,
  connectSocket,
  createConversation,
  createTestApp,
  listen,
  registerUser,
  resetCalls,
  resetDatabase,
  waitForEvent,
  type TestUser
} from "./helpers.js";
import type { MessageDto } from "../modules/messages/types.js";

let app: FastifyInstance;
let url: string;
let alice: TestUser;
let bob: TestUser;
let carol: TestUser;
let conversationId: string;
const sockets: Socket[] = [];

async function connect(user: TestUser): Promise<Socket> {
  const socket = await connectSocket(url, user.accessToken);
  sockets.push(socket);
  return socket;
}

async function invite(socket: Socket, calleeId: string) {
  socket.emit("call:invite", {
    calleeId,
    offer: { type: "offer", sdp: "v=0\r\n" }
  });
}

beforeAll(async () => {
  app = await createTestApp();
  url = await listen(app);
});

beforeEach(async () => {
  await resetDatabase();
  resetCalls();
  alice = await registerUser(app, "alice");
  bob = await registerUser(app, "bob");
  carol = await registerUser(app, "carol");
  conversationId = (await createConversation(app, alice.accessToken, "bob")).id;
});

afterEach(() => {
  while (sockets.length > 0) sockets.pop()?.disconnect();
  resetCalls();
});

afterAll(async () => {
  await app.close();
});

describe("video calls", () => {
  it("rejects calls to people without an existing conversation", async () => {
    const socket = await connect(alice);
    const error = waitForEvent<{ message: string }>(socket, "error");
    await invite(socket, carol.id);
    await expect(error).resolves.toMatchObject({
      message: "You can only call someone you already have a conversation with"
    });
    expect(await prisma.callLog.count()).toBe(0);
  });

  it("rejects calling yourself", async () => {
    const socket = await connect(alice);
    const error = waitForEvent<{ message: string }>(socket, "error");
    await invite(socket, alice.id);
    await expect(error).resolves.toMatchObject({ message: "You cannot call yourself" });
  });

  it("connects, ends and writes a call entry into chat history", async () => {
    const aliceSocket = await connect(alice);
    const bobSocket = await connect(bob);

    const aliceRinging = waitForEvent<{ state: string }>(
      aliceSocket,
      "call:state",
      (payload) => payload.state === "ringing"
    );
    const bobIncoming = waitForEvent<{ callId: string; callerId: string }>(
      bobSocket,
      "call:incoming"
    );
    await invite(aliceSocket, bob.id);
    const incoming = await bobIncoming;
    await expect(aliceRinging).resolves.toMatchObject({ state: "ringing" });
    expect(incoming.callerId).toBe(alice.id);

    const aliceAnswered = waitForEvent<{ callId: string }>(aliceSocket, "call:answered");
    const connected = waitForEvent<{ callId: string }>(bobSocket, "call:connected");
    bobSocket.emit("call:respond", {
      callId: incoming.callId,
      accept: true,
      answer: { type: "answer", sdp: "v=0\r\n" }
    });
    await expect(aliceAnswered).resolves.toMatchObject({ callId: incoming.callId });
    await expect(connected).resolves.toMatchObject({ callId: incoming.callId });

    const connectedLog = await prisma.callLog.findUnique({ where: { id: incoming.callId } });
    expect(connectedLog?.status).toBe("CONNECTED");

    const callMessage = waitForEvent<MessageDto>(
      aliceSocket,
      "message:new",
      (message) => message.type === "CALL"
    );
    const bobEnded = waitForEvent<{ callId: string }>(bobSocket, "call:ended");
    aliceSocket.emit("call:end", { callId: incoming.callId });
    await expect(bobEnded).resolves.toMatchObject({ callId: incoming.callId });
    await expect(callMessage).resolves.toMatchObject({
      conversationId,
      senderId: alice.id,
      type: "CALL"
    });

    const log = await prisma.callLog.findUnique({ where: { id: incoming.callId } });
    expect(log?.status).toBe("COMPLETED");
    expect(log?.endedAt).toBeTruthy();

    const history = await app.inject({
      method: "GET",
      url: `/api/conversations/${conversationId}/messages`,
      headers: auth(bob.accessToken)
    });
    const entry = (history.json().items as MessageDto[]).find((message) => message.type === "CALL");
    expect(entry?.text).toMatch(/^Video call - /);
  });

  it("records declined calls and chat entries", async () => {
    const aliceSocket = await connect(alice);
    const bobSocket = await connect(bob);
    const incoming = waitForEvent<{ callId: string }>(bobSocket, "call:incoming");
    await invite(aliceSocket, bob.id);
    const call = await incoming;

    const rejected = waitForEvent<{ reason: string }>(
      aliceSocket,
      "call:rejected",
      (payload) => payload.reason === "declined"
    );
    const callMessage = waitForEvent<MessageDto>(
      aliceSocket,
      "message:new",
      (message) => message.type === "CALL"
    );
    bobSocket.emit("call:respond", { callId: call.callId, accept: false });
    await expect(rejected).resolves.toMatchObject({ reason: "declined" });
    await expect(callMessage).resolves.toMatchObject({ type: "CALL", text: "Video call declined" });

    const log = await prisma.callLog.findUnique({ where: { id: call.callId } });
    expect(log?.status).toBe("DECLINED");
  });

  it("records offline calls and chat entries", async () => {
    const aliceSocket = await connect(alice);
    const bobSocket = await connect(bob);
    bobSocket.disconnect();
    await new Promise((resolve) => setTimeout(resolve, 100));

    const rejected = waitForEvent<{ reason: string }>(
      aliceSocket,
      "call:rejected",
      (payload) => payload.reason === "offline"
    );
    const callMessage = waitForEvent<MessageDto>(
      aliceSocket,
      "message:new",
      (message) => message.type === "CALL"
    );
    await invite(aliceSocket, bob.id);
    await expect(rejected).resolves.toMatchObject({ reason: "offline" });
    await expect(callMessage).resolves.toMatchObject({
      type: "CALL",
      text: "Missed video call (offline)"
    });

    const log = await prisma.callLog.findFirst({ where: { callerId: alice.id, calleeId: bob.id } });
    expect(log?.status).toBe("OFFLINE");
  });

  it("requires an SDP answer when accepting a call", async () => {
    const aliceSocket = await connect(alice);
    const bobSocket = await connect(bob);
    const incoming = waitForEvent<{ callId: string }>(bobSocket, "call:incoming");
    await invite(aliceSocket, bob.id);
    const call = await incoming;

    const error = waitForEvent<{ message: string }>(bobSocket, "error");
    bobSocket.emit("call:respond", { callId: call.callId, accept: true });
    await expect(error).resolves.toMatchObject({
      message: "An answer is required to accept a call"
    });
  });

  it("rejects a second call while a user is busy", async () => {
    await createConversation(app, carol.accessToken, "alice");
    const aliceSocket = await connect(alice);
    const bobSocket = await connect(bob);
    const carolSocket = await connect(carol);

    const incoming = waitForEvent<{ callId: string }>(bobSocket, "call:incoming");
    await invite(aliceSocket, bob.id);
    const call = await incoming;

    const rejected = waitForEvent<{ reason: string }>(
      carolSocket,
      "call:rejected",
      (payload) => payload.reason === "busy"
    );
    await invite(carolSocket, alice.id);
    await expect(rejected).resolves.toMatchObject({ reason: "busy" });

    const log = await prisma.callLog.findFirst({
      where: { callerId: carol.id, calleeId: alice.id }
    });
    expect(log?.status).toBe("BUSY");
    aliceSocket.emit("call:end", { callId: call.callId });
  });
});
