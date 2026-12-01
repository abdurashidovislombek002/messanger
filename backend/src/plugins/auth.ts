import type { FastifyInstance } from "fastify";
import { verifyAccessToken } from "../modules/auth/tokens.js";
import { HttpError } from "../utils/http-error.js";

export async function authPlugin(app: FastifyInstance): Promise<void> {
  app.addHook("onRequest", async (request, reply) => {
    if (request.routeOptions.config?.public === true) return;

    const match = /^Bearer\s+(.+)$/i.exec(request.headers.authorization ?? "");
    if (!match) throw new HttpError(401, "Missing bearer token", "UNAUTHORIZED");

    const payload = verifyAccessToken(match[1]?.trim() ?? "");
    if (!payload) throw new HttpError(401, "Invalid or expired access token", "UNAUTHORIZED");

    const user = { id: payload.sub, username: payload.username };
    request.user = user;
    reply.user = user;
  });
}
