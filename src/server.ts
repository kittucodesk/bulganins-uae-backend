import { createApp } from "./app";
import { env } from "./config/env";
import { prisma } from "./config/prisma";
import { refreshSyncSchedules } from "./integrations/propertyaster/scheduler";

async function bootstrap() {
  const app = createApp();

  // Start HTTP server bound to 0.0.0.0 for container/platform reachability
  const port = Number(process.env.PORT) || env.PORT;
  const server = app.listen(port, "0.0.0.0", () => {
    console.log(`[server] ${env.APP_NAME} running on http://0.0.0.0:${port} (${env.NODE_ENV})`);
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
