import path from "path";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import cookieParser from "cookie-parser";
import { corsOrigins, env } from "./config/env";
import { authenticate } from "./middleware/auth";
import { errorHandler, notFoundHandler } from "./middleware/errorHandler";
import { apiRateLimiter } from "./middleware/rateLimiter";
import authRoutes from "./routes/auth.routes";
import publicRoutes, { renderSitemapXml } from "./routes/public.routes";
import frontendRoutes from "./routes/frontend.routes";
import dashboardRoutes from "./routes/admin/dashboard.routes";
import propertiesRoutes from "./routes/admin/properties.routes";
import offplanRoutes from "./routes/admin/offplan.routes";
import { agentsRouter, areasRouter, developersRouter, teamRouter } from "./routes/admin/entities.routes";
import { blogsRouter, homepageRouter, miscCmsRouter, navigationRouter, pagesRouter } from "./routes/admin/content.routes";
import enquiriesRoutes from "./routes/admin/enquiries.routes";
import mediaRoutes from "./routes/admin/media.routes";
import { auditRouter, integrationsRouter, syncRouter, usersRouter } from "./routes/admin/system.routes";

export function createApp() {
  const app = express();

  app.set("trust proxy", 1);

  app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));
  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || corsOrigins.includes(origin) || env.NODE_ENV === "development") {
          callback(null, true);
        } else {
          callback(new Error(`Origin ${origin} not allowed by CORS`));
        }
      },
      credentials: true,
    })
  );
  app.use(express.json({ limit: "5mb" }));
  app.use(express.urlencoded({ extended: true }));
  app.use(cookieParser());
  app.use(morgan(env.NODE_ENV === "production" ? "combined" : "dev"));

  // Static uploads directory
  app.use("/uploads", express.static(path.resolve(process.cwd(), env.UPLOAD_DIR)));

  // Root & Health check endpoints (200 OK for platform health checks)
  const healthResponse = (_req: express.Request, res: express.Response) => {
    res.status(200).json({
      success: true,
      service: env.APP_NAME,
      status: "ok",
      timestamp: new Date().toISOString(),
    });
  };
  app.get("/", healthResponse);
  app.get("/health", healthResponse);
  app.get("/api/health", healthResponse);

  app.get("/robots.txt", (_req, res) => {
    res.type("text/plain").send("User-agent: *\nAllow: /\nSitemap: https://api.bulganins.ae/sitemap.xml\n");
  });

  app.get("/sitemap.xml", async (_req, res, next) => {
    try {
      const xml = await renderSitemapXml(env.FRONTEND_URL.replace(/\/$/, ""));
      res.type("application/xml").send(xml);
    } catch (err) {
      next(err);
    }
  });

  app.use("/api", apiRateLimiter);

  // Public & Auth routes
  app.use("/api/auth", authRoutes);
  app.use("/api/public", publicRoutes);
  app.use("/api", frontendRoutes);

  // Protected Admin CMS routes
  app.use("/api/admin", authenticate);
  app.use("/api/admin/dashboard", dashboardRoutes);
  app.use("/api/admin/properties", propertiesRoutes);
  app.use("/api/admin/offplan", offplanRoutes);
  app.use("/api/admin/developers", developersRouter);
  app.use("/api/admin/areas", areasRouter);
  app.use("/api/admin/agents", agentsRouter);
  app.use("/api/admin/team", teamRouter);
  app.use("/api/admin/blogs", blogsRouter);
  app.use("/api/admin/pages", pagesRouter);
  app.use("/api/admin/homepage", homepageRouter);
  app.use("/api/admin/navigation", navigationRouter);
  app.use("/api/admin/enquiries", enquiriesRoutes);
  app.use("/api/admin/media", mediaRoutes);
  app.use("/api/admin/users", usersRouter);
  app.use("/api/admin/integrations", integrationsRouter);
  app.use("/api/admin/sync", syncRouter);
  app.use("/api/admin/audit-logs", auditRouter);
  app.use("/api/admin", miscCmsRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
