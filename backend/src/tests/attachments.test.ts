import type { FastifyInstance } from "fastify";
import sharp from "sharp";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  auth,
  createConversation,
  createTestApp,
  multipartBody,
  resetCalls,
  resetDatabase,
  registerUser,
  type TestUser
} from "./helpers.js";

let app: FastifyInstance;
let alice: TestUser;
let bob: TestUser;
let carol: TestUser;
let conversationId: string;

async function pngBuffer(width = 4, height = 3): Promise<Buffer> {
  return sharp({
    create: {
      width,
      height,
      channels: 3,
      background: { r: 20, g: 80, b: 160 }
    }
  })
    .png()
    .toBuffer();
}

async function uploadFile(
  user: TestUser,
  input: {
    content: Buffer | string;
    filename?: string;
    mimeType?: string;
    conversation?: string;
  }
) {
  const multipart = multipartBody(
    {},
    {
      field: "file",
      filename: input.filename ?? "photo.png",
      mimeType: input.mimeType ?? "image/png",
      content: input.content
    }
  );
  return app.inject({
    method: "POST",
    url: `/api/uploads?conversationId=${input.conversation ?? conversationId}`,
    headers: { ...auth(user.accessToken), ...multipart.headers },
    payload: multipart.payload
  });
}

async function attach(
  user: TestUser,
  mediaIds: string[],
  options: { clientId?: string; caption?: string; conversation?: string } = {}
) {
  return app.inject({
    method: "POST",
    url: "/api/messages/attachments",
    headers: auth(user.accessToken),
    payload: {
      conversationId: options.conversation ?? conversationId,
      mediaIds,
      ...(options.clientId ? { clientId: options.clientId } : {}),
      ...(options.caption ? { caption: options.caption } : {})
    }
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

describe("message attachments", () => {
  it("uploads and attaches images with thumbnails, dimensions and a sanitized caption", async () => {
    const first = await uploadFile(alice, { content: await pngBuffer(8, 6) });
    expect(first.statusCode).toBe(200);
    expect(first.json()).toMatchObject({
      kind: "IMAGE",
      mimeType: "image/png",
      width: 8,
      height: 6,
      originalFilename: "photo.png"
    });
    expect(first.json().thumbnailUrl).toContain("/thumbnail?");

    const second = await uploadFile(alice, {
      content: await pngBuffer(3, 9),
      filename: "second.png"
    });
    expect(second.statusCode).toBe(200);

    const response = await attach(alice, [first.json().id, second.json().id], {
      caption: "  hello <b>world</b>  ",
      clientId: "attachment-1"
    });
    expect(response.statusCode).toBe(200);
    const message = response.json();
    expect(message).toMatchObject({
      type: "IMAGE",
      text: "hello world",
      clientId: "attachment-1",
      status: "SENT"
    });
    expect(message.attachments).toHaveLength(2);
    expect(message.attachments[0]).toMatchObject({
      id: first.json().id,
      width: 8,
      height: 6,
      originalFilename: "photo.png"
    });
    expect(message.attachments[0].url).toMatch(/^http:\/\/localhost:3000\/api\/media\//);
    expect(message.attachments[0].thumbnailUrl).toMatch(/\/thumbnail\?expires=\d+&sig=/);

    const history = await app.inject({
      method: "GET",
      url: `/api/conversations/${conversationId}/messages`,
      headers: auth(bob.accessToken)
    });
    expect(history.statusCode).toBe(200);
    expect(history.json().items[0].attachments).toHaveLength(2);

    const thumbnailPath = new URL(message.attachments[0].thumbnailUrl);
    const thumbnail = await app.inject({
      method: "GET",
      url: `${thumbnailPath.pathname}${thumbnailPath.search}`
    });
    expect(thumbnail.statusCode).toBe(200);
    expect(thumbnail.headers["content-type"]).toContain("image/jpeg");
    expect(thumbnail.headers["cross-origin-resource-policy"]).toBe("cross-origin");
  });

  it("uses VIDEO and FILE message types based on the uploaded media", async () => {
    const mp4Header = Buffer.concat([
      Buffer.from([0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d]),
      Buffer.alloc(80, 1)
    ]);
    const video = await uploadFile(alice, {
      content: mp4Header,
      filename: "clip.mp4",
      mimeType: "video/mp4"
    });
    expect(video.statusCode).toBe(200);
    expect(video.json().kind).toBe("VIDEO");
    const videoMessage = await attach(alice, [video.json().id]);
    expect(videoMessage.statusCode).toBe(200);
    expect(videoMessage.json().type).toBe("VIDEO");

    const text = await uploadFile(alice, {
      content: "plain text attachment",
      filename: "notes.txt",
      mimeType: "text/plain"
    });
    expect(text.statusCode).toBe(200);
    expect(text.json().kind).toBe("FILE");
    const textMessage = await attach(alice, [text.json().id]);
    expect(textMessage.statusCode).toBe(200);
    expect(textMessage.json().type).toBe("FILE");

    const image = await uploadFile(alice, { content: await pngBuffer() });
    const mixedFile = await uploadFile(alice, {
      content: "another text file",
      filename: "mixed.txt",
      mimeType: "text/plain"
    });
    const mixed = await attach(alice, [image.json().id, mixedFile.json().id]);
    expect(mixed.statusCode).toBe(200);
    expect(mixed.json().type).toBe("FILE");
  });

  it("rejects dangerous files, mime mismatches and non-participants", async () => {
    const html = await uploadFile(alice, {
      content: "<!doctype html><script>alert(1)</script>",
      filename: "page.txt",
      mimeType: "text/plain"
    });
    expect(html.statusCode).toBe(415);
    expect(html.json().error.code).toBe("UNSUPPORTED_FILE_TYPE");

    const dangerousName = await uploadFile(alice, {
      content: "plain text",
      filename: "program.exe",
      mimeType: "text/plain"
    });
    expect(dangerousName.statusCode).toBe(415);
    expect(dangerousName.json().error.code).toBe("UNSUPPORTED_FILE_TYPE");

    const mismatch = await uploadFile(alice, {
      content: await pngBuffer(),
      filename: "fake.mp4",
      mimeType: "video/mp4"
    });
    expect(mismatch.statusCode).toBe(415);
    expect(mismatch.json().error.code).toBe("MIME_MISMATCH");

    const outsider = await uploadFile(carol, { content: await pngBuffer() });
    expect(outsider.statusCode).toBe(403);
  });

  it("does not allow attaching another user's upload or attaching an upload twice", async () => {
    const bobUpload = await uploadFile(bob, { content: await pngBuffer() });
    expect(bobUpload.statusCode).toBe(200);
    const stolen = await attach(alice, [bobUpload.json().id]);
    expect(stolen.statusCode).toBe(404);

    const ownUpload = await uploadFile(alice, { content: await pngBuffer() });
    const first = await attach(alice, [ownUpload.json().id]);
    expect(first.statusCode).toBe(200);
    const second = await attach(alice, [ownUpload.json().id]);
    expect(second.statusCode).toBe(400);
    expect(second.json().error.code).toBe("VALIDATION_ERROR");
  });

  it("returns the existing message for a repeated clientId and discards the new staged file", async () => {
    const firstUpload = await uploadFile(alice, { content: await pngBuffer() });
    const first = await attach(alice, [firstUpload.json().id], { clientId: "same-id" });
    expect(first.statusCode).toBe(200);

    const secondUpload = await uploadFile(alice, { content: await pngBuffer() });
    const duplicate = await attach(alice, [secondUpload.json().id], { clientId: "same-id" });
    expect(duplicate.statusCode).toBe(200);
    expect(duplicate.json().id).toBe(first.json().id);

    const discarded = await attach(alice, [secondUpload.json().id]);
    expect(discarded.statusCode).toBe(404);
  });
});
