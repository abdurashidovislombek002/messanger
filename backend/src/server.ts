import { createApp } from "./app.js";
import { env } from "./config/env.js";
import { prisma } from "./db/prisma.js";
import { startMaintenance, stopMaintenance } from "./modules/media/cleanup.js";

async function main(): Promise<void> {
  const app = await createApp();
  const address = await app.listen({ port: env.PORT, host: "0.0.0.0" });
  app.log.info(`messenger backend listening at ${address}`);
  startMaintenance((message) => app.log.info(message));

  let shuttingDown = false;
  const shutdown = (signal: string): void => {
    if (shuttingDown) return;
    shuttingDown = true;
    app.log.info(`received ${signal}, shutting down`);

    const forceExit = setTimeout(() => {
      app.log.error("graceful shutdown timed out");
      process.exit(1);
    }, 10_000);
    forceExit.unref();

    stopMaintenance();
    void Promise.allSettled([
      new Promise<void>((resolve) => app.io.close(() => resolve())),
      app.close(),
      prisma.$disconnect()
    ]).finally(() => {
      clearTimeout(forceExit);
      process.exit(0);
    });
  };

  for (const signal of ["SIGINT", "SIGTERM"] as const) {
    process.on(signal, () => shutdown(signal));
  }
}

void main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
