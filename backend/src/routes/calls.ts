import type { FastifyInstance } from "fastify";
import { prisma } from "../db/prisma.js";
import { toCallLogDto } from "../modules/messages/types.js";

export async function callRoutes(app: FastifyInstance): Promise<void> {
  app.get("/api/calls/logs", async (request) => {
    const userId = request.user!.id;
    const logs = await prisma.callLog.findMany({
      where: { OR: [{ callerId: userId }, { calleeId: userId }] },
      orderBy: { startedAt: "desc" },
      take: 100
    });
    return logs.map(toCallLogDto);
  });
}
