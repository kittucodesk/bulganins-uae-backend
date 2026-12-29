import { Router } from "express";
import bcrypt from "bcryptjs";
import { IntegrationType, SyncType } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../../config/prisma";
import { asyncHandler } from "../../middleware/asyncHandler";
import { requirePermission } from "../../middleware/auth";
import { validate } from "../../middleware/validate";
import { offPlanProjectSyncService } from "../../integrations/propertyaster/offplan.service";
import { offPlanV2SyncService } from "../../integrations/propertyaster/offplanV2.service";
import { refreshSyncSchedules } from "../../integrations/propertyaster/scheduler";
import { secondaryPropertySyncService } from "../../integrations/propertyaster/secondary.service";
import { logActivity } from "../../utils/audit";
import { encryptSecret } from "../../utils/crypto";
import { AppError } from "../../utils/errors";
import { buildPaginationMeta, getPagination } from "../../utils/pagination";
import { sendPaginated, sendSuccess } from "../../utils/response";

// ─── USERS & ROLES ──────────────────────────────────────
export const usersRouter = Router();

usersRouter.get("/", requirePermission("users.view"), asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req);
  const [items, total] = await Promise.all([
    prisma.user.findMany({
      where: { deletedAt: null },
      skip,
      take: limit,
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        avatar: true,
        isActive: true,
        lastLoginAt: true,
        createdAt: true,
        role: { select: { id: true, name: true, slug: true } },
      },
    }),
    prisma.user.count({ where: { deletedAt: null } }),
  ]);
  sendPaginated(res, items, buildPaginationMeta(page, limit, total));
}));

usersRouter.get("/roles/all", requirePermission("users.view"), asyncHandler(async (_req, res) => {
  const roles = await prisma.role.findMany({
    include: { permissions: { include: { permission: true } } },
    orderBy: { id: "asc" },
  });
  sendSuccess(res, roles);
}));

usersRouter.post(
  "/",
  requirePermission("users.create"),
  validate({
    body: z.object({
      name: z.string().min(2).max(150),
      email: z.string().email(),
      password: z.string().min(8),
      phone: z.string().max(40).optional().nullable(),
      roleId: z.number().int().positive(),
      isActive: z.boolean().optional(),
    }),
  }),
  asyncHandler(async (req, res) => {
    const passwordHash = await bcrypt.hash(req.body.password, 12);
    const created = await prisma.user.create({
      data: {
        name: req.body.name,
        email: req.body.email.toLowerCase(),
        passwordHash,
        phone: req.body.phone ?? null,
        roleId: req.body.roleId,
        isActive: req.body.isActive ?? true,
      },
      select: { id: true, name: true, email: true, roleId: true, isActive: true, createdAt: true },
    });
    await logActivity({ userId: req.user?.id, action: "create", module: "users", entityId: created.id, summary: `Created user ${created.email}` });
    sendSuccess(res, created, 201);
  })
);

usersRouter.put(
  "/:id",
  requirePermission("users.edit"),
  validate({
    body: z.object({
      name: z.string().min(2).max(150).optional(),
      phone: z.string().max(40).optional().nullable(),
      roleId: z.number().int().positive().optional(),
      isActive: z.boolean().optional(),
      password: z.string().min(8).optional(),
    }),
  }),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const data: Record<string, unknown> = { ...req.body };
    if (req.body.password) {
      data.passwordHash = await bcrypt.hash(req.body.password, 12);
      delete data.password;
    }
    const updated = await prisma.user.update({
      where: { id },
      data: data as any,
      select: { id: true, name: true, email: true, roleId: true, isActive: true },
    });
    sendSuccess(res, updated);
  })
);

// ─── API INTEGRATIONS (Encrypted Credentials) ───────────
export const integrationsRouter = Router();

integrationsRouter.get("/", requirePermission("integrations.view"), asyncHandler(async (_req, res) => {
  const items = await prisma.apiIntegration.findMany({
    select: {
      id: true,
      type: true,
      name: true,
      baseUrl: true,
      authMethod: true,
      endpointsConfig: true,
      fieldMappingConfig: true,
      isConfigured: true,
      isEnabled: true,
      syncCron: true,
      lastSyncAt: true,
      lastSyncStatus: true,
      lastSyncMessage: true,
      apiKeyEncrypted: true, // mapped to boolean below — never exposed!
      updatedAt: true,
    },
  });
  sendSuccess(
    res,
    items.map(({ apiKeyEncrypted, ...rest }) => ({ ...rest, hasApiKey: Boolean(apiKeyEncrypted) }))
  );
}));

integrationsRouter.put(
  "/:type",
  requirePermission("integrations.manage"),
  validate({
    body: z.object({
      name: z.string().max(150).optional(),
      baseUrl: z.string().url().optional().nullable(),
      apiKey: z.string().optional(),
      apiSecret: z.string().optional(),
      customHeaders: z.record(z.string()).optional(),
      authMethod: z.enum(["bearer", "api_key_header", "basic", "custom"]).optional(),
      endpointsConfig: z.any().optional().nullable(),
      fieldMappingConfig: z.any().optional().nullable(),
      isEnabled: z.boolean().optional(),
      syncCron: z.string().max(60).optional(),
    }),
  }),
  asyncHandler(async (req, res) => {
    const typeParam = String(req.params.type) as IntegrationType;
    if (!Object.values(IntegrationType).includes(typeParam)) {
      throw AppError.badRequest("Invalid integration type");
    }

    const data: Record<string, unknown> = {};
    if (req.body.name !== undefined) data.name = req.body.name;
    if (req.body.baseUrl !== undefined) data.baseUrl = req.body.baseUrl;
    if (req.body.authMethod !== undefined) data.authMethod = req.body.authMethod;
    if (req.body.endpointsConfig !== undefined) data.endpointsConfig = req.body.endpointsConfig;
    if (req.body.fieldMappingConfig !== undefined) data.fieldMappingConfig = req.body.fieldMappingConfig;
    if (req.body.isEnabled !== undefined) data.isEnabled = req.body.isEnabled;
    if (req.body.syncCron !== undefined) data.syncCron = req.body.syncCron;
    if (req.body.apiKey) data.apiKeyEncrypted = encryptSecret(req.body.apiKey);
    if (req.body.apiSecret) data.apiSecretEncrypted = encryptSecret(req.body.apiSecret);
    if (req.body.customHeaders) data.customHeadersEnc = encryptSecret(JSON.stringify(req.body.customHeaders));

    const existing = await prisma.apiIntegration.findUnique({ where: { type: typeParam } });
    const nextBaseUrl = (data.baseUrl as string | undefined) ?? existing?.baseUrl;
    const nextEndpoints = (data.endpointsConfig as any) ?? existing?.endpointsConfig;
    const nextMapping = (data.fieldMappingConfig as any) ?? existing?.fieldMappingConfig;
    data.isConfigured = Boolean(nextBaseUrl && nextEndpoints?.listPath && nextMapping?.externalId);

    const updated = await prisma.apiIntegration.upsert({
      where: { type: typeParam },
      update: data as any,
      create: {
        type: typeParam,
        name: req.body.name ?? typeParam,
        ...(data as any),
      },
      select: {
        id: true,
        type: true,
        name: true,
        baseUrl: true,
        authMethod: true,
        isConfigured: true,
        isEnabled: true,
        syncCron: true,
        updatedAt: true,
      },
    });

    await refreshSyncSchedules();
    await logActivity({
      userId: req.user?.id,
      action: "update",
      module: "integrations",
      entityId: updated.id,
      summary: `Updated integration settings for ${typeParam}`,
    });

    sendSuccess(res, updated);
  })
);

// ─── SYNC TRIGGERS & LOGS ───────────────────────────────
export const syncRouter = Router();

syncRouter.post(
  "/secondary",
  requirePermission("sync.manage"),
  asyncHandler(async (req, res) => {
    const syncType: SyncType = req.body?.syncType === "incremental" ? "incremental" : "full";
    const result = await secondaryPropertySyncService.runSync({
      syncType,
      triggeredById: req.user?.id,
      triggerSource: "manual",
    });
    sendSuccess(res, result);
  })
);

syncRouter.post(
  "/offplan",
  requirePermission("sync.manage"),
  asyncHandler(async (req, res) => {
    const syncType: SyncType = req.body?.syncType === "incremental" ? "incremental" : "full";
    const result = await offPlanProjectSyncService.runSync({
      syncType,
      triggeredById: req.user?.id,
      triggerSource: "manual",
    });
    sendSuccess(res, result);
  })
);

syncRouter.post(
  "/offplan/all",
  requirePermission("sync.manage"),
  asyncHandler(async (req, res) => {
    const result = await offPlanV2SyncService.syncAll({
      triggerSource: "manual",
      triggeredById: req.user?.id,
    });
    sendSuccess(res, result);
  })
);

syncRouter.post(
  "/offplan/masters",
  requirePermission("sync.manage"),
  asyncHandler(async (req, res) => {
    const result = await offPlanV2SyncService.syncMasters({
      triggerSource: "manual",
      triggeredById: req.user?.id,
    });
    sendSuccess(res, result);
  })
);

syncRouter.post(
  "/offplan/developers",
  requirePermission("sync.manage"),
  asyncHandler(async (req, res) => {
    const result = await offPlanV2SyncService.syncDevelopers({
      triggerSource: "manual",
      triggeredById: req.user?.id,
    });
    sendSuccess(res, result);
  })
);

syncRouter.post(
  "/offplan/districts",
  requirePermission("sync.manage"),
  asyncHandler(async (req, res) => {
    const result = await offPlanV2SyncService.syncDistricts({
      triggerSource: "manual",
      triggeredById: req.user?.id,
    });
    sendSuccess(res, result);
  })
);

syncRouter.post(
  "/offplan/projects",
  requirePermission("sync.manage"),
  asyncHandler(async (req, res) => {
    const maxPages = req.body?.maxPages ? Number(req.body.maxPages) : undefined;
    const limit = req.body?.limit ? Number(req.body.limit) : undefined;
    const result = await offPlanV2SyncService.syncProjects({
      triggerSource: "manual",
      triggeredById: req.user?.id,
      maxPages,
      limit,
    });
    sendSuccess(res, result);
  })
);

syncRouter.post(
  "/offplan/projects/:id",
  requirePermission("sync.manage"),
  asyncHandler(async (req, res) => {
    const result = await offPlanV2SyncService.syncProjectDetail(String(req.params.id), {
      triggeredById: req.user?.id,
    });
    sendSuccess(res, result);
  })
);

syncRouter.get(
  "/logs",
  requirePermission("sync.view"),
  asyncHandler(async (req, res) => {
    const { page, limit, skip } = getPagination(req);
    const [items, total] = await Promise.all([
      prisma.syncLog.findMany({
        skip,
        take: limit,
        orderBy: { startedAt: "desc" },
        include: {
          integration: { select: { id: true, type: true, name: true } },
          triggeredBy: { select: { id: true, name: true, email: true } },
        },
      }),
      prisma.syncLog.count(),
    ]);
    sendPaginated(res, items, buildPaginationMeta(page, limit, total));
  })
);

// ─── AUDIT LOGS ─────────────────────────────────────────
export const auditRouter = Router();

auditRouter.get(
  "/",
  requirePermission("audit.view"),
  asyncHandler(async (req, res) => {
    const { page, limit, skip } = getPagination(req, 30);
    const moduleFilter = req.query.module ? String(req.query.module) : undefined;
    const where: any = moduleFilter ? { module: moduleFilter } : {};
    const [items, total] = await Promise.all([
      prisma.activityLog.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: "desc" },
        include: { user: { select: { id: true, name: true, email: true } } },
      }),
      prisma.activityLog.count({ where }),
    ]);
    sendPaginated(res, items, buildPaginationMeta(page, limit, total));
  })
);
