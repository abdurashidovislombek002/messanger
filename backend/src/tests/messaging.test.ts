import type { FastifyInstance } from "fastify";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  auth,
  createConversation,
  createTestApp,
  registerUser,
  resetCalls,
  resetDatabase,
  type TestUser
} from "./helpers.js";

let app: FastifyInstance;
let alice: TestUser;
let bob: TestUser;
let carol: TestUser;
let conversationId: string;

async function sendText(
  user: TestUser,
  text: string,
  clientId?: string,
  targetConversation = conversationId
) {
  return app.inject({
    method: "POST",
    url: "/api/messages/text",
    headers: auth(user.accessToken),
    payload: { conversationId: targetConversation, text, clientId }
  });
}

beforeAll(async () => {
  app = await createTestApp();
});

beforeEach(async () => {
  await resetDatabase();
  resetCalls();
  alice = await registerUser(app, "alice");
  bob = await registerUser(app, "bob");
  carol = await registerUser(app, "carol");
  conversationId = (await createConversation(app, alice.accessToken, "bob")).id;
});

afterAll(async () => {
  await app.close();
});

describe("conversations and messages", () => {
  it("creates one conversation per pair and lists it for both users", async () => {
    const again = await createConversation(app, bob.accessToken, "alice");
    expect(again.id).toBe(conversationId);

    const aliceList = await app.inject({
      method: "GET",
      url: "/api/conversations",
      headers: auth(alice.accessToken)
    });
    expect(aliceList.statusCode).toBe(200);
    expect(aliceList.json()).toHaveLength(1);
    expect(aliceList.json()[0].otherUser.username).toBe("bob");

    const bobList = await app.inject({
      method: "GET",
      url: "/api/conversations",
      headers: auth(bob.accessToken)
    });
    expect(bobList.json()[0].otherUser.username).toBe("alice");
  });

  it("rejects self conversations, unknown users and unauthenticated access", async () => {
    const self = await app.inject({
      method: "POST",
      url: "/api/conversations",
      headers: auth(alice.accessToken),
      payload: { username: "alice" }
    });
    expect(self.statusCode).toBe(400);

    const unknown = await app.inject({
      method: "POST",
      url: "/api/conversations",
      headers: auth(alice.accessToken),
      payload: { username: "nobody" }
    });
    expect(unknown.statusCode).toBe(404);

    const anonymous = await app.inject({ method: "GET", url: "/api/conversations" });
    expect(anonymous.statusCode).toBe(401);
  });

  it("sends a sanitized text message and makes sending idempotent by clientId", async () => {
    const response = await sendText(
      alice,
      "<b>Hello</b>\n<script>alert(1)</script>  Bob",
      "client-1"
    );
    expect(response.statusCode).toBe(200);
    const message = response.json();
    expect(message).toMatchObject({
      conversationId,
      senderId: alice.id,
      type: "TEXT",
      status: "SENT",
      clientId: "client-1"
    });
    expect(message.text).toBe("Hello alert(1) Bob");

    const duplicate = await sendText(alice, "This should not create a second message", "client-1");
    expect(duplicate.statusCode).toBe(200);
    expect(duplicate.json().id).toBe(message.id);
  });

  it("rejects empty text and non-participants", async () => {
    const empty = await sendText(alice, "   ");
    expect(empty.statusCode).toBe(400);

    const outsider = await sendText(carol, "I should not be here");
    expect(outsider.statusCode).toBe(403);
    expect(outsider.json().error.code).toBe("FORBIDDEN");
  });

  it("paginates history and keeps messages in chronological order", async () => {
    for (let index = 0; index < 35; index += 1) {
      const response = await sendText(alice, `message ${index}`, `bulk-${index}`);
      expect(response.statusCode).toBe(200);
    }

    const first = await app.inject({
      method: "GET",
      url: `/api/conversations/${conversationId}/messages?limit=30`,
      headers: auth(bob.accessToken)
    });
    expect(first.statusCode).toBe(200);
    const page = first.json();
    expect(page.items).toHaveLength(30);
    expect(page.items[0].text).toBe("message 34");
    expect(page.items.at(-1).text).toBe("message 5");
    expect(page.nextCursor).toBeTruthy();

    const second = await app.inject({
      method: "GET",
      url: `/api/conversations/${conversationId}/messages?limit=30&cursor=${page.nextCursor}`,
      headers: auth(bob.accessToken)
    });
    expect(second.json().items).toHaveLength(5);
    expect(second.json().items.at(-1).text).toBe("message 0");
    expect(second.json().nextCursor).toBeNull();
  });

  it("marks incoming messages read and clears the unread count", async () => {
    const first = (await sendText(alice, "one")).json();
    await sendText(alice, "two");

    const before = await app.inject({
      method: "GET",
      url: "/api/conversations",
      headers: auth(bob.accessToken)
    });
    expect(before.json()[0].unreadCount).toBe(2);

    const read = await app.inject({
      method: "POST",
      url: `/api/conversations/${conversationId}/read`,
      headers: auth(bob.accessToken)
    });
    expect(read.statusCode).toBe(200);

    const after = await app.inject({
      method: "GET",
      url: "/api/conversations",
      headers: auth(bob.accessToken)
    });
    expect(after.json()[0].unreadCount).toBe(0);

    const history = await app.inject({
      method: "GET",
      url: `/api/conversations/${conversationId}/messages`,
      headers: auth(alice.accessToken)
    });
    expect(history.json().items.find((item: { id: string }) => item.id === first.id).status).toBe(
      "READ"
    );
  });

  it("blocks reading a conversation the user is not part of", async () => {
    const response = await app.inject({
      method: "GET",
      url: `/api/conversations/${conversationId}/messages`,
      headers: auth(carol.accessToken)
    });
    expect(response.statusCode).toBe(403);
  });
});
