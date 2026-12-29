import fs from "fs";
import path from "path";
import { Router } from "express";
import { prisma } from "../../config/prisma";
import { env } from "../../config/env";
import { asyncHandler } from "../../middleware/asyncHandler";
import { requirePermission } from "../../middleware/auth";
import { generateSafeFileName, uploadMiddleware } from "../../middleware/upload";
import { AppError } from "../../utils/errors";
import { buildPaginationMeta, getPagination } from "../../utils/pagination";
import { sendPaginated, sendSuccess } from "../../utils/response";
import { buildS3Key, deleteFromS3, isS3Enabled, uploadToS3 } from "../../utils/s3";

const router = Router();

router.get(
  "/",
  requirePermission("media.view"),
  asyncHandler(async (req, res) => {
    const { page, limit, skip } = getPagination(req, 30);
    const search = String(req.query.search ?? "").trim();
    const folder = req.query.folder ? String(req.query.folder) : undefined;
    const where: any = { deletedAt: null };
    if (folder) where.folder = folder;
    if (search) where.originalName = { contains: search };

    const [items, total] = await Promise.all([
      prisma.media.findMany({ where, skip, take: limit, orderBy: { createdAt: "desc" } }),
      prisma.media.count({ where }),
    ]);
    sendPaginated(res, items, buildPaginationMeta(page, limit, total));
  })
);

router.post(
  "/upload",
  requirePermission("media.create"),
  uploadMiddleware.single("file"),
  asyncHandler(async (req, res) => {
    if (!req.file) throw AppError.badRequest("No file uploaded");
    const isPdf = req.file.mimetype === "application/pdf";
    const isImage = req.file.mimetype.startsWith("image/");
    const folder = String(req.body?.folder ?? "general").replace(/[^a-zA-Z0-9_-]/g, "") || "general";

    let fileName = req.file.filename;
    let storedPath = req.file.path;
    let url = `/uploads/${req.file.filename}`;

    if (isS3Enabled() && req.file.buffer) {
      fileName = generateSafeFileName(req.file.originalname);
      const s3Key = buildS3Key(folder, fileName);
      const uploaded = await uploadToS3({
        buffer: req.file.buffer,
        key: s3Key,
        contentType: req.file.mimetype,
      });
      storedPath = uploaded.key;
      url = uploaded.url;
    }

    const created = await prisma.media.create({
      data: {
        fileName,
        originalName: req.file.originalname,
        mimeType: req.file.mimetype,
        mediaType: isImage ? "image" : isPdf ? "document" : "other",
        sizeBytes: req.file.size,
        path: storedPath,
        url,
        folder,
        altText: req.body?.altText ?? null,
        uploadedById: req.user?.id ?? null,
      },
    });
    sendSuccess(res, created, 201);
  })
);

router.delete(
  "/:id",
  requirePermission("media.delete"),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isFinite(id)) throw AppError.badRequest("Invalid media ID");
    const item = await prisma.media.findFirst({ where: { id, deletedAt: null } });
    if (!item) throw AppError.notFound("Media file not found");
    await prisma.media.update({ where: { id }, data: { deletedAt: new Date() } });

    if (item.url.startsWith("http://") || item.url.startsWith("https://")) {
      await deleteFromS3(item.path).catch((err) => {
        console.error("[s3] Failed to delete object:", item.path, err);
      });
    } else {
      const safeFilePath = path.resolve(process.cwd(), env.UPLOAD_DIR, path.basename(item.fileName));
      if (fs.existsSync(safeFilePath)) {
        fs.unlink(safeFilePath, () => {});
      }
    }
    sendSuccess(res, { deleted: true });
  })
);

export default router;
