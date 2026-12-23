import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../config/prisma";
import { asyncHandler } from "../../middleware/asyncHandler";
import { requirePermission } from "../../middleware/auth";
import { validate } from "../../middleware/validate";
import { logActivity } from "../../utils/audit";
import { buildPaginationMeta, getPagination } from "../../utils/pagination";
import { sendPaginated, sendSuccess } from "../../utils/response";
import { toSlug } from "../../utils/slug";

// ─── BLOGS ──────────────────────────────────────────────
export const blogsRouter = Router();

const blogSchema = z.object({
  title: z.string().min(2).max(255),
  slug: z.string().max(260).optional(),
  excerpt: z.string().optional().nullable(),
  content: z.string().min(1),
  featuredImage: z.string().max(500).optional().nullable(),
  gallery: z.array(z.string()).optional().nullable(),
  categoryId: z.number().int().positive().optional().nullable(),
  authorName: z.string().max(150).optional().nullable(),
  authorRole: z.string().max(150).optional().nullable(),
  authorImage: z.string().max(500).optional().nullable(),
  readTime: z.string().max(40).optional().nullable(),
  status: z.enum(["draft", "published", "scheduled", "archived"]).default("draft"),
  isFeatured: z.boolean().optional(),
  publishedAt: z.string().datetime().optional().nullable(),
  scheduledAt: z.string().datetime().optional().nullable(),
  relatedBlogIds: z.array(z.number().int()).optional().nullable(),
  tagNames: z.array(z.string()).optional(),
  seoTitle: z.string().max(255).optional().nullable(),
  seoDescription: z.string().max(500).optional().nullable(),
  canonicalUrl: z.string().max(500).optional().nullable(),
  ogImage: z.string().max(500).optional().nullable(),
});

blogsRouter.get("/", requirePermission("blogs.view"), asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req);
  const search = String(req.query.search ?? "").trim();
  const status = req.query.status ? String(req.query.status) : undefined;
  const where: any = { deletedAt: null };
  if (status) where.status = status;
  if (search) where.title = { contains: search };

  const [items, total] = await Promise.all([
    prisma.blog.findMany({
      where,
      skip,
      take: limit,
      orderBy: [{ createdAt: "desc" }],
      include: {
        category: true,
        tags: { include: { tag: true } },
        author: { select: { id: true, name: true, email: true } },
      },
    }),
    prisma.blog.count({ where }),
  ]);
  sendPaginated(res, items, buildPaginationMeta(page, limit, total));
}));

blogsRouter.post("/", requirePermission("blogs.create"), validate({ body: blogSchema }), asyncHandler(async (req, res) => {
  const { tagNames, ...data } = req.body;
  const slug = data.slug ? toSlug(data.slug) : `${toSlug(data.title)}-${Date.now()}`;
  const created = await prisma.blog.create({
    data: {
      ...data,
      slug,
      authorId: req.user?.id,
      publishedAt: data.status === "published" ? (data.publishedAt ? new Date(data.publishedAt) : new Date()) : null,
      scheduledAt: data.scheduledAt ? new Date(data.scheduledAt) : null,
    } as any,
  });

  if (tagNames && tagNames.length > 0) {
    for (const rawName of tagNames) {
      const tSlug = toSlug(rawName);
      const tag = await prisma.tag.upsert({ where: { slug: tSlug }, update: {}, create: { name: rawName, slug: tSlug } });
      await prisma.blogTag.create({ data: { blogId: created.id, tagId: tag.id } }).catch(() => {});
    }
  }

  await logActivity({ userId: req.user?.id, action: "create", module: "blogs", entityId: created.id, summary: `Created blog "${created.title}"` });
  sendSuccess(res, created, 201);
}));

blogsRouter.put("/:id", requirePermission("blogs.edit"), validate({ body: blogSchema.partial() }), asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const { tagNames, ...data } = req.body;
  const updated = await prisma.blog.update({
    where: { id },
    data: {
      ...data,
      ...(data.slug ? { slug: toSlug(data.slug) } : {}),
      ...(data.publishedAt ? { publishedAt: new Date(data.publishedAt) } : {}),
      ...(data.scheduledAt ? { scheduledAt: new Date(data.scheduledAt) } : {}),
    } as any,
  });

  if (Array.isArray(tagNames)) {
    await prisma.blogTag.deleteMany({ where: { blogId: id } });
    for (const rawName of tagNames) {
      const tSlug = toSlug(rawName);
      const tag = await prisma.tag.upsert({ where: { slug: tSlug }, update: {}, create: { name: rawName, slug: tSlug } });
      await prisma.blogTag.create({ data: { blogId: id, tagId: tag.id } }).catch(() => {});
    }
  }

  sendSuccess(res, updated);
}));

blogsRouter.delete("/:id", requirePermission("blogs.delete"), asyncHandler(async (req, res) => {
  await prisma.blog.update({ where: { id: Number(req.params.id) }, data: { deletedAt: new Date() } });
  sendSuccess(res, { deleted: true });
}));

blogsRouter.get("/categories/all", requirePermission("blogs.view"), asyncHandler(async (_req, res) => {
  const items = await prisma.blogCategory.findMany({ orderBy: { name: "asc" } });
  sendSuccess(res, items);
}));

// ─── PAGES ──────────────────────────────────────────────
export const pagesRouter = Router();

const pageSchema = z.object({
  title: z.string().min(2).max(200),
  slug: z.string().min(1).max(200),
  content: z.string().optional().nullable(),
  sections: z.any().optional().nullable(),
  heroImage: z.string().max(500).optional().nullable(),
  status: z.enum(["draft", "published", "scheduled", "archived"]).default("published"),
  seoTitle: z.string().max(255).optional().nullable(),
  seoDescription: z.string().max(500).optional().nullable(),
  canonicalUrl: z.string().max(500).optional().nullable(),
  ogImage: z.string().max(500).optional().nullable(),
});

pagesRouter.get("/", requirePermission("pages.view"), asyncHandler(async (_req, res) => {
  const items = await prisma.page.findMany({ where: { deletedAt: null }, orderBy: { title: "asc" } });
  sendSuccess(res, items);
}));

pagesRouter.post("/", requirePermission("pages.create"), validate({ body: pageSchema }), asyncHandler(async (req, res) => {
  const created = await prisma.page.create({ data: { ...req.body, slug: toSlug(req.body.slug) } as any });
  sendSuccess(res, created, 201);
}));

pagesRouter.put("/:id", requirePermission("pages.edit"), validate({ body: pageSchema.partial() }), asyncHandler(async (req, res) => {
  const updated = await prisma.page.update({
    where: { id: Number(req.params.id) },
    data: { ...req.body, ...(req.body.slug ? { slug: toSlug(req.body.slug) } : {}) } as any,
  });
  sendSuccess(res, updated);
}));

pagesRouter.delete("/:id", requirePermission("pages.delete"), asyncHandler(async (req, res) => {
  await prisma.page.update({ where: { id: Number(req.params.id) }, data: { deletedAt: new Date() } });
  sendSuccess(res, { deleted: true });
}));

// ─── HOMEPAGE SECTIONS ──────────────────────────────────
export const homepageRouter = Router();

homepageRouter.get("/", requirePermission("pages.view"), asyncHandler(async (_req, res) => {
  const sections = await prisma.homepageSection.findMany({ orderBy: { sortOrder: "asc" } });
  sendSuccess(res, sections);
}));

homepageRouter.put("/:key", requirePermission("pages.edit"), asyncHandler(async (req, res) => {
  const key = String(req.params.key);
  const { title, content, isActive, sortOrder } = req.body ?? {};
  const section = await prisma.homepageSection.upsert({
    where: { key },
    update: {
      ...(title !== undefined ? { title } : {}),
      ...(content !== undefined ? { content } : {}),
      ...(isActive !== undefined ? { isActive } : {}),
      ...(sortOrder !== undefined ? { sortOrder } : {}),
    },
    create: {
      key,
      title: title ?? key,
      content: content ?? {},
      isActive: isActive ?? true,
      sortOrder: sortOrder ?? 0,
    },
  });
  sendSuccess(res, section);
}));

// ─── NAVIGATION & FOOTER ────────────────────────────────
export const navigationRouter = Router();

navigationRouter.get("/", requirePermission("settings.view"), asyncHandler(async (req, res) => {
  const location = req.query.location ? String(req.query.location) : undefined;
  const items = await prisma.navigationItem.findMany({
    where: location ? { location } : undefined,
    orderBy: [{ location: "asc" }, { sortOrder: "asc" }],
  });
  sendSuccess(res, items);
}));

navigationRouter.post("/", requirePermission("settings.edit"), asyncHandler(async (req, res) => {
  const created = await prisma.navigationItem.create({ data: req.body });
  sendSuccess(res, created, 201);
}));

navigationRouter.put("/:id", requirePermission("settings.edit"), asyncHandler(async (req, res) => {
  const updated = await prisma.navigationItem.update({ where: { id: Number(req.params.id) }, data: req.body });
  sendSuccess(res, updated);
}));

navigationRouter.delete("/:id", requirePermission("settings.edit"), asyncHandler(async (req, res) => {
  await prisma.navigationItem.delete({ where: { id: Number(req.params.id) } });
  sendSuccess(res, { deleted: true });
}));

// ─── SERVICES, CAREERS, TESTIMONIALS, FAQS, SETTINGS ────
export const miscCmsRouter = Router();

miscCmsRouter.get("/services", requirePermission("pages.view"), asyncHandler(async (_req, res) => {
  sendSuccess(res, await prisma.service.findMany({ orderBy: { sortOrder: "asc" } }));
}));
miscCmsRouter.post("/services", requirePermission("pages.edit"), asyncHandler(async (req, res) => {
  sendSuccess(res, await prisma.service.create({ data: { ...req.body, slug: toSlug(req.body.slug ?? req.body.title) } }), 201);
}));
miscCmsRouter.put("/services/:id", requirePermission("pages.edit"), asyncHandler(async (req, res) => {
  sendSuccess(res, await prisma.service.update({ where: { id: Number(req.params.id) }, data: req.body }));
}));

miscCmsRouter.get("/careers", requirePermission("pages.view"), asyncHandler(async (_req, res) => {
  sendSuccess(res, await prisma.careerRole.findMany({ orderBy: { sortOrder: "asc" } }));
}));
miscCmsRouter.post("/careers", requirePermission("pages.edit"), asyncHandler(async (req, res) => {
  sendSuccess(res, await prisma.careerRole.create({ data: { ...req.body, slug: toSlug(req.body.slug ?? req.body.title) } }), 201);
}));
miscCmsRouter.put("/careers/:id", requirePermission("pages.edit"), asyncHandler(async (req, res) => {
  sendSuccess(res, await prisma.careerRole.update({ where: { id: Number(req.params.id) }, data: req.body }));
}));
miscCmsRouter.delete("/careers/:id", requirePermission("pages.edit"), asyncHandler(async (req, res) => {
  await prisma.careerRole.delete({ where: { id: Number(req.params.id) } });
  sendSuccess(res, { deleted: true });
}));

miscCmsRouter.get("/testimonials", requirePermission("pages.view"), asyncHandler(async (_req, res) => {
  sendSuccess(res, await prisma.testimonial.findMany({ orderBy: { sortOrder: "asc" } }));
}));
miscCmsRouter.post("/testimonials", requirePermission("pages.edit"), asyncHandler(async (req, res) => {
  sendSuccess(res, await prisma.testimonial.create({ data: req.body }), 201);
}));
miscCmsRouter.put("/testimonials/:id", requirePermission("pages.edit"), asyncHandler(async (req, res) => {
  sendSuccess(res, await prisma.testimonial.update({ where: { id: Number(req.params.id) }, data: req.body }));
}));

miscCmsRouter.get("/faqs", requirePermission("pages.view"), asyncHandler(async (_req, res) => {
  sendSuccess(res, await prisma.faq.findMany({ orderBy: { sortOrder: "asc" } }));
}));
miscCmsRouter.post("/faqs", requirePermission("pages.edit"), asyncHandler(async (req, res) => {
  sendSuccess(res, await prisma.faq.create({ data: req.body }), 201);
}));
miscCmsRouter.put("/faqs/:id", requirePermission("pages.edit"), asyncHandler(async (req, res) => {
  sendSuccess(res, await prisma.faq.update({ where: { id: Number(req.params.id) }, data: req.body }));
}));

miscCmsRouter.get("/settings", requirePermission("settings.view"), asyncHandler(async (req, res) => {
  const group = req.query.group ? String(req.query.group) : undefined;
  const items = await prisma.siteSetting.findMany({ where: group ? { group } : undefined });
  sendSuccess(res, items);
}));
miscCmsRouter.put("/settings/:key", requirePermission("settings.edit"), asyncHandler(async (req, res) => {
  const key = String(req.params.key);
  const setting = await prisma.siteSetting.upsert({
    where: { key },
    update: { value: req.body.value, ...(req.body.group ? { group: req.body.group } : {}) },
    create: { key, group: req.body.group ?? "general", value: req.body.value },
  });
  sendSuccess(res, setting);
}));
