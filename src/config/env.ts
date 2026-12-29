import dotenv from "dotenv";
import { z } from "zod";

dotenv.config();

/**
 * Resolve DATABASE_URL from platform-injected DB_* environment variables when present,
 * avoiding accidental localhost/127.0.0.1 fallbacks on managed database platforms.
 */
function resolveDatabaseUrl(): string {
  const existing = process.env.DATABASE_URL?.trim() ?? "";
  const dbHost = process.env.DB_HOST?.trim();
  const dbPort = process.env.DB_PORT?.trim() || "3306";
  const dbName = process.env.DB_NAME?.trim();
  const dbUser = process.env.DB_USER?.trim();
  const dbPassword = process.env.DB_PASSWORD ?? "";

  const isLocalHostUrl = /@(?:localhost|127\.0\.0\.1)(?::|\/)/i.test(existing);
  const hasPlatformDbVars = Boolean(dbHost && dbName && dbUser);

  if (hasPlatformDbVars && (!existing || isLocalHostUrl)) {
    const encodedUser = encodeURIComponent(dbUser!);
    const encodedPass = encodeURIComponent(dbPassword);
    const constructed = `mysql://${encodedUser}:${encodedPass}@${dbHost}:${dbPort}/${dbName}`;
    process.env.DATABASE_URL = constructed;
    return constructed;
  }

  return existing;
}

const resolvedDatabaseUrl = resolveDatabaseUrl();
if (resolvedDatabaseUrl) {
  process.env.DATABASE_URL = resolvedDatabaseUrl;
}

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  PORT: z.coerce.number().int().positive().default(5000),
  APP_NAME: z.string().default("Bulganins UAE CMS API"),
  FRONTEND_URL: z.string().default("http://localhost:3000"),
  ADMIN_URL: z.string().default("http://localhost:3001"),
  CORS_ORIGINS: z.string().default("http://localhost:3000,http://localhost:3001"),

  DATABASE_URL: z.string().min(1, "DATABASE_URL or DB_HOST/DB_PORT/DB_NAME/DB_USER/DB_PASSWORD is required"),

  JWT_SECRET: z.string().min(16, "JWT_SECRET must be at least 16 chars"),
  JWT_EXPIRES_IN: z.string().default("1d"),
  JWT_REFRESH_SECRET: z.string().min(16, "JWT_REFRESH_SECRET must be at least 16 chars"),
  JWT_REFRESH_EXPIRES_IN: z.string().default("7d"),
  ENCRYPTION_KEY: z
    .string()
    .regex(/^[0-9a-fA-F]{64}$/, "ENCRYPTION_KEY must be a 64-character hex string (32 bytes)")
    .optional(),

  SEED_ADMIN_EMAIL: z.string().email().default("admin@bulganins.com"),
  SEED_ADMIN_PASSWORD: z.string().min(8).default("ChangeMe!2026"),
  SEED_ADMIN_NAME: z.string().default("Super Administrator"),

  UPLOAD_DIR: z.string().default("uploads"),
  MAX_FILE_SIZE_MB: z.coerce.number().int().positive().default(15),

  // AWS S3 Media Storage (optional — falls back to local disk UPLOAD_DIR when unset)
  AWS_ACCESS_KEY_ID: z.string().optional().default(""),
  AWS_SECRET_ACCESS_KEY: z.string().optional().default(""),
  AWS_REGION: z.string().optional().default(""),
  AWS_S3_BUCKET: z.string().optional().default(""),
  AWS_S3_FOLDER: z.string().optional().default(""),

  SMTP_HOST: z.string().optional().default(""),
  SMTP_PORT: z.coerce.number().int().positive().default(587),
  SMTP_SECURE: z.string().optional().default("false"),
  SMTP_USER: z.string().optional().default(""),
  SMTP_PASS: z.string().optional().default(""),
  SMTP_FROM: z.string().default("Bulganins UAE <no-reply@bulganins.com>"),
  ENQUIRY_NOTIFICATION_EMAIL: z.string().optional().default(""),

  PROPERTYASTER_SECONDARY_BASE_URL: z.string().optional().default(""),
  PROPERTYASTER_SECONDARY_API_KEY: z.string().optional().default(""),
  PROPERTYASTER_OFFPLAN_BASE_URL: z.string().optional().default(""),
  PROPERTYASTER_OFFPLAN_API_KEY: z.string().optional().default(""),
  PROPERTYASTER_SYNC_CRON_SECONDARY: z.string().default("0 */4 * * *"),
  PROPERTYASTER_SYNC_CRON_OFFPLAN: z.string().default("0 */6 * * *"),
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  console.error("Invalid environment variables:", parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsed.data;
if (env.NODE_ENV === "production" && !env.ENCRYPTION_KEY) {
  console.error("Invalid environment variables: ENCRYPTION_KEY (64 hex chars) is required in production.");
  process.exit(1);
}
export const corsOrigins = env.CORS_ORIGINS.split(",")
  .map((o) => o.trim())
  .filter(Boolean);
