import type { Server as SocketIOServer } from "socket.io";

declare module "fastify" {
  interface FastifyContextConfig {
    public?: boolean;
  }

  interface FastifyRequest {
    user?: { id: string; username: string };
  }

  interface FastifyReply {
    user?: { id: string; username: string };
  }

  interface FastifyInstance {
    io: SocketIOServer;
  }
}

export {};
