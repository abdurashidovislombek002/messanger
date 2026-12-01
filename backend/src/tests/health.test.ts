import type { FastifyInstance } from "fastify";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

let app: FastifyInstance;

beforeAll(async () => {
  const { createApp } = await import("../app.js");
  app = await createApp();
  await app.ready();
});

afterAll(async () => {
  await app.close();
});

describe("health", () => {
  it("returns ok without touching the database", async () => {
    const response = await app.inject({ method: "GET", url: "/health" });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ ok: true });
  });
});
