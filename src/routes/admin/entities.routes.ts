import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../config/prisma";
import { asyncHandler } from "../../middleware/asyncHandler";
import { requirePermission } from "../../middleware/auth";
import { validate } from "../../middleware/validate";
import { logActivity } from "../../utils/audit";
import { AppError } from "../../utils/errors";
import { buildPaginationMeta, getPagination } from "../../utils/pagination";
import { sendPaginated, sendSuccess } from "../../utils/response";
import { toSlug } from "../../utils/slug";

// ─── DEVELOPERS ─────────────────────────────────────────
export const developersRouter = Router();

const developerSchema = z.object({
  name: z.string().min(2).max(180),
  slug: z.string().max(190).optional(),
  tier: z.string().max(100).optional().nullable(),
  logo: z.string().max(500).optional().nullable(),
  logoText: z.string().max(10).optional().nullable(),
  description: z.string().optional().nullable(),
  specialty: z.string().optional().nullable(),
  images: z.array(z.string()).optional().nullable(),
  website: z.string().max(500).optional().nullable(),
  contactEmail: z.string().max(190).optional().nullable(),
  contactPhone: z.string().max(60).optional().nullable(),
  startingPrice: z.string().max(80).optional().nullable(),
  activeLaunches: z.coerce.number().int().nonnegative().optional(),
  isFeatured: z.boolean().optional(),
  isPublished: z.boolean().optional(),
  sortOrder: z.coerce.number().int().optional(),
  seoTitle: z.string().max(255).optional().nullable(),
  seoDescription: z.string().max(500).optional().nullable(),
});

developersRouter.get("/", requirePermission("developers.view"), asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req);
  const search = String(req.query.search ?? "").trim();
  const where: any = { deletedAt: null };
  if (search) where.name = { contains: search };
  const [items, total] = await Promise.all([
    prisma.developer.findMany({
      where,
      skip,
      take: limit,
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      include: { _count: { select: { properties: true, offPlanProjects: true } } },
    }),
    prisma.developer.count({ where }),
  ]);
  sendPaginated(res, items, buildPaginationMeta(page, limit, total));
}));

developersRouter.post("/", requirePermission("developers.create"), validate({ body: developerSchema }), asyncHandler(async (req, res) => {
  const slug = req.body.slug ? toSlug(req.body.slug) : toSlug(req.body.name);
  const created = await prisma.developer.create({ data: { ...req.body, slug, source: "manual" } as any });
  await logActivity({ userId: req.user?.id, action: "create", module: "developers", entityId: created.id, summary: `Created developer "${created.name}"` });
  sendSuccess(res, created, 201);
}));

developersRouter.put("/:id", requirePermission("developers.edit"), validate({ body: developerSchema.partial() }), asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const updated = await prisma.developer.update({
    where: { id },
    data: { ...req.body, ...(req.body.slug ? { slug: toSlug(req.body.slug) } : {}) } as any,
  });
  sendSuccess(res, updated);
}));

developersRouter.delete("/:id", requirePermission("developers.delete"), asyncHandler(async (req, res) => {
  await prisma.developer.update({ where: { id: Number(req.params.id) }, data: { deletedAt: new Date(), isPublished: false } });
  sendSuccess(res, { deleted: true });
}));

// ─── AREAS & COMMUNITIES ────────────────────────────────
export const areasRouter = Router();

const areaSchema = z.object({
  name: z.string().min(2).max(180),
  slug: z.string().max(190).optional(),
  city: z.string().max(100).default("Dubai"),
  emirate: z.string().max(100).default("Dubai"),
  description: z.string().optional().nullable(),
  shortDesc: z.string().max(500).optional().nullable(),
  bannerImage: z.string().max(500).optional().nullable(),
  gallery: z.array(z.string()).optional().nullable(),
  latitude: z.coerce.number().optional().nullable(),
  longitude: z.coerce.number().optional().nullable(),
  avgPrice: z.string().max(100).optional().nullable(),
  avgRent: z.string().max(100).optional().nullable(),
  avgYield: z.string().max(40).optional().nullable(),
  listingCount: z.coerce.number().int().nonnegative().optional(),
  isFeatured: z.boolean().optional(),
  status: z.enum(["draft", "published", "scheduled", "archived"]).default("published"),
  sortOrder: z.coerce.number().int().optional(),
  seoTitle: z.string().max(255).optional().nullable(),
  seoDescription: z.string().max(500).optional().nullable(),
});

areasRouter.get("/", requirePermission("areas.view"), asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req);
  const search = String(req.query.search ?? "").trim();
  const where: any = { deletedAt: null };
  if (search) where.OR = [{ name: { contains: search } }, { emirate: { contains: search } }];
  const [items, total] = await Promise.all([
    prisma.area.findMany({
      where,
      skip,
      take: limit,
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      include: { _count: { select: { properties: true, offPlanProjects: true } } },
    }),
    prisma.area.count({ where }),
  ]);
  sendPaginated(res, items, buildPaginationMeta(page, limit, total));
}));

areasRouter.post("/", requirePermission("areas.create"), validate({ body: areaSchema }), asyncHandler(async (req, res) => {
  const slug = req.body.slug ? toSlug(req.body.slug) : toSlug(req.body.name);
  const created = await prisma.area.create({ data: { ...req.body, slug } as any });
  sendSuccess(res, created, 201);
}));

areasRouter.put("/:id", requirePermission("areas.edit"), validate({ body: areaSchema.partial() }), asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const updated = await prisma.area.update({
    where: { id },
    data: { ...req.body, ...(req.body.slug ? { slug: toSlug(req.body.slug) } : {}) } as any,
  });
  sendSuccess(res, updated);
}));

areasRouter.delete("/:id", requirePermission("areas.delete"), asyncHandler(async (req, res) => {
  await prisma.area.update({ where: { id: Number(req.params.id) }, data: { deletedAt: new Date() } });
  sendSuccess(res, { deleted: true });
}));

// ─── AGENTS ─────────────────────────────────────────────
export const agentsRouter = Router();

const agentSchema = z.object({
  name: z.string().min(2).max(160),
  slug: z.string().max(180).optional(),
  profileImage: z.string().max(500).optional().nullable(),
  designation: z.string().max(180).optional().nullable(),
  description: z.string().optional().nullable(),
  email: z.string().email().optional().nullable(),
  phone: z.string().max(60).optional().nullable(),
  whatsapp: z.string().max(60).optional().nullable(),
  languages: z.array(z.string()).optional().nullable(),
  reraNumber: z.string().max(80).optional().nullable(),
  ornNumber: z.string().max(80).optional().nullable(),
  specialization: z.string().max(255).optional().nullable(),
  experience: z.string().max(120).optional().nullable(),
  areasCovered: z.string().max(255).optional().nullable(),
  socialLinks: z.record(z.string()).optional().nullable(),
  isFeatured: z.boolean().optional(),
  isPublished: z.boolean().optional(),
  displayOrder: z.coerce.number().int().optional(),
  seoTitle: z.string().max(255).optional().nullable(),
  seoDescription: z.string().max(500).optional().nullable(),
});

agentsRouter.get("/", requirePermission("agents.view"), asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req);
  const where: any = { deletedAt: null };
  const [items, total] = await Promise.all([
    prisma.agent.findMany({
      where,
      skip,
      take: limit,
      orderBy: [{ displayOrder: "asc" }, { name: "asc" }],
      include: { _count: { select: { properties: true, enquiries: true } } },
    }),
    prisma.agent.count({ where }),
  ]);
  sendPaginated(res, items, buildPaginationMeta(page, limit, total));
}));

agentsRouter.post("/", requirePermission("agents.create"), validate({ body: agentSchema }), asyncHandler(async (req, res) => {
  const slug = req.body.slug ? toSlug(req.body.slug) : `${toSlug(req.body.name)}-${Date.now()}`;
  const created = await prisma.agent.create({ data: { ...req.body, slug } as any });
  sendSuccess(res, created, 201);
}));

agentsRouter.put("/:id", requirePermission("agents.edit"), validate({ body: agentSchema.partial() }), asyncHandler(async (req, res) => {
  const updated = await prisma.agent.update({ where: { id: Number(req.params.id) }, data: req.body as any });
  sendSuccess(res, updated);
}));

agentsRouter.delete("/:id", requirePermission("agents.delete"), asyncHandler(async (req, res) => {
  await prisma.agent.update({ where: { id: Number(req.params.id) }, data: { deletedAt: new Date(), isPublished: false } });
  sendSuccess(res, { deleted: true });
}));

// ─── TEAM MEMBERS ───────────────────────────────────────
export const teamRouter = Router();

const teamSchema = z.object({
  name: z.string().min(2).max(160),
  slug: z.string().max(180).optional(),
  designation: z.string().min(2).max(180),
  profileImage: z.string().max(500).optional().nullable(),
  bio: z.string().optional().nullable(),
  department: z.string().max(120).optional().nullable(),
  specialization: z.string().max(255).optional().nullable(),
  experience: z.string().max(120).optional().nullable(),
  licenseNumber: z.string().max(80).optional().nullable(),
  languages: z.array(z.string()).optional().nullable(),
  email: z.string().email().optional().nullable(),
  phone: z.string().max(60).optional().nullable(),
  socialLinks: z.record(z.string()).optional().nullable(),
  displayOrder: z.coerce.number().int().optional(),
  isActive: z.boolean().optional(),
});

teamRouter.get("/", requirePermission("team.view"), asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req);
  const [items, total] = await Promise.all([
    prisma.teamMember.findMany({ where: { deletedAt: null }, skip, take: limit, orderBy: [{ displayOrder: "asc" }, { name: "asc" }] }),
    prisma.teamMember.count({ where: { deletedAt: null } }),
  ]);
  sendPaginated(res, items, buildPaginationMeta(page, limit, total));
}));

teamRouter.post("/", requirePermission("team.create"), validate({ body: teamSchema }), asyncHandler(async (req, res) => {
  const slug = req.body.slug ? toSlug(req.body.slug) : toSlug(req.body.name);
  const created = await prisma.teamMember.create({ data: { ...req.body, slug } as any });
  sendSuccess(res, created, 201);
}));

teamRouter.put("/:id", requirePermission("team.edit"), validate({ body: teamSchema.partial() }), asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const exists = await prisma.teamMember.findFirst({ where: { id, deletedAt: null } });
  if (!exists) throw AppError.notFound("Team member not found");
  const updated = await prisma.teamMember.update({ where: { id }, data: req.body as any });
  sendSuccess(res, updated);
}));

teamRouter.delete("/:id", requirePermission("team.delete"), asyncHandler(async (req, res) => {
  await prisma.teamMember.update({ where: { id: Number(req.params.id) }, data: { deletedAt: new Date(), isActive: false } });
  sendSuccess(res, { deleted: true });
}));
