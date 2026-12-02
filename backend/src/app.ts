import cors from "@fastify/cors";
import rateLimit from "@fastify/rate-limit";
import Fastify from "fastify";
import { Server as SocketIOServer } from "socket.io";
import { corsOrigins, env } from "./config/env.js";
import { authPlugin } from "./plugins/auth.js";
import { errorPlugin } from "./plugins/error.js";
import { helmetPlugin } from "./plugins/helmet.js";
import { multipartPlugin } from "./plugins/multipart.js";
import { authRoutes } from "./routes/auth.js";
import { callRoutes } from "./routes/calls.js";
import { configRoutes } from "./routes/config.js";
import { conversationRoutes } from "./routes/conversations.js";
import { healthRoutes } from "./routes/health.js";
import { mediaRoutes } from "./routes/media.js";
import { messageRoutes } from "./routes/messages.js";
import { uploadRoutes } from "./routes/uploads.js";
import { userRoutes } from "./routes/users.js";
import { setupSocketIO } from "./modules/calls/signaling.js";

export async function createApp() {
  const app = Fastify({ logger: env.NODE_ENV !== "test", trustProxy: true });

  await helmetPlugin(app);
  await app.register(cors, {
    origin: corsOrigins(),
    exposedHeaders: ["Content-Range", "Accept-Ranges", "Content-Length", "Content-Disposition"]
  });
  await app.register(rateLimit, { global: true, max: 1000, timeWindow: "1 minute" });
  await errorPlugin(app);
  await authPlugin(app);
  await multipartPlugin(app);

  const io = new SocketIOServer(app.server, {
    cors: { origin: corsOrigins(), methods: ["GET", "POST"] }
  });
  app.decorate("io", io);
  setupSocketIO(io);

  await app.register(healthRoutes);
  await app.register(configRoutes);
  await app.register(authRoutes);
  await app.register(userRoutes);
  await app.register(conversationRoutes);
  await app.register(messageRoutes);
  await app.register(uploadRoutes);
  await app.register(mediaRoutes);
  await app.register(callRoutes);

  return app;
}
