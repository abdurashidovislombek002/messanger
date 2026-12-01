import type { FastifyInstance } from "fastify";
import { env } from "../config/env.js";
import { loginUser, logoutSession, refreshSession, registerUser } from "../modules/auth/service.js";
import { loginSchema, refreshSchema, registerSchema } from "../schemas/auth.js";
import { parseOrThrow } from "../utils/validate.js";

const publicAuthConfig = {
  public: true,
  rateLimit: { max: env.NODE_ENV === "test" ? 1000 : 10, timeWindow: "1 minute" }
};

export async function authRoutes(app: FastifyInstance): Promise<void> {
  app.post("/api/auth/register", { config: publicAuthConfig }, async (request) =>
    registerUser(parseOrThrow(registerSchema, request.body))
  );

  app.post("/api/auth/login", { config: publicAuthConfig }, async (request) =>
    loginUser(parseOrThrow(loginSchema, request.body))
  );

  app.post("/api/auth/refresh", { config: publicAuthConfig }, async (request) => {
    const { refreshToken } = parseOrThrow(refreshSchema, request.body);
    return refreshSession(refreshToken);
  });

  app.post("/api/auth/logout", { config: publicAuthConfig }, async (request) => {
    const { refreshToken } = parseOrThrow(refreshSchema, request.body);
    await logoutSession(refreshToken);
    return { ok: true };
  });
}
