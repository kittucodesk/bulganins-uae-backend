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
const listFeaturedProjectsHandler = asyncHandler(async (_req, res) => {
  const items = await prisma.offPlanProject.findMany({
    where: { isActive: true, isFeatured: true, deletedAt: null },
    take: 12,
    orderBy: [{ externalOrderBy: "asc" }, { createdAt: "desc" }],
    include: {
      developer: { select: { name: true, slug: true, logo: true } },
      area: { select: { name: true, slug: true, emirate: true } },
    },
  });
  sendSuccess(res, items.map(({ rawPayload: _r, lockedFields: _l, ...rest }) => rest));
});

const listProjectsHandler = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req, 12, 60);
  const search = String(req.query.q ?? req.query.search ?? "").trim();
  const developer = req.query.developer ? String(req.query.developer) : undefined;
  const community = req.query.community ?? req.query.district;
  const emirate = req.query.emirate ? String(req.query.emirate) : undefined;
  const handover = req.query.handover ? String(req.query.handover) : undefined;
  const status = req.query.status ? String(req.query.status) : undefined;
  const ownershipType = req.query.ownershipType ? String(req.query.ownershipType) : undefined;
  const unitType = req.query.unitType ?? req.query.type;
  const unitLayout = req.query.unitLayout ?? req.query.beds;
  const amenity = req.query.amenity ? String(req.query.amenity) : undefined;
  const finish = req.query.finish ? String(req.query.finish) : undefined;
  const isFeatured = req.query.isFeatured;
  const minPrice = req.query.minPrice ? Number(req.query.minPrice) : undefined;
  const maxPrice = req.query.maxPrice ? Number(req.query.maxPrice) : undefined;
  const minArea = req.query.minArea ? Number(req.query.minArea) : undefined;
  const maxArea = req.query.maxArea ? Number(req.query.maxArea) : undefined;
  const sort = String(req.query.sort ?? "featured");

  const where: any = { isActive: true, deletedAt: null };
  if (status && status !== "All" && status !== "all") where.projectStatus = status;
  if (ownershipType && ownershipType !== "All" && ownershipType !== "all") where.ownershipType = ownershipType;
  if (isFeatured === "true") where.isFeatured = true;
  if (developer && developer !== "All Developers" && developer !== "All") {
    where.developer = { slug: developer };
  }
  if (community && String(community) !== "All Communities" && String(community) !== "All") {
    const commStr = String(community);
    where.AND = [
      ...(where.AND ?? []),
      {
        OR: [
          { area: { slug: commStr } },
          { community: { contains: commStr.replace(/-/g, " ") } },
        ],
      },
    ];
  }
  if (emirate && emirate !== "All Emirates" && emirate !== "All") {
    where.emirate = emirate;
  }
  if (handover && handover !== "All Handovers" && handover !== "All") {
    where.handoverDate = { contains: handover };
  }
  if (minPrice !== undefined && Number.isFinite(minPrice)) {
    where.startingPrice = { ...(where.startingPrice ?? {}), gte: minPrice };
  }
  if (maxPrice !== undefined && Number.isFinite(maxPrice)) {
    where.startingPrice = { ...(where.startingPrice ?? {}), lte: maxPrice };
  }
  if (minArea !== undefined && Number.isFinite(minArea)) {
    where.areaFrom = { ...(where.areaFrom ?? {}), gte: minArea };
  }
  if (maxArea !== undefined && Number.isFinite(maxArea)) {
    where.areaTo = { ...(where.areaTo ?? {}), lte: maxArea };
  }

  // Safe MySQL JSON-array filtering for unitType, unitLayout, amenity, finish
  const jsonConditions: Array<{ column: string; pattern: string }> = [];
  if (unitType && String(unitType) !== "All" && String(unitType) !== "All Types") {
    jsonConditions.push({ column: "unitTypes", pattern: `%"${String(unitType).replace(/[%_\\]/g, "")}"%` });
  }
  if (unitLayout && String(unitLayout) !== "All" && String(unitLayout) !== "Any Bedrooms") {
    const rawLayout = String(unitLayout).trim();
    const normalizedLayout = /^\d+$/.test(rawLayout) ? `${rawLayout} BR` : rawLayout;
    jsonConditions.push({ column: "unitLayouts", pattern: `%${normalizedLayout.replace(/[%_\\]/g, "")}%` });
  }
  if (amenity && amenity !== "All") {
    jsonConditions.push({ column: "amenities", pattern: `%${amenity.replace(/[%_\\]/g, "")}%` });
  }
  if (finish && finish !== "All") {
    jsonConditions.push({ column: "finishes", pattern: `%${finish.replace(/[%_\\]/g, "")}%` });
  }

  if (jsonConditions.length > 0) {
    let matchedIds: number[] | null = null;
    for (const cond of jsonConditions) {
      let rows: { id: number }[] = [];
      if (cond.column === "unitTypes") {
        rows = await prisma.$queryRaw<{ id: number }[]>`SELECT id FROM off_plan_projects WHERE isActive = 1 AND deletedAt IS NULL AND CAST(unitTypes AS CHAR) LIKE ${cond.pattern}`;
      } else if (cond.column === "unitLayouts") {
        rows = await prisma.$queryRaw<{ id: number }[]>`SELECT id FROM off_plan_projects WHERE isActive = 1 AND deletedAt IS NULL AND CAST(unitLayouts AS CHAR) LIKE ${cond.pattern}`;
      } else if (cond.column === "amenities") {
        rows = await prisma.$queryRaw<{ id: number }[]>`SELECT id FROM off_plan_projects WHERE isActive = 1 AND deletedAt IS NULL AND CAST(amenities AS CHAR) LIKE ${cond.pattern}`;
      } else if (cond.column === "finishes") {
        rows = await prisma.$queryRaw<{ id: number }[]>`SELECT id FROM off_plan_projects WHERE isActive = 1 AND deletedAt IS NULL AND CAST(finishes AS CHAR) LIKE ${cond.pattern}`;
      }
      const set = new Set(rows.map((r) => r.id));
      matchedIds = matchedIds === null ? Array.from(set) : matchedIds.filter((id) => set.has(id));
    }
    where.id = { in: matchedIds && matchedIds.length > 0 ? matchedIds : [-1] };
  }
  if (search) {
    where.AND = [
      ...(where.AND ?? []),
      {
        OR: [
          { name: { contains: search } },
          { community: { contains: search } },
          { locationText: { contains: search } },
          { developer: { name: { contains: search } } },
        ],
      },
    ];
  }

  const orderBy: any =
    sort === "price_asc" || sort === "priceAsc"
        ? [{ projectStatus: "asc" }, { startingPrice: "asc" }]
        : sort === "price_desc" || sort === "priceDesc"
            ? [{ projectStatus: "asc" }, { startingPrice: "desc" }]
            : sort === "handover_asc" || sort === "handoverAsc"
                ? [{ projectStatus: "asc" }, { handoverDate: "asc" }]
                : sort === "name_asc" || sort === "nameAsc"
                    ? [{ projectStatus: "asc" }, { name: "asc" }]
                    : sort === "featured"
              ? [{ projectStatus: "asc" }, { isFeatured: "desc" }, { externalOrderBy: "asc" }, { createdAt: "desc" }]
  : [{ projectStatus: "asc" }, { createdAt: "desc" }, { id: "desc" }];

const [items, total] = await Promise.all([
  prisma.offPlanProject.findMany({
    where,
    skip,
    take: limit,
    orderBy,
    include: {
      developer: { select: { name: true, slug: true, logo: true } },
      area: { select: { name: true, slug: true, emirate: true } },
    },
  }),
  prisma.offPlanProject.count({ where }),
]);

sendPaginated(
  res,
  items.map(({ rawPayload: _r, lockedFields: _l, ...rest }) => rest),
  buildPaginationMeta(page, limit, total)
);
});

const getProjectBySlugHandler = asyncHandler(async (req, res) => {
  const item = await prisma.offPlanProject.findFirst({
    where: { slug: String(req.params.slug), isActive: true, deletedAt: null },
    include: {
      developer: {
        select: {
          id: true,
          name: true,
          slug: true,
          logo: true,
          tier: true,
          specialty: true,
          description: true,
          website: true,
          contactPhone: true,
          address: true,
          activeLaunches: true,
        },
      },
      area: {
        select: {
          id: true,
          name: true,
          slug: true,
          emirate: true,
          shortDesc: true,
          costLevel: true,
        },
      },
      units: true,
      media: { orderBy: { sortOrder: "asc" } },
    },
  });
  if (!item) throw AppError.notFound("Project not found");
  const { rawPayload: _r, lockedFields: _l, ...safe } = item;
  sendSuccess(res, safe);
});

router.get("/projects/featured", listFeaturedProjectsHandler);
router.get("/projects", listProjectsHandler);
router.get("/projects/:slug", getProjectBySlugHandler);

router.get("/offplan/projects/featured", listFeaturedProjectsHandler);
router.get("/offplan/projects", listProjectsHandler);
router.get("/offplan/projects/:slug", getProjectBySlugHandler);

// Off-Plan entity aliases & paginated directories
const listDevelopersHandler = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req, 24, 200);
  const search = String(req.query.q ?? req.query.search ?? "").trim();
  const sort = String(req.query.sort ?? "projectsDesc");

  const where: any = { isPublished: true, deletedAt: null };
  if (search) {
    where.OR = [{ name: { contains: search } }, { specialty: { contains: search } }, { address: { contains: search } }];
  }

  const orderBy: any =
    sort === "nameAsc"
      ? [{ name: "asc" }]
      : sort === "nameDesc"
        ? [{ name: "desc" }]
        : [{ activeLaunches: "desc" }, { sortOrder: "asc" }, { name: "asc" }];

  const [items, total] = await Promise.all([
    prisma.developer.findMany({
      where,
      skip,
      take: limit,
      orderBy,
      include: { _count: { select: { offPlanProjects: true, properties: true } } },
    }),
    prisma.developer.count({ where }),
  ]);

  sendPaginated(
    res,
    items.map(({ rawPayload: _r, lockedFields: _l, ...rest }) => rest),
    buildPaginationMeta(page, limit, total)
  );
});

const getDeveloperBySlugHandler = asyncHandler(async (req, res) => {
  const item = await prisma.developer.findFirst({
    where: { slug: String(req.params.slug), isPublished: true, deletedAt: null },
    include: {
      offPlanProjects: {
        where: { isActive: true, deletedAt: null },
        orderBy: [{ isFeatured: "desc" }, { createdAt: "desc" }],
        include: {
          developer: { select: { name: true, slug: true, logo: true } },
          area: { select: { name: true, slug: true, emirate: true } },
        },
      },
      properties: { where: { isActive: true, status: "active", deletedAt: null }, take: 20 },
    },
  });
  if (!item) throw AppError.notFound("Developer not found");
  const { rawPayload: _r, lockedFields: _l, ...safe } = item;
  sendSuccess(res, safe);
});

const listAreasHandler = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req, 24, 200);
  const search = String(req.query.q ?? req.query.search ?? "").trim();
  const emirate = req.query.emirate ? String(req.query.emirate) : undefined;

  const where: any = { status: "published", deletedAt: null };
  if (emirate && emirate !== "All" && emirate !== "All Emirates") {
    where.emirate = emirate;
  }
  if (search) {
    where.OR = [{ name: { contains: search } }, { emirate: { contains: search } }, { shortDesc: { contains: search } }];
  }

  const [items, total] = await Promise.all([
    prisma.area.findMany({
      where,
      skip,
      take: limit,
      orderBy: [{ offPlanProjects: { _count: "desc" } }, { properties: { _count: "desc" } }, { name: "asc" }],
      include: { _count: { select: { offPlanProjects: true, properties: true } } },
    }),
    prisma.area.count({ where }),
  ]);

  sendPaginated(res, items, buildPaginationMeta(page, limit, total));
});

const getAreaBySlugHandler = asyncHandler(async (req, res) => {
  const item = await prisma.area.findFirst({
    where: { slug: String(req.params.slug), status: "published", deletedAt: null },
    include: {
      offPlanProjects: {
        where: { isActive: true, deletedAt: null },
        take: 24,
        orderBy: [{ isFeatured: "desc" }, { createdAt: "desc" }],
        include: {
          developer: { select: { name: true, slug: true, logo: true } },
          area: { select: { name: true, slug: true, emirate: true } },
        },
      },
      properties: {
        where: { isActive: true, status: "active", deletedAt: null },
        take: 20,
      },
    },
  });
  if (!item) throw AppError.notFound("Area not found");
  sendSuccess(res, item);
});

router.get("/offplan/developers", listDevelopersHandler);
router.get("/offplan/developers/:slug", getDeveloperBySlugHandler);
router.get("/offplan/areas", listAreasHandler);
router.get("/offplan/areas/:slug", getAreaBySlugHandler);
router.get(
  "/offplan/map",
  asyncHandler(async (req, res) => {
    const emirate = req.query.emirate ? String(req.query.emirate) : undefined;
    const status = req.query.status ? String(req.query.status) : undefined;
    const limit = Math.min(300, Math.max(20, Number(req.query.limit ?? 150) || 150));

    const where: any = {
      isActive: true,
      deletedAt: null,
      latitude: { not: null },
      longitude: { not: null },
    };
    if (emirate && emirate !== "All" && emirate !== "All Emirates") {
      where.emirate = emirate;
    }
    if (status && status !== "All") {
      where.projectStatus = status;
    }

    const items = await prisma.offPlanProject.findMany({
      where,
      take: limit,
      orderBy: [{ projectStatus: "asc" }, { createdAt: "desc" }, { id: "desc" }],
      select: {
        id: true,
        slug: true,
        name: true,
        projectStatus: true,
        startingPrice: true,
        currency: true,
        handoverDate: true,
        emirate: true,
        community: true,
        locationText: true,
        latitude: true,
        longitude: true,
        coverImage: true,
        developer: { select: { name: true, slug: true } },
        area: { select: { name: true, slug: true } },
      },
    });

    sendSuccess(res, items);
  })
);
router.get(
  "/offplan/amenities",
  asyncHandler(async (_req, res) => {
    const items = await prisma.offPlanMaster.findMany({
      where: { type: "amenity", isActive: true },
      orderBy: { name: "asc" },
    });
    sendSuccess(res, items);
  })
);

// ─── DEVELOPERS ─────────────────────────────────────────
router.get("/developers", listDevelopersHandler);
router.get("/developers/:slug", getDeveloperBySlugHandler);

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

// ─── OFF-PLAN FILTERS & MASTERS (DB-backed) ──────────────
const MASTER_TYPE_ALIASES: Record<string, string> = {
  emirates: "emirate",
  emirate: "emirate",
  districts: "district",
  district: "district",
  amenities: "amenity",
  amenity: "amenity",
  finishes: "finish",
  finish: "finish",
  "unit-types": "unit_type",
  unit_types: "unit_type",
  unit_type: "unit_type",
  "unit-layouts": "unit_layout",
  unit_layouts: "unit_layout",
  unit_layout: "unit_layout",
  "unit-features": "unit_feature",
  unit_features: "unit_feature",
  unit_feature: "unit_feature",
  countries: "country",
  country: "country",
};

router.get(
  "/offplan/filters",
  asyncHandler(async (_req, res) => {
    const [developers, districts, masters, handoverRows] = await Promise.all([
      prisma.developer.findMany({
        where: { isPublished: true, deletedAt: null },
        select: { id: true, externalId: true, genieMapId: true, name: true, slug: true, logo: true, activeLaunches: true },
        orderBy: [{ activeLaunches: "desc" }, { name: "asc" }],
      }),
      prisma.area.findMany({
        where: { status: "published", deletedAt: null },
        select: { id: true, externalId: true, genieMapId: true, name: true, slug: true, emirate: true, costLevel: true },
        orderBy: { name: "asc" },
      }),
      prisma.offPlanMaster.findMany({
        where: { isActive: true },
        orderBy: [{ type: "asc" }, { name: "asc" }],
      }),
      prisma.offPlanProject.findMany({
        where: { isActive: true, deletedAt: null, handoverDate: { not: null } },
        select: { handoverDate: true },
        distinct: ["handoverDate"],
      }),
    ]);

    const handoverYears = Array.from(
      new Set(
        handoverRows
          .map((r) => r.handoverDate?.match(/\b(20\d{2})\b/)?.[1])
          .filter((y): y is string => Boolean(y))
      )
    ).sort();

    const grouped: Record<string, unknown[]> = {
      emirates: [],
      amenities: [],
      finishes: [],
      unitTypes: [],
      unitLayouts: [],
      unitFeatures: [],
      countries: [],
    };
    for (const m of masters) {
      if (m.type === "emirate") grouped.emirates.push(m);
      else if (m.type === "amenity") grouped.amenities.push(m);
      else if (m.type === "finish") grouped.finishes.push(m);
      else if (m.type === "unit_type") grouped.unitTypes.push(m);
      else if (m.type === "unit_layout") grouped.unitLayouts.push(m);
      else if (m.type === "unit_feature") grouped.unitFeatures.push(m);
      else if (m.type === "country") grouped.countries.push(m);
    }

    sendSuccess(res, { developers, districts, handoverYears, ...grouped });
  })
);

router.get(
  "/offplan/masters/:type",
  asyncHandler(async (req, res) => {
    const mappedType = MASTER_TYPE_ALIASES[String(req.params.type).toLowerCase()];
    if (!mappedType) throw AppError.badRequest(`Unsupported master type: ${req.params.type}`);

    const { page, limit, skip } = getPagination(req, 100, 500);
    const search = String(req.query.search ?? "").trim();
    const where: any = { type: mappedType, isActive: true };
    if (search) where.name = { contains: search };

    const [items, total] = await Promise.all([
      prisma.offPlanMaster.findMany({ where, skip, take: limit, orderBy: { name: "asc" } }),
      prisma.offPlanMaster.count({ where }),
    ]);
    sendPaginated(res, items, buildPaginationMeta(page, limit, total));
  })
);

router.get(
  "/offplan/masters/:type/:externalId",
  asyncHandler(async (req, res) => {
    const mappedType = MASTER_TYPE_ALIASES[String(req.params.type).toLowerCase()];
    if (!mappedType) throw AppError.badRequest(`Unsupported master type: ${req.params.type}`);
    const idParam = String(req.params.externalId);
    const numericId = Number(idParam);

    const item = await prisma.offPlanMaster.findFirst({
      where: {
        type: mappedType,
        OR: [
          { externalId: idParam },
          ...(Number.isInteger(numericId) ? [{ genieMapId: numericId }] : []),
        ],
      },
    });
    if (!item) throw AppError.notFound("Master record not found");
    sendSuccess(res, item);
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
