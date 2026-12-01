import type { FastifyInstance } from "fastify";
import type { Socket } from "socket.io-client";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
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
let conversationId: string;
const sockets: Socket[] = [];

async function sendText(user: TestUser, text: string) {
  return app.inject({
    method: "POST",
    url: "/api/messages/text",
    headers: auth(user.accessToken),
    payload: { conversationId, text }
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
  conversationId = (await createConversation(app, alice.accessToken, "bob")).id;
});

afterEach(() => {
  while (sockets.length > 0) sockets.pop()?.disconnect();
});

afterAll(async () => {
  await app.close();
});

describe("realtime events", () => {
  it("marks messages delivered to online recipients and read in real time", async () => {
    const aliceSocket = await connectSocket(url, alice.accessToken);
    const bobSocket = await connectSocket(url, bob.accessToken);
    sockets.push(aliceSocket, bobSocket);

    const bobNew = waitForEvent<MessageDto>(
      bobSocket,
      "message:new",
      (message) => message.text === "hello bob"
    );
    const sent = await sendText(alice, "hello bob");
    expect(sent.statusCode).toBe(200);
    expect(sent.json().status).toBe("DELIVERED");

    const message = await bobNew;
    expect(message.status).toBe("DELIVERED");

    const aliceRead = waitForEvent<{ messageId: string; status: string }>(
      aliceSocket,
      "message:status",
      (payload) => payload.messageId === message.id && payload.status === "READ"
    );
    const read = await app.inject({
      method: "POST",
      url: `/api/conversations/${conversationId}/read`,
      headers: auth(bob.accessToken)
    });
    expect(read.statusCode).toBe(200);
    await expect(aliceRead).resolves.toMatchObject({ messageId: message.id, status: "READ" });
  });

  it("delivers queued messages when the recipient reconnects", async () => {
    const aliceSocket = await connectSocket(url, alice.accessToken);
    sockets.push(aliceSocket);

    const offlineSend = await sendText(alice, "while you were away");
    expect(offlineSend.statusCode).toBe(200);
    expect(offlineSend.json().status).toBe("SENT");
    const messageId = offlineSend.json().id as string;

    const delivered = waitForEvent<{ messageId: string; status: string }>(
      aliceSocket,
      "message:status",
      (payload) => payload.messageId === messageId && payload.status === "DELIVERED"
    );
    const bobSocket = await connectSocket(url, bob.accessToken);
    sockets.push(bobSocket);
    await expect(delivered).resolves.toMatchObject({ messageId, status: "DELIVERED" });
  });

  it("forwards typing indicators only to the other participant", async () => {
    const carol = await registerUser(app, "carol");
    await createConversation(app, alice.accessToken, "carol");
    const aliceSocket = await connectSocket(url, alice.accessToken);
    const bobSocket = await connectSocket(url, bob.accessToken);
    const carolSocket = await connectSocket(url, carol.accessToken);
    sockets.push(aliceSocket, bobSocket, carolSocket);

    const bobTyping = waitForEvent<{ userId: string; isTyping: boolean }>(
      bobSocket,
      "typing:update",
      (payload) => payload.userId === alice.id && payload.isTyping
    );
    let carolSawTyping = false;
    carolSocket.on("typing:update", () => {
      carolSawTyping = true;
    });

    aliceSocket.emit("typing:start", { conversationId });
    await expect(bobTyping).resolves.toMatchObject({ userId: alice.id, isTyping: true });
    expect(carolSawTyping).toBe(false);
  });

  it("rejects socket connections without a valid token", async () => {
    await expect(connectSocket(url, "not-a-token")).rejects.toThrow();
  });
});
