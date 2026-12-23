import { Router } from "express";
import { z } from "zod";
import { prisma } from "../config/prisma";
import { env } from "../config/env";
import { asyncHandler } from "../middleware/asyncHandler";
import { enquiryRateLimiter } from "../middleware/rateLimiter";
import { validate } from "../middleware/validate";
import { sha256 } from "../utils/crypto";
import { AppError } from "../utils/errors";
import { sendMail } from "../utils/mailer";
import { buildPaginationMeta, getPagination } from "../utils/pagination";
import { sendPaginated, sendSuccess } from "../utils/response";

const router = Router();

// ─── PROPERTIES (Buy & Rent) ────────────────────────────
router.get(
  "/properties/featured",
  asyncHandler(async (req, res) => {
    const purpose = req.query.purpose ? String(req.query.purpose).toLowerCase() : undefined;
    const where: any = { isActive: true, status: "active", isFeatured: true, deletedAt: null };
    if (purpose === "sale" || purpose === "buy") where.purpose = "sale";
    if (purpose === "rent") where.purpose = "rent";

    const items = await prisma.property.findMany({
      where,
      take: 12,
      orderBy: { createdAt: "desc" },
      include: {
        developer: { select: { name: true, slug: true } },
        area: { select: { name: true, slug: true } },
        agent: { select: { name: true, slug: true, phone: true, whatsapp: true, profileImage: true } },
      },
    });
    sendSuccess(res, items.map(({ rawPayload: _r, lockedFields: _l, ...rest }) => rest));
  })
);

router.get(
  "/properties/filters",
  asyncHandler(async (_req, res) => {
    const [areas, types, furnishings, priceAgg] = await Promise.all([
      prisma.area.findMany({
        where: { status: "published", deletedAt: null },
        select: { name: true, slug: true },
        orderBy: { name: "asc" },
      }),
      prisma.property.findMany({
        where: { isActive: true, status: "active", deletedAt: null, typeLabel: { not: null } },
        select: { typeLabel: true },
        distinct: ["typeLabel"],
      }),
      prisma.property.findMany({
        where: { isActive: true, status: "active", deletedAt: null, furnishing: { not: null } },
        select: { furnishing: true },
        distinct: ["furnishing"],
      }),
      prisma.property.aggregate({
        where: { isActive: true, status: "active", deletedAt: null },
        _min: { price: true },
        _max: { price: true },
      }),
    ]);

    sendSuccess(res, {
      communities: areas,
      propertyTypes: types.map((t) => t.typeLabel).filter(Boolean),
      furnishingOptions: furnishings.map((f) => f.furnishing).filter(Boolean),
      minPrice: priceAgg._min.price ?? 0,
      maxPrice: priceAgg._max.price ?? 0,
    });
  })
);

router.get(
  "/properties",
  asyncHandler(async (req, res) => {
    const { page, limit, skip } = getPagination(req, 12, 60);
    const rawPurpose = String(req.query.purpose ?? "").toLowerCase();
    const purpose = rawPurpose === "buy" ? "sale" : rawPurpose;
    const type = req.query.type ? String(req.query.type) : undefined;
    const community = req.query.community ? String(req.query.community) : undefined;
    const areaSlug = req.query.area ? String(req.query.area) : community;
    const search = String(req.query.q ?? req.query.search ?? "").trim();
    const beds = req.query.beds ?? req.query.minBeds;
    const furnishing = req.query.furnishing ? String(req.query.furnishing) : undefined;
    const minPrice = req.query.minPrice ? Number(req.query.minPrice) : undefined;
    const maxPrice = req.query.maxPrice ? Number(req.query.maxPrice) : undefined;
    const minArea = req.query.minArea ? Number(req.query.minArea) : undefined;
    const sort = String(req.query.sort ?? "featured");

    const where: any = { isActive: true, status: "active", deletedAt: null };
    if (purpose === "sale" || purpose === "rent") where.purpose = purpose;
    if (type && type !== "All" && type !== "All Types") where.typeLabel = type;
    if (furnishing && furnishing !== "All") where.furnishing = furnishing;
    if (beds && String(beds) !== "All Beds" && String(beds) !== "All") {
      if (String(beds) === "5+") where.bedrooms = { gte: 5 };
      else if (Number.isFinite(Number(beds))) where.bedrooms = Number(beds);
    }
    if (minPrice || maxPrice) {
      where.price = {};
      if (minPrice && Number.isFinite(minPrice)) where.price.gte = minPrice;
      if (maxPrice && Number.isFinite(maxPrice)) where.price.lte = maxPrice;
    }
    if (minArea && Number.isFinite(minArea)) {
      where.areaSqft = { gte: minArea };
    }
    if (areaSlug) {
      where.OR = [
        { area: { slug: areaSlug } },
        { community: { contains: areaSlug.replace(/-/g, " ") } },
      ];
    }
    if (search) {
      where.AND = [
        ...(where.AND ?? []),
        {
          OR: [
            { title: { contains: search } },
            { locationText: { contains: search } },
            { community: { contains: search } },
            { buildingName: { contains: search } },
            { referenceNo: { contains: search } },
          ],
        },
      ];
    }

    const orderBy: any =
      sort === "price_asc" || sort === "price-asc"
        ? [{ price: "asc" }]
        : sort === "price_desc" || sort === "price-desc"
          ? [{ price: "desc" }]
          : sort === "area_desc"
            ? [{ areaSqft: "desc" }]
            : [{ isFeatured: "desc" }, { createdAt: "desc" }];

    const [items, total] = await Promise.all([
      prisma.property.findMany({
        where,
        skip,
        take: limit,
        orderBy,
        include: {
          developer: { select: { name: true, slug: true } },
          area: { select: { name: true, slug: true } },
          agent: { select: { name: true, slug: true, phone: true, whatsapp: true, profileImage: true } },
        },
      }),
      prisma.property.count({ where }),
    ]);

    sendPaginated(
      res,
      items.map(({ rawPayload: _r, lockedFields: _l, ...rest }) => rest),
      buildPaginationMeta(page, limit, total)
    );
  })
);

router.get(
  "/properties/:slug",
  asyncHandler(async (req, res) => {
    const slug = String(req.params.slug);
    const item = await prisma.property.findFirst({
      where: { slug, isActive: true, deletedAt: null },
      include: {
        developer: { select: { id: true, name: true, slug: true, logo: true, tier: true } },
        area: { select: { id: true, name: true, slug: true, emirate: true, avgYield: true } },
        agent: {
          select: {
            id: true, name: true, slug: true, designation: true,
            phone: true, whatsapp: true, email: true, profileImage: true, reraNumber: true,
          },
        },
        media: { orderBy: { sortOrder: "asc" } },
        amenities: { include: { amenity: true } },
      },
    });
    if (!item) throw AppError.notFound("Property not found");
    const { rawPayload: _r, lockedFields: _l, ...safe } = item;
    sendSuccess(res, safe);
  })
);

// ─── OFF-PLAN PROJECTS ──────────────────────────────────
router.get(
  "/projects/featured",
  asyncHandler(async (_req, res) => {
    const items = await prisma.offPlanProject.findMany({
      where: { isActive: true, isFeatured: true, deletedAt: null },
      take: 12,
      orderBy: { createdAt: "desc" },
      include: {
        developer: { select: { name: true, slug: true } },
        area: { select: { name: true, slug: true } },
      },
    });
    sendSuccess(res, items.map(({ rawPayload: _r, lockedFields: _l, ...rest }) => rest));
  })
);

router.get(
  "/projects",
  asyncHandler(async (req, res) => {
    const { page, limit, skip } = getPagination(req, 12, 60);
    const search = String(req.query.q ?? req.query.search ?? "").trim();
    const developer = req.query.developer ? String(req.query.developer) : undefined;
    const community = req.query.community ? String(req.query.community) : undefined;
    const handover = req.query.handover ? String(req.query.handover) : undefined;
    const status = req.query.status ? String(req.query.status) : undefined;

    const where: any = { isActive: true, deletedAt: null };
    if (status && status !== "All") where.projectStatus = status;
    if (developer && developer !== "All Developers") where.developer = { slug: developer };
    if (community && community !== "All Communities") where.area = { slug: community };
    if (handover && handover !== "All Handovers") where.handoverDate = { contains: handover };
    if (search) {
      where.OR = [{ name: { contains: search } }, { community: { contains: search } }, { locationText: { contains: search } }];
    }

    const [items, total] = await Promise.all([
      prisma.offPlanProject.findMany({
        where,
        skip,
        take: limit,
        orderBy: [{ isFeatured: "desc" }, { createdAt: "desc" }],
        include: {
          developer: { select: { name: true, slug: true } },
          area: { select: { name: true, slug: true } },
        },
      }),
      prisma.offPlanProject.count({ where }),
    ]);

    sendPaginated(
      res,
      items.map(({ rawPayload: _r, lockedFields: _l, ...rest }) => rest),
      buildPaginationMeta(page, limit, total)
    );
  })
);

router.get(
  "/projects/:slug",
  asyncHandler(async (req, res) => {
    const item = await prisma.offPlanProject.findFirst({
      where: { slug: String(req.params.slug), isActive: true, deletedAt: null },
      include: {
        developer: { select: { id: true, name: true, slug: true, logo: true, tier: true, specialty: true, description: true } },
        area: { select: { id: true, name: true, slug: true, emirate: true, shortDesc: true } },
        units: true,
        media: { orderBy: { sortOrder: "asc" } },
      },
    });
    if (!item) throw AppError.notFound("Project not found");
    const { rawPayload: _r, lockedFields: _l, ...safe } = item;
    sendSuccess(res, safe);
  })
);

// ─── DEVELOPERS ─────────────────────────────────────────
router.get(
  "/developers",
  asyncHandler(async (_req, res) => {
    const items = await prisma.developer.findMany({
      where: { isPublished: true, deletedAt: null },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      include: { _count: { select: { offPlanProjects: true, properties: true } } },
    });
    sendSuccess(res, items.map(({ rawPayload: _r, lockedFields: _l, ...rest }) => rest));
  })
);

router.get(
  "/developers/:slug",
  asyncHandler(async (req, res) => {
    const item = await prisma.developer.findFirst({
      where: { slug: String(req.params.slug), isPublished: true, deletedAt: null },
      include: {
        offPlanProjects: { where: { isActive: true, deletedAt: null } },
        properties: { where: { isActive: true, status: "active", deletedAt: null }, take: 20 },
      },
    });
    if (!item) throw AppError.notFound("Developer not found");
    const { rawPayload: _r, lockedFields: _l, ...safe } = item;
    sendSuccess(res, safe);
  })
);

router.get(
  "/developers/:slug/projects",
  asyncHandler(async (req, res) => {
    const dev = await prisma.developer.findFirst({
      where: { slug: String(req.params.slug), isPublished: true, deletedAt: null },
      select: { id: true },
    });
    if (!dev) throw AppError.notFound("Developer not found");
    const projects = await prisma.offPlanProject.findMany({
      where: { developerId: dev.id, isActive: true, deletedAt: null },
      orderBy: [{ isFeatured: "desc" }, { createdAt: "desc" }],
    });
    sendSuccess(res, projects.map(({ rawPayload: _r, lockedFields: _l, ...rest }) => rest));
  })
);

// ─── ENQUIRY ENDPOINTS ──────────────────────────────────
const enquiryBodySchema = z.object({
  fullName: z.string().min(2).max(160).optional(),
  name: z.string().min(2).max(160).optional(),
  email: z.string().email(),
  phone: z.string().min(6).max(60),
  whatsapp: z.string().max(60).optional().nullable(),
  message: z.string().max(3000).optional().nullable(),
  sourcePage: z.string().max(255).optional().nullable(),
  referenceText: z.string().max(255).optional().nullable(),
  propertyId: z.number().int().positive().optional().nullable(),
  offPlanProjectId: z.number().int().positive().optional().nullable(),
  metadata: z.record(z.any()).optional().nullable(),
});

function createEnquiryHandler(defaultType: "general" | "property" | "offplan" | "contact" | "sell" | "valuation") {
  return asyncHandler(async (req, res) => {
    const fullName = (req.body.fullName ?? req.body.name ?? "").trim();
    if (!fullName) throw AppError.badRequest("Full name is required");

    const enquiryType = req.body.enquiryType ?? defaultType;
    const dedupeHash = sha256(
      `${req.body.email.toLowerCase()}|${enquiryType}|${req.body.referenceText ?? ""}|${new Date().toISOString().slice(0, 13)}`
    );
    const duplicate = await prisma.enquiry.findFirst({ where: { dedupeHash } });
    if (duplicate) {
      return sendSuccess(res, { id: duplicate.id, duplicate: true }, 200, "We already received your enquiry.");
    }

    const created = await prisma.enquiry.create({
      data: {
        fullName,
        email: req.body.email.toLowerCase(),
        phone: req.body.phone,
        whatsapp: req.body.whatsapp ?? null,
        message: req.body.message ?? null,
        enquiryType,
        sourcePage: req.body.sourcePage ?? null,
        referenceText: req.body.referenceText ?? null,
        propertyId: req.body.propertyId ?? null,
        offPlanProjectId: req.body.offPlanProjectId ?? null,
        metadata: req.body.metadata ?? undefined,
        dedupeHash,
      },
    });

    if (env.ENQUIRY_NOTIFICATION_EMAIL) {
      void sendMail({
        to: env.ENQUIRY_NOTIFICATION_EMAIL,
        subject: `New ${enquiryType} enquiry from ${created.fullName}`,
        html: `<h3>New Website Enquiry</h3><p><b>Name:</b> ${created.fullName}</p><p><b>Email:</b> ${created.email}</p><p><b>Phone:</b> ${created.phone}</p><p><b>Reference:</b> ${created.referenceText ?? "-"}</p><p><b>Message:</b> ${created.message ?? "-"}</p>`,
      });
    }

    sendSuccess(res, { id: created.id }, 201, "Enquiry submitted successfully.");
  });
}

router.post("/enquiries", enquiryRateLimiter, validate({ body: enquiryBodySchema.extend({ enquiryType: z.enum(["property", "offplan", "contact", "valuation", "sell", "agent", "general", "golden_visa", "career"]).optional() }) }), createEnquiryHandler("general"));
router.post("/property-enquiries", enquiryRateLimiter, validate({ body: enquiryBodySchema }), createEnquiryHandler("property"));
router.post("/project-enquiries", enquiryRateLimiter, validate({ body: enquiryBodySchema }), createEnquiryHandler("offplan"));
router.post("/viewing-requests", enquiryRateLimiter, validate({ body: enquiryBodySchema }), createEnquiryHandler("property"));

export default router;
