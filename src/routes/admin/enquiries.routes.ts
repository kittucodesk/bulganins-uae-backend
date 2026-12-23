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

const router = Router();

router.get(
  "/",
  requirePermission("enquiries.view"),
  asyncHandler(async (req, res) => {
    const { page, limit, skip } = getPagination(req);
    const search = String(req.query.search ?? "").trim();
    const leadStatus = req.query.status ? String(req.query.status) : undefined;
    const enquiryType = req.query.type ? String(req.query.type) : undefined;
    const assignedUserId = req.query.assignedUserId ? Number(req.query.assignedUserId) : undefined;

    const where: any = { deletedAt: null };
    if (leadStatus) where.leadStatus = leadStatus;
    if (enquiryType) where.enquiryType = enquiryType;
    if (assignedUserId) where.assignedUserId = assignedUserId;

    // Sales/Agent role sees only assigned leads
    if (req.user?.roleSlug === "sales-agent") {
      where.assignedUserId = req.user.id;
    }

    if (search) {
      where.OR = [
        { fullName: { contains: search } },
        { email: { contains: search } },
        { phone: { contains: search } },
        { referenceText: { contains: search } },
      ];
    }

    const [items, total] = await Promise.all([
      prisma.enquiry.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: "desc" },
        include: {
          property: { select: { id: true, title: true, slug: true, referenceNo: true } },
          offPlanProject: { select: { id: true, name: true, slug: true } },
          agent: { select: { id: true, name: true } },
          assignedUser: { select: { id: true, name: true, email: true } },
          notes: {
            orderBy: { createdAt: "desc" },
            include: { user: { select: { id: true, name: true } } },
          },
        },
      }),
      prisma.enquiry.count({ where }),
    ]);

    sendPaginated(res, items, buildPaginationMeta(page, limit, total));
  })
);

router.get(
  "/export/csv",
  requirePermission("enquiries.export"),
  asyncHandler(async (_req, res) => {
    const items = await prisma.enquiry.findMany({
      where: { deletedAt: null },
      orderBy: { createdAt: "desc" },
      take: 5000,
    });
    const escapeCsv = (val: unknown) => `"${String(val ?? "").replace(/"/g, '""')}"`;
    const header = ["ID", "Full Name", "Email", "Phone", "WhatsApp", "Type", "Status", "Source Page", "Reference", "Message", "Created At"].join(",");
    const rows = items.map((e) =>
      [e.id, e.fullName, e.email, e.phone, e.whatsapp, e.enquiryType, e.leadStatus, e.sourcePage, e.referenceText, e.message, e.createdAt.toISOString()]
        .map(escapeCsv)
        .join(",")
    );
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="bulganins-enquiries-${Date.now()}.csv"`);
    res.send([header, ...rows].join("\n"));
  })
);

router.get(
  "/newsletter/subscribers",
  requirePermission("enquiries.view"),
  asyncHandler(async (req, res) => {
    const { page, limit, skip } = getPagination(req);
    const [items, total] = await Promise.all([
      prisma.newsletterSubscriber.findMany({ skip, take: limit, orderBy: { createdAt: "desc" } }),
      prisma.newsletterSubscriber.count(),
    ]);
    sendPaginated(res, items, buildPaginationMeta(page, limit, total));
  })
);

router.put(
  "/:id",
  requirePermission("enquiries.edit"),
  validate({
    body: z.object({
      leadStatus: z.enum(["new", "contacted", "follow_up", "qualified", "converted", "closed", "spam"]).optional(),
      assignedUserId: z.number().int().positive().optional().nullable(),
      agentId: z.number().int().positive().optional().nullable(),
    }),
  }),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const existing = await prisma.enquiry.findFirst({ where: { id, deletedAt: null } });
    if (!existing) throw AppError.notFound("Enquiry not found");
    const updated = await prisma.enquiry.update({ where: { id }, data: req.body });
    await logActivity({
      userId: req.user?.id,
      action: "update",
      module: "enquiries",
      entityType: "Enquiry",
      entityId: id,
      summary: `Updated lead #${id} status to ${updated.leadStatus}`,
    });
    sendSuccess(res, updated);
  })
);

router.post(
  "/:id/notes",
  requirePermission("enquiries.edit"),
  validate({ body: z.object({ note: z.string().min(1).max(2000) }) }),
  asyncHandler(async (req, res) => {
    const enquiryId = Number(req.params.id);
    const created = await prisma.enquiryNote.create({
      data: {
        enquiryId,
        userId: req.user?.id ?? null,
        note: req.body.note,
      },
      include: { user: { select: { id: true, name: true } } },
    });
    sendSuccess(res, created, 201);
  })
);

export default router;
