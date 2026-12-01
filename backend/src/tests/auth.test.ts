import type { FastifyInstance } from "fastify";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "../db/prisma.js";
import { auth, createTestApp, registerUser, resetCalls, resetDatabase } from "./helpers.js";

let app: FastifyInstance;

beforeAll(async () => {
  app = await createTestApp();
});

beforeEach(async () => {
  await resetDatabase();
  resetCalls();
});

afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
});

describe("auth", () => {
  it("registers a user and returns a token pair", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/api/auth/register",
      payload: {
        username: "Alice_1",
        email: "Alice@Example.com",
        password: "correct-horse-battery",
        displayName: "Alice"
      }
    });
    expect(response.statusCode).toBe(200);
    const body = response.json();
    expect(body.user).toMatchObject({
      username: "alice_1",
      displayName: "Alice"
    });
    expect(body.user.email).toBeUndefined();
    expect(body.user.passwordHash).toBeUndefined();
    expect(typeof body.accessToken).toBe("string");
    expect(typeof body.refreshToken).toBe("string");
  });

  it("rejects duplicate usernames and emails", async () => {
    await registerUser(app, "alice");
    const duplicate = await app.inject({
      method: "POST",
      url: "/api/auth/register",
      payload: { username: "alice", email: "other@example.com", password: "password123" }
    });
    expect(duplicate.statusCode).toBe(409);
    expect(duplicate.json().error.code).toBe("CONFLICT");

    const duplicateEmail = await app.inject({
      method: "POST",
      url: "/api/auth/register",
      payload: { username: "other", email: "alice@example.com", password: "password123" }
    });
    expect(duplicateEmail.statusCode).toBe(409);
  });

  it("validates registration input", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/api/auth/register",
      payload: { username: "a", email: "not-an-email", password: "short" }
    });
    expect(response.statusCode).toBe(400);
    expect(response.json().error.code).toBe("VALIDATION_ERROR");
  });

  it("logs in by username or email and rejects bad credentials", async () => {
    const user = await registerUser(app, "alice");

    const byUsername = await app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { emailOrUsername: "alice", password: user.password }
    });
    expect(byUsername.statusCode).toBe(200);

    const byEmail = await app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { emailOrUsername: user.email, password: user.password }
    });
    expect(byEmail.statusCode).toBe(200);

    const wrong = await app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { emailOrUsername: "alice", password: "wrong-password" }
    });
    expect(wrong.statusCode).toBe(401);
    expect(wrong.json().error.code).toBe("INVALID_CREDENTIALS");
  });

  it("rotates refresh tokens and revokes the whole family on reuse", async () => {
    const user = await registerUser(app, "alice");
    const first = await app.inject({
      method: "POST",
      url: "/api/auth/refresh",
      payload: { refreshToken: user.refreshToken }
    });
    expect(first.statusCode).toBe(200);
    const rotated = first.json();
    expect(rotated.refreshToken).not.toBe(user.refreshToken);

    const reused = await app.inject({
      method: "POST",
      url: "/api/auth/refresh",
      payload: { refreshToken: user.refreshToken }
    });
    expect(reused.statusCode).toBe(401);

    const afterReuse = await app.inject({
      method: "POST",
      url: "/api/auth/refresh",
      payload: { refreshToken: rotated.refreshToken }
    });
    expect(afterReuse.statusCode).toBe(401);
  });

  it("protects authenticated routes and serves the current user", async () => {
    const user = await registerUser(app, "alice");
    const anonymous = await app.inject({ method: "GET", url: "/api/users/me" });
    expect(anonymous.statusCode).toBe(401);

    const me = await app.inject({
      method: "GET",
      url: "/api/users/me",
      headers: auth(user.accessToken)
    });
    expect(me.statusCode).toBe(200);
    expect(me.json()).toMatchObject({ id: user.id, username: "alice", displayName: "alice" });
  });

  it("revokes refresh tokens on logout", async () => {
    const user = await registerUser(app, "alice");
    const logout = await app.inject({
      method: "POST",
      url: "/api/auth/logout",
      payload: { refreshToken: user.refreshToken }
    });
    expect(logout.statusCode).toBe(200);

    const refresh = await app.inject({
      method: "POST",
      url: "/api/auth/refresh",
      payload: { refreshToken: user.refreshToken }
    });
    expect(refresh.statusCode).toBe(401);
  });
});
