import type { FastifyInstance } from "fastify";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  auth,
  createConversation,
  createTestApp,
  multipartBody,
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

async function upload(
  user: TestUser,
  kind: "voice" | "video-note",
  options: {
    content?: string;
    mimeType?: string;
    duration?: number;
    waveform?: string;
  } = {}
) {
  const multipart = multipartBody(
    {
      conversationId,
      duration: String(options.duration ?? 5),
      ...(options.waveform ? { waveform: options.waveform } : {})
    },
    {
      field: "file",
      filename: kind === "voice" ? "voice.webm" : "note.webm",
      mimeType: options.mimeType ?? (kind === "voice" ? "audio/webm" : "video/webm"),
      content: options.content ?? "audio-bytes"
    }
  );
  return app.inject({
    method: "POST",
    url: `/api/messages/${kind}`,
    headers: { ...auth(user.accessToken), ...multipart.headers },
    payload: multipart.payload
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

describe("voice and video note media", () => {
  it("uploads a voice note and exposes an absolute signed URL to participants", async () => {
    const response = await upload(alice, "voice", {
      content: "voice-payload",
      waveform: JSON.stringify([0.1, 0.5, 1, 2])
    });
    expect(response.statusCode).toBe(200);
    const message = response.json();
    expect(message.type).toBe("VOICE");
    expect(message.media).toMatchObject({
      duration: 5,
      mimeType: "audio/webm",
      waveform: [0.1, 0.5, 1, 1]
    });
    expect(message.media.url).toMatch(
      /^http:\/\/localhost:3000\/api\/media\/[^?]+\?expires=\d+&sig=[a-f0-9]{64}$/
    );

    const bobUrl = await app.inject({
      method: "GET",
      url: `/api/media/${message.media.id}/url`,
      headers: auth(bob.accessToken)
    });
    expect(bobUrl.statusCode).toBe(200);
    expect(bobUrl.json().url).toMatch(/^http:\/\/localhost:3000\//);
    expect(bobUrl.json().url).toContain("expires=");

    const carolUrl = await app.inject({
      method: "GET",
      url: `/api/media/${message.media.id}/url`,
      headers: auth(carol.accessToken)
    });
    expect(carolUrl.statusCode).toBe(403);

    const anonymous = await app.inject({
      method: "GET",
      url: `/api/media/${message.media.id}/url`
    });
    expect(anonymous.statusCode).toBe(401);

    const signed = new URL(bobUrl.json().url);
    const mediaResponse = await app.inject({
      method: "GET",
      url: `${signed.pathname}${signed.search}`,
      headers: { origin: "http://localhost:5173" }
    });
    expect(mediaResponse.statusCode).toBe(200);
    expect(mediaResponse.headers["content-type"]).toContain("audio/webm");
    expect(mediaResponse.headers["cross-origin-resource-policy"]).toBe("cross-origin");
    expect(mediaResponse.headers["accept-ranges"]).toBe("bytes");
    expect(mediaResponse.headers["access-control-allow-origin"]).toBe("http://localhost:5173");
    expect(mediaResponse.headers["access-control-expose-headers"]).toContain("Content-Range");
    expect(mediaResponse.rawPayload.toString()).toBe("voice-payload");

    const ranged = await app.inject({
      method: "GET",
      url: `${signed.pathname}${signed.search}`,
      headers: { range: "bytes=0-4" }
    });
    expect(ranged.statusCode).toBe(206);
    expect(ranged.headers["content-range"]).toBe("bytes 0-4/13");
    expect(ranged.headers["content-length"]).toBe("5");
    expect(ranged.headers["accept-ranges"]).toBe("bytes");
    expect(ranged.rawPayload.toString()).toBe("voice");
  });

  it("rejects tampered signed URLs and unsupported ranges", async () => {
    const message = (await upload(alice, "voice")).json();
    const url = new URL(message.media.url);
    url.searchParams.set("sig", "0".repeat(64));
    const tampered = await app.inject({ method: "GET", url: `${url.pathname}${url.search}` });
    expect(tampered.statusCode).toBe(403);

    const validUrl = new URL(message.media.url);
    const invalidRange = await app.inject({
      method: "GET",
      url: `${validUrl.pathname}${validUrl.search}`,
      headers: { range: "bytes=999-1000" }
    });
    expect(invalidRange.statusCode).toBe(416);
  });

  it("enforces duration, mime type and file size limits", async () => {
    const tooLong = await upload(alice, "voice", { duration: 61 });
    expect(tooLong.statusCode).toBe(400);
    expect(tooLong.json().error.code).toBe("INVALID_DURATION");

    const zero = await upload(alice, "voice", { duration: 0 });
    expect(zero.statusCode).toBe(400);

    const wrongMime = await upload(alice, "voice", {
      mimeType: "video/webm"
    });
    expect(wrongMime.statusCode).toBe(415);
    expect(wrongMime.json().error.code).toBe("UNSUPPORTED_MIME_TYPE");

    const tooLarge = await upload(alice, "voice", {
      content: "x".repeat(5000)
    });
    expect(tooLarge.statusCode).toBe(413);
    expect(tooLarge.json().error.code).toBe("FILE_TOO_LARGE");
  });

  it("uploads a video note with the same authorization rules", async () => {
    const message = (await upload(bob, "video-note", { duration: 12 })).json();
    expect(message.type).toBe("VIDEO_NOTE");
    expect(message.media.duration).toBe(12);

    const outsider = await upload(carol, "video-note");
    expect(outsider.statusCode).toBe(403);
  });
});
