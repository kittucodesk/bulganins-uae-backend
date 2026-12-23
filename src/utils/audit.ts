import { prisma } from "../config/prisma";

export async function logActivity(opts: {
  userId?: number | null;
  action: string;
  module: string;
  entityType?: string;
  entityId?: string | number;
  summary?: string;
  metadata?: unknown;
  ipAddress?: string;
}) {
  try {
    await prisma.activityLog.create({
      data: {
        userId: opts.userId ?? null,
        action: opts.action,
        module: opts.module,
        entityType: opts.entityType,
        entityId: opts.entityId !== undefined ? String(opts.entityId) : undefined,
        summary: opts.summary,
        metadata: opts.metadata as any,
        ipAddress: opts.ipAddress,
      },
    });
  } catch (err) {
    console.error("[audit] Failed to write activity log:", err);
  }
}
