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

// ─── SECONDARY PROPERTIES (Sale & Rent) ─────────────────
router.get(
  "/properties",
  asyncHandler(async (req, res) => {
    const { page, limit, skip } = getPagination(req, 12, 60);
    const purpose = req.query.purpose ? String(req.query.purpose) : undefined;
    const type = req.query.type ? String(req.query.type) : undefined;
    const areaSlug = req.query.area ? String(req.query.area) : undefined;
    const developerSlug = req.query.developer ? String(req.query.developer) : undefined;
    const search = String(req.query.search ?? "").trim();
    const minBeds = req.query.minBeds ? Number(req.query.minBeds) : undefined;
    const minPrice = req.query.minPrice ? Number(req.query.minPrice) : undefined;
    const maxPrice = req.query.maxPrice ? Number(req.query.maxPrice) : undefined;
    const featured = req.query.featured === "true";
    const sort = String(req.query.sort ?? "featured");

    const where: any = { isActive: true, status: "active", deletedAt: null };
    if (purpose === "sale" || purpose === "rent") where.purpose = purpose;
    if (type && type !== "All") where.typeLabel = type;
    if (featured) where.isFeatured = true;
    if (minBeds && Number.isFinite(minBeds)) where.bedrooms = { gte: minBeds };
    if (minPrice || maxPrice) {
      where.price = {};
      if (minPrice) where.price.gte = minPrice;
      if (maxPrice) where.price.lte = maxPrice;
    }
    if (areaSlug) where.area = { slug: areaSlug };
    if (developerSlug) where.developer = { slug: developerSlug };
    if (search) {
      where.OR = [
        { title: { contains: search } },
        { community: { contains: search } },
        { locationText: { contains: search } },
        { buildingName: { contains: search } },
      ];
    }

    const orderBy: any =
      sort === "price-asc"
        ? [{ price: "asc" }]
        : sort === "price-desc"
          ? [{ price: "desc" }]
          : sort === "newest"
            ? [{ createdAt: "desc" }]
            : [{ isFeatured: "desc" }, { createdAt: "desc" }];

    const [items, total] = await Promise.all([
      prisma.property.findMany({
        where,
        skip,
        take: limit,
        orderBy,
        select: {
          id: true,
          slug: true,
          referenceNo: true,
          title: true,
          purpose: true,
          status: true,
          statusLabel: true,
          statusBadge: true,
          category: true,
          typeLabel: true,
          price: true,
          currency: true,
          pricePeriod: true,
          bedrooms: true,
          bathrooms: true,
          areaSqft: true,
          furnishing: true,
          completionStatus: true,
          expectedYield: true,
          community: true,
          locationText: true,
          coverImage: true,
          gallery: true,
          isWaterfront: true,
          isBranded: true,
          hasPrivatePool: true,
          isFeatured: true,
          developer: { select: { name: true, slug: true } },
          area: { select: { name: true, slug: true } },
          agent: { select: { name: true, slug: true, phone: true, whatsapp: true, profileImage: true } },
        },
      }),
      prisma.property.count({ where }),
    ]);

    sendPaginated(res, items, buildPaginationMeta(page, limit, total));
  })
);

router.get(
  "/properties/:slug",
  asyncHandler(async (req, res) => {
    const item = await prisma.property.findFirst({
      where: { slug: String(req.params.slug), isActive: true, deletedAt: null },
      include: {
        developer: { select: { id: true, name: true, slug: true, logo: true, tier: true } },
        area: { select: { id: true, name: true, slug: true, emirate: true, avgYield: true } },
        agent: {
          select: {
            id: true,
            name: true,
            slug: true,
            designation: true,
            phone: true,
            whatsapp: true,
            email: true,
            profileImage: true,
            reraNumber: true,
          },
        },
        media: { orderBy: { sortOrder: "asc" } },
        amenities: { include: { amenity: true } },
      },
    });
    if (!item) throw AppError.notFound("Property not found");
    const { rawPayload: _omit, lockedFields: _omitLocked, ...safe } = item;
    sendSuccess(res, safe);
  })
);

// ─── OFF-PLAN PROJECTS (Strictly separate endpoint) ─────
router.get(
  "/off-plan",
  asyncHandler(async (req, res) => {
    const { page, limit, skip } = getPagination(req, 12, 60);
    const developerSlug = req.query.developer ? String(req.query.developer) : undefined;
    const areaSlug = req.query.area ? String(req.query.area) : undefined;
    const status = req.query.status ? String(req.query.status) : undefined;
    const search = String(req.query.search ?? "").trim();

    const where: any = { isActive: true, deletedAt: null };
    if (status) where.projectStatus = status;
    if (developerSlug) where.developer = { slug: developerSlug };
    if (areaSlug) where.area = { slug: areaSlug };
    if (search) {
      where.OR = [
        { name: { contains: search } },
        { community: { contains: search } },
      ];
    }

    const [items, total] = await Promise.all([
      prisma.offPlanProject.findMany({
        where,
        skip,
        take: limit,
        orderBy: [{ isFeatured: "desc" }, { createdAt: "desc" }],
        select: {
          id: true,
          slug: true,
          name: true,
          projectStatus: true,
          constructionStatus: true,
          handoverDate: true,
          startingPrice: true,
          currency: true,
          paymentPlanSummary: true,
          downPayment: true,
          expectedYield: true,
          community: true,
          locationText: true,
          coverImage: true,
          gallery: true,
          unitTypes: true,
          isFeatured: true,
          developer: { select: { name: true, slug: true } },
          area: { select: { name: true, slug: true } },
        },
      }),
      prisma.offPlanProject.count({ where }),
    ]);

    sendPaginated(res, items, buildPaginationMeta(page, limit, total));
  })
);

router.get(
  "/off-plan/:slug",
  asyncHandler(async (req, res) => {
    const item = await prisma.offPlanProject.findFirst({
      where: { slug: String(req.params.slug), isActive: true, deletedAt: null },
      include: {
        developer: { select: { id: true, name: true, slug: true, logo: true, tier: true } },
        area: { select: { id: true, name: true, slug: true, emirate: true } },
        units: true,
        media: { orderBy: { sortOrder: "asc" } },
      },
    });
    if (!item) throw AppError.notFound("Off-plan project not found");
    const { rawPayload: _omit, lockedFields: _omitLocked, ...safe } = item;
    sendSuccess(res, safe);
  })
);

// ─── DEVELOPERS, AREAS, AGENTS, TEAM ────────────────────
router.get("/developers", asyncHandler(async (_req, res) => {
  const items = await prisma.developer.findMany({
    where: { isPublished: true, deletedAt: null },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    include: { _count: { select: { offPlanProjects: true, properties: true } } },
  });
  sendSuccess(res, items.map(({ rawPayload: _r, lockedFields: _l, ...rest }) => rest));
}));

router.get("/developers/:slug", asyncHandler(async (req, res) => {
  const item = await prisma.developer.findFirst({
    where: { slug: String(req.params.slug), isPublished: true, deletedAt: null },
    include: {
      offPlanProjects: { where: { isActive: true, deletedAt: null }, take: 20 },
      properties: { where: { isActive: true, status: "active", deletedAt: null }, take: 20 },
    },
  });
  if (!item) throw AppError.notFound("Developer not found");
  const { rawPayload: _r, lockedFields: _l, ...rest } = item;
  sendSuccess(res, rest);
}));

router.get("/areas", asyncHandler(async (_req, res) => {
  const items = await prisma.area.findMany({
    where: { status: "published", deletedAt: null },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    include: { _count: { select: { properties: true, offPlanProjects: true } } },
  });
  sendSuccess(res, items);
}));

router.get("/areas/:slug", asyncHandler(async (req, res) => {
  const item = await prisma.area.findFirst({
    where: { slug: String(req.params.slug), status: "published", deletedAt: null },
    include: {
      properties: { where: { isActive: true, status: "active", deletedAt: null }, take: 20 },
      offPlanProjects: { where: { isActive: true, deletedAt: null }, take: 20 },
    },
  });
  if (!item) throw AppError.notFound("Area not found");
  sendSuccess(res, item);
}));

router.get("/agents", asyncHandler(async (_req, res) => {
  const items = await prisma.agent.findMany({
    where: { isPublished: true, deletedAt: null },
    orderBy: [{ displayOrder: "asc" }, { name: "asc" }],
  });
  sendSuccess(res, items.map(({ rawPayload: _r, lockedFields: _l, ...rest }) => rest));
}));

router.get("/team", asyncHandler(async (_req, res) => {
  const items = await prisma.teamMember.findMany({
    where: { isActive: true, deletedAt: null },
    orderBy: [{ displayOrder: "asc" }, { name: "asc" }],
  });
  sendSuccess(res, items);
}));

// ─── BLOGS ──────────────────────────────────────────────
router.get("/blogs", asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req, 12, 50);
  const categorySlug = req.query.category ? String(req.query.category) : undefined;
  const where: any = { status: "published", deletedAt: null };
  if (categorySlug && categorySlug !== "All") where.category = { slug: categorySlug };
  const [items, total] = await Promise.all([
    prisma.blog.findMany({
      where,
      skip,
      take: limit,
      orderBy: [{ isFeatured: "desc" }, { publishedAt: "desc" }],
      include: { category: true, tags: { include: { tag: true } } },
    }),
    prisma.blog.count({ where }),
  ]);
  sendPaginated(res, items, buildPaginationMeta(page, limit, total));
}));

router.get("/blogs/:slug", asyncHandler(async (req, res) => {
  const item = await prisma.blog.findFirst({
    where: { slug: String(req.params.slug), status: "published", deletedAt: null },
    include: { category: true, tags: { include: { tag: true } } },
  });
  if (!item) throw AppError.notFound("Article not found");
  sendSuccess(res, item);
}));

// ─── PAGES, HOMEPAGE, NAV, SETTINGS, SERVICES, CAREERS ──
router.get("/pages/:slug", asyncHandler(async (req, res) => {
  const page = await prisma.page.findFirst({
    where: { slug: String(req.params.slug), status: "published", deletedAt: null },
  });
  if (!page) throw AppError.notFound("Page not found");
  sendSuccess(res, page);
}));

router.get("/homepage", asyncHandler(async (_req, res) => {
  const [sections, featuredProperties, featuredProjects, featuredAreas, featuredDevelopers, latestBlogs] =
    await Promise.all([
      prisma.homepageSection.findMany({ where: { isActive: true }, orderBy: { sortOrder: "asc" } }),
      prisma.property.findMany({ where: { isActive: true, showOnHomepage: true, deletedAt: null }, take: 6 }),
      prisma.offPlanProject.findMany({ where: { isActive: true, showOnHomepage: true, deletedAt: null }, take: 6 }),
      prisma.area.findMany({ where: { status: "published", isFeatured: true, deletedAt: null }, take: 6 }),
      prisma.developer.findMany({ where: { isPublished: true, isFeatured: true, deletedAt: null }, take: 6 }),
      prisma.blog.findMany({ where: { status: "published", deletedAt: null }, orderBy: { publishedAt: "desc" }, take: 3 }),
    ]);
  sendSuccess(res, { sections, featuredProperties, featuredProjects, featuredAreas, featuredDevelopers, latestBlogs });
}));

router.get("/navigation", asyncHandler(async (_req, res) => {
  const items = await prisma.navigationItem.findMany({ where: { isActive: true }, orderBy: { sortOrder: "asc" } });
  sendSuccess(res, items);
}));

router.get("/settings", asyncHandler(async (_req, res) => {
  const items = await prisma.siteSetting.findMany();
  const map: Record<string, unknown> = {};
  for (const s of items) map[s.key] = s.value;
  sendSuccess(res, map);
}));

router.get("/services", asyncHandler(async (_req, res) => {
  sendSuccess(res, await prisma.service.findMany({ where: { isActive: true }, orderBy: { sortOrder: "asc" } }));
}));

router.get("/careers", asyncHandler(async (_req, res) => {
  sendSuccess(res, await prisma.careerRole.findMany({ where: { isActive: true }, orderBy: { sortOrder: "asc" } }));
}));

router.get("/testimonials", asyncHandler(async (_req, res) => {
  sendSuccess(res, await prisma.testimonial.findMany({ where: { isActive: true }, orderBy: { sortOrder: "asc" } }));
}));

router.get("/faqs", asyncHandler(async (_req, res) => {
  sendSuccess(res, await prisma.faq.findMany({ where: { isActive: true }, orderBy: { sortOrder: "asc" } }));
}));

// ─── PUBLIC ENQUIRY & NEWSLETTER SUBMISSIONS ────────────
router.post(
  "/enquiries",
  enquiryRateLimiter,
  validate({
    body: z.object({
      fullName: z.string().min(2).max(160),
      email: z.string().email(),
      phone: z.string().min(6).max(60),
      whatsapp: z.string().max(60).optional().nullable(),
      message: z.string().max(3000).optional().nullable(),
      enquiryType: z
        .enum(["property", "offplan", "contact", "valuation", "sell", "agent", "general", "golden_visa", "career"])
        .default("general"),
      sourcePage: z.string().max(255).optional().nullable(),
      referenceText: z.string().max(255).optional().nullable(),
      propertyId: z.number().int().positive().optional().nullable(),
      offPlanProjectId: z.number().int().positive().optional().nullable(),
      agentId: z.number().int().positive().optional().nullable(),
      metadata: z.record(z.any()).optional().nullable(),
    }),
  }),
  asyncHandler(async (req, res) => {
    const dedupeHash = sha256(
      `${req.body.email.toLowerCase()}|${req.body.enquiryType}|${req.body.referenceText ?? ""}|${new Date().toISOString().slice(0, 13)}`
    );
    const duplicate = await prisma.enquiry.findFirst({ where: { dedupeHash } });
    if (duplicate) {
      return sendSuccess(res, { id: duplicate.id, duplicate: true }, 200, "We already received your enquiry.");
    }

    const created = await prisma.enquiry.create({
      data: { ...req.body, dedupeHash } as any,
    });

    if (env.ENQUIRY_NOTIFICATION_EMAIL) {
      void sendMail({
        to: env.ENQUIRY_NOTIFICATION_EMAIL,
        subject: `New ${created.enquiryType} enquiry from ${created.fullName}`,
        html: `<h3>New Website Enquiry</h3><p><b>Name:</b> ${created.fullName}</p><p><b>Email:</b> ${created.email}</p><p><b>Phone:</b> ${created.phone}</p><p><b>Type:</b> ${created.enquiryType}</p><p><b>Reference:</b> ${created.referenceText ?? "-"}</p><p><b>Message:</b> ${created.message ?? "-"}</p>`,
      });
    }

    sendSuccess(res, { id: created.id }, 201, "Enquiry submitted successfully.");
  })
);

router.post(
  "/newsletter",
  enquiryRateLimiter,
  validate({
    body: z.object({
      email: z.string().email(),
      sourcePage: z.string().max(255).optional(),
    }),
  }),
  asyncHandler(async (req, res) => {
    const subscriber = await prisma.newsletterSubscriber.upsert({
      where: { email: req.body.email.toLowerCase() },
      update: { isActive: true },
      create: { email: req.body.email.toLowerCase(), sourcePage: req.body.sourcePage ?? "/" },
    });
    sendSuccess(res, { id: subscriber.id }, 201, "Subscribed to Bulganins Market Intelligence.");
  })
);

// ─── SEO SITEMAP DATA & XML ─────────────────────────────
export async function renderSitemapXml(baseUrl: string): Promise<string> {
  const [properties, projects, areas, developers, blogs] = await Promise.all([
    prisma.property.findMany({ where: { isActive: true, deletedAt: null }, select: { slug: true, updatedAt: true }, take: 2000 }),
    prisma.offPlanProject.findMany({ where: { isActive: true, deletedAt: null }, select: { slug: true, updatedAt: true }, take: 5000 }),
    prisma.area.findMany({ where: { status: "published", deletedAt: null }, select: { slug: true, updatedAt: true }, take: 1000 }),
    prisma.developer.findMany({ where: { isPublished: true, deletedAt: null }, select: { slug: true, updatedAt: true }, take: 1500 }),
    prisma.blog.findMany({ where: { status: "published", deletedAt: null }, select: { slug: true, updatedAt: true }, take: 500 }),
  ]);

  const staticPaths = [
    "",
    "/buy",
    "/rent",
    "/off-plan",
    "/areas",
    "/developers",
    "/services",
    "/about-us",
    "/our-team",
    "/careers",
    "/blog",
    "/contact",
    "/sell-property",
  ];

  const escapeXml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const entries: string[] = [];

  for (const p of staticPaths) {
    entries.push(`<url><loc>${escapeXml(`${baseUrl}${p}`)}</loc><changefreq>weekly</changefreq><priority>${p === "" ? "1.0" : "0.8"}</priority></url>`);
  }
  for (const item of projects) {
    entries.push(`<url><loc>${escapeXml(`${baseUrl}/off-plan/${item.slug}`)}</loc><lastmod>${item.updatedAt.toISOString()}</lastmod><changefreq>weekly</changefreq><priority>0.8</priority></url>`);
  }
  for (const item of properties) {
    entries.push(`<url><loc>${escapeXml(`${baseUrl}/properties/${item.slug}`)}</loc><lastmod>${item.updatedAt.toISOString()}</lastmod><changefreq>daily</changefreq><priority>0.8</priority></url>`);
  }
  for (const item of areas) {
    entries.push(`<url><loc>${escapeXml(`${baseUrl}/areas/${item.slug}`)}</loc><lastmod>${item.updatedAt.toISOString()}</lastmod><changefreq>weekly</changefreq><priority>0.7</priority></url>`);
  }
  for (const item of developers) {
    entries.push(`<url><loc>${escapeXml(`${baseUrl}/developers/${item.slug}`)}</loc><lastmod>${item.updatedAt.toISOString()}</lastmod><changefreq>weekly</changefreq><priority>0.7</priority></url>`);
  }
  for (const item of blogs) {
    entries.push(`<url><loc>${escapeXml(`${baseUrl}/blog/${item.slug}`)}</loc><lastmod>${item.updatedAt.toISOString()}</lastmod><changefreq>monthly</changefreq><priority>0.6</priority></url>`);
  }

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries.join("\n")}\n</urlset>`;
}

router.get(
  "/seo/sitemap",
  asyncHandler(async (_req, res) => {
    const [properties, projects, areas, developers, blogs, pages] = await Promise.all([
      prisma.property.findMany({ where: { isActive: true, deletedAt: null }, select: { slug: true, updatedAt: true } }),
      prisma.offPlanProject.findMany({ where: { isActive: true, deletedAt: null }, select: { slug: true, updatedAt: true } }),
      prisma.area.findMany({ where: { status: "published", deletedAt: null }, select: { slug: true, updatedAt: true } }),
      prisma.developer.findMany({ where: { isPublished: true, deletedAt: null }, select: { slug: true, updatedAt: true } }),
      prisma.blog.findMany({ where: { status: "published", deletedAt: null }, select: { slug: true, updatedAt: true } }),
      prisma.page.findMany({ where: { status: "published", deletedAt: null }, select: { slug: true, updatedAt: true } }),
    ]);
    sendSuccess(res, { properties, projects, areas, developers, blogs, pages });
  })
);

export default router;
