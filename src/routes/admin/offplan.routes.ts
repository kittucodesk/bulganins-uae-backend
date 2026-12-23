import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../config/prisma";
import { asyncHandler } from "../../middleware/asyncHandler";
import { requirePermission } from "../../middleware/auth";
import { validate } from "../../middleware/validate";
import { offPlanProjectSyncService } from "../../integrations/propertyaster/offplan.service";
import { logActivity } from "../../utils/audit";
import { AppError } from "../../utils/errors";
import { buildPaginationMeta, getPagination } from "../../utils/pagination";
import { sendPaginated, sendSuccess } from "../../utils/response";
import { toSlug } from "../../utils/slug";

const router = Router();

const offPlanBodySchema = z.object({
  name: z.string().min(2).max(255),
  slug: z.string().min(2).max(220).optional(),
  referenceNo: z.string().max(100).optional().nullable(),
  developerId: z.number().int().positive().optional().nullable(),
  areaId: z.number().int().positive().optional().nullable(),
  projectStatus: z
    .enum(["launching", "under_construction", "ready_soon", "completed", "sold_out", "inactive", "unavailable"])
    .default("launching"),
  constructionStatus: z.string().max(120).optional().nullable(),
  handoverDate: z.string().max(80).optional().nullable(),
  completionPercent: z.coerce.number().int().min(0).max(100).optional().nullable(),
  startingPrice: z.coerce.number().nonnegative().optional().nullable(),
  currency: z.string().max(10).default("AED"),
  paymentPlanSummary: z.string().max(180).optional().nullable(),
  downPayment: z.string().max(120).optional().nullable(),
  expectedYield: z.string().max(40).optional().nullable(),
  totalFloors: z.coerce.number().int().positive().optional().nullable(),
  totalUnits: z.coerce.number().int().positive().optional().nullable(),
  emirate: z.string().max(80).default("Dubai"),
  city: z.string().max(100).default("Dubai"),
  community: z.string().max(160).optional().nullable(),
  locationText: z.string().max(255).optional().nullable(),
  description: z.string().optional().nullable(),
  customDescription: z.string().optional().nullable(),
  coverImage: z.string().max(500).optional().nullable(),
  gallery: z.array(z.string()).optional().nullable(),
  brochures: z.array(z.string()).optional().nullable(),
  floorPlans: z.array(z.string()).optional().nullable(),
  amenities: z.array(z.string()).optional().nullable(),
  unitTypes: z.array(z.string()).optional().nullable(),
  paymentPlans: z.array(z.any()).optional().nullable(),
  isFeatured: z.boolean().optional(),
  showOnHomepage: z.boolean().optional(),
  isActive: z.boolean().optional(),
  seoTitle: z.string().max(255).optional().nullable(),
  seoDescription: z.string().max(500).optional().nullable(),
  canonicalUrl: z.string().max(500).optional().nullable(),
  ogImage: z.string().max(500).optional().nullable(),
  lockedFields: z.array(z.string()).optional().nullable(),
});

router.get(
  "/",
  requirePermission("offplan.view"),
  asyncHandler(async (req, res) => {
    const { page, limit, skip } = getPagination(req);
    const search = String(req.query.search ?? "").trim();
    const status = req.query.status ? String(req.query.status) : undefined;
    const developerId = req.query.developerId ? Number(req.query.developerId) : undefined;
    const areaId = req.query.areaId ? Number(req.query.areaId) : undefined;

    const where: any = { deletedAt: null };
    if (status) where.projectStatus = status;
    if (developerId) where.developerId = developerId;
    if (areaId) where.areaId = areaId;
    if (search) {
      where.OR = [
        { name: { contains: search } },
        { community: { contains: search } },
        { externalId: { contains: search } },
        { referenceNo: { contains: search } },
      ];
    }

    const [items, total] = await Promise.all([
      prisma.offPlanProject.findMany({
        where,
        skip,
        take: limit,
        orderBy: [{ isFeatured: "desc" }, { updatedAt: "desc" }],
        include: {
          developer: { select: { id: true, name: true, slug: true } },
          area: { select: { id: true, name: true, slug: true } },
          _count: { select: { units: true } },
        },
      }),
      prisma.offPlanProject.count({ where }),
    ]);

    sendPaginated(res, items, buildPaginationMeta(page, limit, total));
  })
);

router.get(
  "/:id",
  requirePermission("offplan.view"),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const item = await prisma.offPlanProject.findFirst({
      where: { id, deletedAt: null },
      include: { developer: true, area: true, units: true, media: { orderBy: { sortOrder: "asc" } } },
    });
    if (!item) throw AppError.notFound("Off-plan project not found");
    sendSuccess(res, item);
  })
);

router.post(
  "/",
  requirePermission("offplan.create"),
  validate({ body: offPlanBodySchema }),
  asyncHandler(async (req, res) => {
    const slug = req.body.slug ? toSlug(req.body.slug) : `${toSlug(req.body.name)}-${Date.now()}`;
    const created = await prisma.offPlanProject.create({
      data: { ...req.body, slug, source: "manual" } as any,
    });
    await logActivity({
      userId: req.user?.id,
      action: "create",
      module: "offplan",
      entityType: "OffPlanProject",
      entityId: created.id,
      summary: `Created off-plan project "${created.name}"`,
      ipAddress: req.ip,
    });
    sendSuccess(res, created, 201);
  })
);

router.put(
  "/:id",
  requirePermission("offplan.edit"),
  validate({ body: offPlanBodySchema.partial() }),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const existing = await prisma.offPlanProject.findFirst({ where: { id, deletedAt: null } });
    if (!existing) throw AppError.notFound("Off-plan project not found");
    const updated = await prisma.offPlanProject.update({
      where: { id },
      data: {
        ...req.body,
        ...(req.body.slug ? { slug: toSlug(req.body.slug) } : {}),
      } as any,
    });
    await logActivity({
      userId: req.user?.id,
      action: "update",
      module: "offplan",
      entityType: "OffPlanProject",
      entityId: updated.id,
      summary: `Updated off-plan project "${updated.name}"`,
      ipAddress: req.ip,
    });
    sendSuccess(res, updated);
  })
);

router.post(
  "/:id/sync",
  requirePermission("sync.manage"),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const existing = await prisma.offPlanProject.findFirst({ where: { id, deletedAt: null } });
    if (!existing) throw AppError.notFound("Off-plan project not found");
    if (!existing.externalId) {
      throw AppError.badRequest("This project has no external PropertyAster ID to sync");
    }
    const log = await offPlanProjectSyncService.runSync({
      syncType: "single",
      triggeredById: req.user?.id,
      triggerSource: "single",
      targetExternalId: existing.externalId,
    });
    sendSuccess(res, log);
  })
);

router.delete(
  "/:id",
  requirePermission("offplan.delete"),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    await prisma.offPlanProject.update({ where: { id }, data: { deletedAt: new Date(), isActive: false } });
    await logActivity({
      userId: req.user?.id,
      action: "delete",
      module: "offplan",
      entityType: "OffPlanProject",
      entityId: id,
      summary: `Soft-deleted off-plan project #${id}`,
      ipAddress: req.ip,
    });
    sendSuccess(res, { deleted: true });
  })
);

export default router;
