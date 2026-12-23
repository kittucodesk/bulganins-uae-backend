import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../config/prisma";
import { asyncHandler } from "../../middleware/asyncHandler";
import { requirePermission } from "../../middleware/auth";
import { validate } from "../../middleware/validate";
import { secondaryPropertySyncService } from "../../integrations/propertyaster/secondary.service";
import { logActivity } from "../../utils/audit";
import { AppError } from "../../utils/errors";
import { buildPaginationMeta, getPagination } from "../../utils/pagination";
import { sendPaginated, sendSuccess } from "../../utils/response";
import { toSlug } from "../../utils/slug";

const router = Router();

const propertyBodySchema = z.object({
  title: z.string().min(2).max(255),
  slug: z.string().min(2).max(220).optional(),
  referenceNo: z.string().max(100).optional().nullable(),
  purpose: z.enum(["sale", "rent"]).default("sale"),
  status: z.enum(["active", "inactive", "draft", "sold", "rented", "unavailable", "archived"]).default("active"),
  statusLabel: z.string().max(120).optional().nullable(),
  statusBadge: z.string().max(40).optional().nullable(),
  category: z.string().max(80).optional().nullable(),
  typeLabel: z.string().max(100).optional().nullable(),
  propertyTypeId: z.number().int().positive().optional().nullable(),
  developerId: z.number().int().positive().optional().nullable(),
  areaId: z.number().int().positive().optional().nullable(),
  agentId: z.number().int().positive().optional().nullable(),
  price: z.coerce.number().nonnegative(),
  currency: z.string().max(10).default("AED"),
  pricePeriod: z.string().max(40).optional().nullable(),
  bedrooms: z.coerce.number().int().nonnegative().default(0),
  bathrooms: z.coerce.number().int().nonnegative().default(0),
  areaSqft: z.coerce.number().nonnegative().optional().nullable(),
  furnishing: z.string().max(60).optional().nullable(),
  completionStatus: z.string().max(80).optional().nullable(),
  expectedYield: z.string().max(40).optional().nullable(),
  paymentPlan: z.string().max(150).optional().nullable(),
  emirate: z.string().max(80).default("Dubai"),
  city: z.string().max(100).default("Dubai"),
  community: z.string().max(160).optional().nullable(),
  subCommunity: z.string().max(160).optional().nullable(),
  buildingName: z.string().max(180).optional().nullable(),
  locationText: z.string().max(255).optional().nullable(),
  description: z.string().optional().nullable(),
  customDescription: z.string().optional().nullable(),
  features: z.array(z.string()).optional().nullable(),
  coverImage: z.string().max(500).optional().nullable(),
  gallery: z.array(z.string()).optional().nullable(),
  floorPlanUrl: z.string().max(500).optional().nullable(),
  brochureUrl: z.string().max(500).optional().nullable(),
  isWaterfront: z.boolean().optional(),
  isBranded: z.boolean().optional(),
  hasPrivatePool: z.boolean().optional(),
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
  requirePermission("properties.view"),
  asyncHandler(async (req, res) => {
    const { page, limit, skip } = getPagination(req);
    const search = String(req.query.search ?? "").trim();
    const purpose = req.query.purpose ? String(req.query.purpose) : undefined;
    const status = req.query.status ? String(req.query.status) : undefined;
    const source = req.query.source ? String(req.query.source) : undefined;
    const typeLabel = req.query.type ? String(req.query.type) : undefined;

    const where: any = { deletedAt: null };
    if (purpose === "sale" || purpose === "rent") where.purpose = purpose;
    if (status) where.status = status;
    if (source === "manual" || source === "propertyaster") where.source = source;
    if (typeLabel) where.typeLabel = typeLabel;
    if (search) {
      where.OR = [
        { title: { contains: search } },
        { referenceNo: { contains: search } },
        { externalId: { contains: search } },
        { community: { contains: search } },
        { locationText: { contains: search } },
        { buildingName: { contains: search } },
      ];
    }

    const [items, total] = await Promise.all([
      prisma.property.findMany({
        where,
        skip,
        take: limit,
        orderBy: [{ isFeatured: "desc" }, { updatedAt: "desc" }],
        include: {
          developer: { select: { id: true, name: true, slug: true } },
          area: { select: { id: true, name: true, slug: true } },
          agent: { select: { id: true, name: true, slug: true } },
        },
      }),
      prisma.property.count({ where }),
    ]);

    sendPaginated(res, items, buildPaginationMeta(page, limit, total));
  })
);

router.get(
  "/:id",
  requirePermission("properties.view"),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isFinite(id)) throw AppError.badRequest("Invalid property ID");
    const item = await prisma.property.findFirst({
      where: { id, deletedAt: null },
      include: {
        developer: true,
        area: true,
        agent: true,
        propertyType: true,
        media: { orderBy: { sortOrder: "asc" } },
        amenities: { include: { amenity: true } },
      },
    });
    if (!item) throw AppError.notFound("Property not found");
    sendSuccess(res, item);
  })
);

router.post(
  "/",
  requirePermission("properties.create"),
  validate({ body: propertyBodySchema }),
  asyncHandler(async (req, res) => {
    const slug = req.body.slug ? toSlug(req.body.slug) : `${toSlug(req.body.title)}-${Date.now()}`;
    const created = await prisma.property.create({
      data: { ...req.body, slug, source: "manual" } as any,
    });
    await logActivity({
      userId: req.user?.id,
      action: "create",
      module: "properties",
      entityType: "Property",
      entityId: created.id,
      summary: `Created property "${created.title}"`,
      ipAddress: req.ip,
    });
    sendSuccess(res, created, 201);
  })
);

router.put(
  "/:id",
  requirePermission("properties.edit"),
  validate({ body: propertyBodySchema.partial() }),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isFinite(id)) throw AppError.badRequest("Invalid property ID");
    const existing = await prisma.property.findFirst({ where: { id, deletedAt: null } });
    if (!existing) throw AppError.notFound("Property not found");

    const updated = await prisma.property.update({
      where: { id },
      data: {
        ...req.body,
        ...(req.body.slug ? { slug: toSlug(req.body.slug) } : {}),
      } as any,
    });
    await logActivity({
      userId: req.user?.id,
      action: "update",
      module: "properties",
      entityType: "Property",
      entityId: updated.id,
      summary: `Updated property "${updated.title}"`,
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
    const existing = await prisma.property.findFirst({ where: { id, deletedAt: null } });
    if (!existing) throw AppError.notFound("Property not found");
    if (!existing.externalId) {
      throw AppError.badRequest("This property has no external PropertyAster ID to sync");
    }
    const log = await secondaryPropertySyncService.runSync({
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
  requirePermission("properties.delete"),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    await prisma.property.update({ where: { id }, data: { deletedAt: new Date(), isActive: false } });
    await logActivity({
      userId: req.user?.id,
      action: "delete",
      module: "properties",
      entityType: "Property",
      entityId: id,
      summary: `Soft-deleted property #${id}`,
      ipAddress: req.ip,
    });
    sendSuccess(res, { deleted: true });
  })
);

export default router;
