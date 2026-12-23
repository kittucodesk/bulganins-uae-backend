import { Router } from "express";
import { prisma } from "../../config/prisma";
import { asyncHandler } from "../../middleware/asyncHandler";
import { requirePermission } from "../../middleware/auth";
import { sendSuccess } from "../../utils/response";

const router = Router();

router.get(
  "/",
  requirePermission("dashboard.view"),
  asyncHandler(async (_req, res) => {
    const [
      secondaryTotal,
      activeListings,
      soldProperties,
      rentedProperties,
      offPlanTotal,
      developersTotal,
      agentsTotal,
      areasTotal,
      enquiriesTotal,
      newEnquiries,
      publishedBlogs,
      draftBlogs,
      recentActivities,
      recentSyncs,
      integrations,
    ] = await Promise.all([
      prisma.property.count({ where: { deletedAt: null } }),
      prisma.property.count({ where: { status: "active", isActive: true, deletedAt: null } }),
      prisma.property.count({ where: { status: "sold", deletedAt: null } }),
      prisma.property.count({ where: { status: "rented", deletedAt: null } }),
      prisma.offPlanProject.count({ where: { deletedAt: null } }),
      prisma.developer.count({ where: { deletedAt: null } }),
      prisma.agent.count({ where: { deletedAt: null } }),
      prisma.area.count({ where: { deletedAt: null } }),
      prisma.enquiry.count({ where: { deletedAt: null } }),
      prisma.enquiry.count({ where: { leadStatus: "new", deletedAt: null } }),
      prisma.blog.count({ where: { status: "published", deletedAt: null } }),
      prisma.blog.count({ where: { status: "draft", deletedAt: null } }),
      prisma.activityLog.findMany({
        take: 15,
        orderBy: { createdAt: "desc" },
        include: { user: { select: { id: true, name: true, email: true } } },
      }),
      prisma.syncLog.findMany({
        take: 10,
        orderBy: { startedAt: "desc" },
        include: {
          integration: { select: { id: true, type: true, name: true } },
          triggeredBy: { select: { id: true, name: true } },
        },
      }),
      prisma.apiIntegration.findMany({
        select: {
          id: true,
          type: true,
          name: true,
          isConfigured: true,
          isEnabled: true,
          syncCron: true,
          lastSyncAt: true,
          lastSyncStatus: true,
          lastSyncMessage: true,
        },
      }),
    ]);

    sendSuccess(res, {
      stats: {
        totalProperties: secondaryTotal + offPlanTotal,
        secondaryProperties: secondaryTotal,
        offPlanProjects: offPlanTotal,
        activeListings,
        soldProperties,
        rentedProperties,
        totalDevelopers: developersTotal,
        totalAgents: agentsTotal,
        totalAreas: areasTotal,
        totalEnquiries: enquiriesTotal,
        newEnquiries,
        publishedBlogs,
        draftBlogs,
      },
      recentActivities,
      recentSyncs,
      integrations,
    });
  })
);

export default router;
