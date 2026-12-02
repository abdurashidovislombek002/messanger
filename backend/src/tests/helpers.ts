import type { FastifyInstance } from "fastify";
import { io as createSocket, type Socket } from "socket.io-client";
import { createApp } from "../app.js";
import { prisma } from "../db/prisma.js";
import { callManager } from "../modules/calls/manager.js";

export type TestUser = {
  id: string;
  username: string;
  email: string;
  password: string;
  accessToken: string;
  refreshToken: string;
};

export async function createTestApp(): Promise<FastifyInstance> {
  const app = await createApp();
  await app.ready();
  return app;
}

export async function resetDatabase(): Promise<void> {
  await prisma.$executeRawUnsafe(
    'TRUNCATE TABLE "MessageAttachment", "RefreshToken", "CallLog", "Message", "MediaFile", "Conversation", "User" CASCADE;'
  );
}

export function resetCalls(): void {
  callManager.reset();
}

export async function registerUser(
  app: FastifyInstance,
  username: string,
  password = "correct-horse-battery"
): Promise<TestUser> {
  const email = `${username}@example.com`;
  const response = await app.inject({
    method: "POST",
    url: "/api/auth/register",
    payload: { username, email, password }
  });
  if (response.statusCode !== 200) {
    throw new Error(`register failed: ${response.statusCode} ${response.body}`);
  }
  const body = response.json() as {
    user: { id: string };
    accessToken: string;
    refreshToken: string;
  };
  return {
    id: body.user.id,
    username,
    email,
    password,
    accessToken: body.accessToken,
    refreshToken: body.refreshToken
  };
}

export function auth(token: string): Record<string, string> {
  return { authorization: `Bearer ${token}` };
}

export async function createConversation(
  app: FastifyInstance,
  token: string,
  username: string
): Promise<{ id: string }> {
  const response = await app.inject({
    method: "POST",
    url: "/api/conversations",
    headers: auth(token),
    payload: { username }
  });
  if (response.statusCode !== 200) {
    throw new Error(`conversation failed: ${response.statusCode} ${response.body}`);
  }
  return response.json() as { id: string };
}

export async function listen(app: FastifyInstance): Promise<string> {
  const address = await app.listen({ port: 0, host: "127.0.0.1" });
  return address;
}

export async function connectSocket(url: string, token: string): Promise<Socket> {
  const socket = createSocket(url, {
    transports: ["websocket"],
    auth: { token },
    reconnection: false,
    timeout: 5000
  });
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("socket connect timeout")), 5000);
    socket.once("connect", () => {
      clearTimeout(timer);
      resolve();
    });
    socket.once("connect_error", (error: Error) => {
      clearTimeout(timer);
      reject(error);
    });
  });
  return socket;
}

export function waitForEvent<T>(
  socket: Socket,
  event: string,
  predicate: (payload: T) => boolean = () => true,
  timeoutMs = 5000
): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(event, handler);
      reject(new Error(`timed out waiting for ${event}`));
    }, timeoutMs);
    const handler = (payload: T): void => {
      if (!predicate(payload)) return;
      clearTimeout(timer);
      socket.off(event, handler);
      resolve(payload);
    };
    socket.on(event, handler);
  });
}

export type MultipartFile = {
  field: string;
  filename: string;
  mimeType: string;
  content: Buffer | string;
};

export function multipartBody(
  fields: Record<string, string>,
  file: MultipartFile
): { payload: Buffer; headers: Record<string, string> } {
  return multipartFilesBody(fields, [file]);
}

export function multipartFilesBody(
  fields: Record<string, string>,
  files: MultipartFile[]
): { payload: Buffer; headers: Record<string, string> } {
  const boundary = `----messenger-test-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  const chunks: Buffer[] = [];
  for (const [name, value] of Object.entries(fields)) {
    chunks.push(
      Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="${name}"\r\n\r\n${value}\r\n`
      )
    );
  }
  for (const file of files) {
    chunks.push(
      Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="${file.field}"; filename="${file.filename}"\r\nContent-Type: ${file.mimeType}\r\n\r\n`
      )
    );
    chunks.push(Buffer.isBuffer(file.content) ? file.content : Buffer.from(file.content));
    chunks.push(Buffer.from("\r\n"));
  }
  chunks.push(Buffer.from(`--${boundary}--\r\n`));
  return {
    payload: Buffer.concat(chunks),
    headers: { "content-type": `multipart/form-data; boundary=${boundary}` }
  };
}
