import { createApp } from "./app";
import { env } from "./config/env";
import { prisma } from "./config/prisma";
import { refreshSyncSchedules } from "./integrations/propertyaster/scheduler";

async function bootstrap() {
  const app = createApp();

  // Start HTTP server
  const server = app.listen(env.PORT, () => {
    console.log(`[server] ${env.APP_NAME} running on http://localhost:${env.PORT} (${env.NODE_ENV})`);
  });

  // Load scheduled PropertyAster sync jobs if DB is reachable
  try {
    await prisma.$connect();
    await refreshSyncSchedules();
  } catch (err) {
    console.warn("[server] Database not reachable on startup; scheduler skipped:", (err as Error).message);
  }

  const shutdown = async () => {
    console.log("[server] Shutting down gracefully...");
    server.close(async () => {
      await prisma.$disconnect();
      process.exit(0);
    });
  };

  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

void bootstrap();
