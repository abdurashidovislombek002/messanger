import type { FastifyInstance } from "fastify";
import { getUserById, searchUsers } from "../modules/users/service.js";
import { searchQuerySchema } from "../schemas/users.js";
import { HttpError } from "../utils/http-error.js";
import { parseOrThrow } from "../utils/validate.js";

export async function userRoutes(app: FastifyInstance): Promise<void> {
  app.get("/api/users/me", async (request) => {
    const user = await getUserById(request.user!.id);
    if (!user) throw new HttpError(401, "User not found", "UNAUTHORIZED");
    return user;
  });

  app.get("/api/users/search", async (request) => {
    const { q } = parseOrThrow(searchQuerySchema, request.query);
    return searchUsers(q);
  });
}
