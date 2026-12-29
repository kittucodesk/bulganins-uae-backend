import {
  IntegrationType,
  OffPlanProjectStatus,
  SyncRunStatus,
  SyncStatus,
  SyncType,
} from "@prisma/client";
import { env } from "../../config/env";
import { prisma } from "../../config/prisma";
import { decryptSecret } from "../../utils/crypto";
import { toSlug } from "../../utils/slug";
import { fetchWithRetry } from "./httpClient";
import { stripProtectedFields } from "./types";

const DEFAULT_BASE_URL = "https://gulf.propertyaster.com/api/v2";

interface PaPagination {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

interface PaListResponse<T = Record<string, unknown>> {
  success: boolean;
  data: T[];
  pagination?: PaPagination;
}

interface PaDetailResponse<T = Record<string, unknown>> {
  success: boolean;
  data: T;
  units?: Record<string, unknown>[];
}

interface SyncStats {
  fetched: number;
  created: number;
  updated: number;
  skipped: number;
  removed: number;
  failed: number;
}

function createEmptyStats(): SyncStats {
  return { fetched: 0, created: 0, updated: 0, skipped: 0, removed: 0, failed: 0 };
}

function mapProjectStatus(rawStatus: unknown): OffPlanProjectStatus {
  const s = String(rawStatus ?? "").toLowerCase().trim();
  switch (s) {
    case "launch":
    case "upcoming":
    case "new_launch":
      return OffPlanProjectStatus.launching;
    case "available":
      return OffPlanProjectStatus.under_construction;
    case "sold_out":
      return OffPlanProjectStatus.sold_out;
    case "completed":
    case "ready":
      return OffPlanProjectStatus.completed;
    default:
      return OffPlanProjectStatus.under_construction;
  }
}

function formatHandover(handoverIso: unknown): string | undefined {
  if (!handoverIso) return undefined;
  const d = new Date(String(handoverIso));
  if (Number.isNaN(d.getTime())) return String(handoverIso).slice(0, 80);
  const q = Math.floor(d.getUTCMonth() / 3) + 1;
  return `Q${q} ${d.getUTCFullYear()}`;
}

function toFiniteNumber(val: unknown): number | undefined {
  if (val === null || val === undefined || val === "") return undefined;
  const n = Number(val);
  return Number.isFinite(n) ? n : undefined;
}

function toStringArray(val: unknown): string[] | undefined {
  if (!Array.isArray(val)) return undefined;
  return val.filter((v): v is string => typeof v === "string" && v.trim().length > 0);
}

function buildUniqueSlug(base: string, suffix: string | number): string {
  return `${toSlug(base || "item")}-${toSlug(String(suffix))}`.slice(0, 210);
}

const MASTER_ENDPOINTS: Array<{ type: string; path: string }> = [
  { type: "emirate", path: "/offplan/public/emirates" },
  { type: "amenity", path: "/offplan/public/amenities" },
  { type: "finish", path: "/offplan/public/finishes" },
  { type: "unit_type", path: "/offplan/public/unit-types" },
  { type: "unit_layout", path: "/offplan/public/unit-layouts" },
  { type: "unit_feature", path: "/offplan/public/unit-features" },
];

export class OffPlanV2SyncService {
  private async getConfig() {
    const integration = await prisma.apiIntegration.upsert({
      where: { type: IntegrationType.propertyaster_offplan },
      update: {},
      create: {
        type: IntegrationType.propertyaster_offplan,
        name: "PropertyAster — Off-Plan Projects (v2)",
        baseUrl: env.PROPERTYASTER_OFFPLAN_BASE_URL || DEFAULT_BASE_URL,
        authMethod: "bearer",
        syncCron: env.PROPERTYASTER_SYNC_CRON_OFFPLAN,
        isConfigured: Boolean(env.PROPERTYASTER_OFFPLAN_API_KEY),
        isEnabled: Boolean(env.PROPERTYASTER_OFFPLAN_API_KEY),
      },
    });

    const baseUrl = (
      integration.baseUrl ||
      env.PROPERTYASTER_OFFPLAN_BASE_URL ||
      DEFAULT_BASE_URL
    ).replace(/\/+$/, "");

    let apiKey = "";
    if (integration.apiKeyEncrypted) {
      apiKey = decryptSecret(integration.apiKeyEncrypted);
    } else if (env.PROPERTYASTER_OFFPLAN_API_KEY) {
      apiKey = env.PROPERTYASTER_OFFPLAN_API_KEY;
    }

    if (!apiKey) {
      throw new Error(
        "PropertyAster Off-Plan v2 API key is missing. Set PROPERTYASTER_OFFPLAN_API_KEY in .env or configure it in CMS -> Integrations."
      );
    }

    const headers: Record<string, string> = {
      Accept: "application/json",
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
      "x-api-key": apiKey,
    };

    return { integration, baseUrl, headers };
  }

  private async fetchAllPages<T = Record<string, unknown>>(
    baseUrl: string,
    path: string,
    headers: Record<string, string>,
    limit = 100,
    maxPages = 100
  ): Promise<T[]> {
    const all: T[] = [];
    let page = 1;
    let totalPages = 1;

    do {
      const url = new URL(`${baseUrl}${path}`);
      url.searchParams.set("page", String(page));
      url.searchParams.set("limit", String(limit));
      const res = await fetchWithRetry<PaListResponse<T>>(url.toString(), headers, {
        retries: 3,
        retryDelayMs: 1200,
        timeoutMs: 30000,
      });
      if (Array.isArray(res?.data)) {
        all.push(...res.data);
      }
      totalPages = res?.pagination?.totalPages ?? 1;
      page += 1;
    } while (page <= totalPages && page <= maxPages);

    return all;
  }

  private async upsertDeveloperFromRaw(raw: Record<string, unknown>): Promise<"created" | "updated" | "skipped"> {
    const externalId = raw._id ? String(raw._id) : raw.genieMapId !== undefined ? String(raw.genieMapId) : "";
    const name = raw.name ? String(raw.name).trim() : "";
    if (!externalId || !name) return "skipped";

    const genieMapId = toFiniteNumber(raw.genieMapId);
    const existing =
      (genieMapId !== undefined
        ? await prisma.developer.findUnique({ where: { genieMapId } })
        : null) ??
      (await prisma.developer.findUnique({ where: { externalId } }));

    const baseData: Record<string, unknown> = {
      externalId,
      genieMapId: genieMapId ?? null,
      name,
      logo: raw.logoURL ? String(raw.logoURL) : undefined,
      logoText: name.charAt(0).toUpperCase(),
      description: raw.description ? String(raw.description) : undefined,
      website: raw.site ? String(raw.site) : undefined,
      address: raw.address ? String(raw.address).slice(0, 500) : undefined,
      contactName: raw.contactName ? String(raw.contactName).slice(0, 160) : undefined,
      contactPhone: raw.contactPhone ? String(raw.contactPhone).slice(0, 60) : undefined,
      activeLaunches: toFiniteNumber(raw.projectCount) ?? 0,
      projectsCountLabel:
        toFiniteNumber(raw.projectCount) !== undefined ? `${toFiniteNumber(raw.projectCount)} Projects` : undefined,
      rawPayload: raw,
      syncStatus: SyncStatus.synced,
      lastSyncedAt: new Date(),
    };

    if (existing) {
      const safe = stripProtectedFields(baseData, existing.lockedFields);
      // Do not overwrite manually curated description or logo if admin locked/customized them
      if (existing.description && !raw.description) delete safe.description;
      await prisma.developer.update({ where: { id: existing.id }, data: safe as any });
      return "updated";
    }

    await prisma.developer.create({
      data: {
        source: "propertyaster",
        slug: buildUniqueSlug(name, genieMapId ?? externalId),
        isPublished: raw.isActive !== false,
        ...(stripProtectedFields(baseData, []) as any),
      },
    });
    return "created";
  }

  private async upsertDistrictFromRaw(raw: Record<string, unknown>): Promise<"created" | "updated" | "skipped"> {
    const externalId = raw._id ? String(raw._id) : raw.genieMapId !== undefined ? String(raw.genieMapId) : "";
    const name = raw.name ? String(raw.name).trim() : "";
    if (!externalId || !name) return "skipped";

    const genieMapId = toFiniteNumber(raw.genieMapId);
    const emirateObj = raw.emirate as Record<string, unknown> | undefined;
    const emirateName = emirateObj?.name ? String(emirateObj.name) : "Dubai";
    const costLevel = toFiniteNumber(raw.costLevel);

    // Store in off_plan_masters
    await prisma.offPlanMaster.upsert({
      where: { type_externalId: { type: "district", externalId } },
      update: {
        genieMapId: genieMapId ?? null,
        name,
        parentId: toFiniteNumber(emirateObj?.genieMapId) ?? null,
        metadata: raw as any,
        isActive: true,
        lastSyncedAt: new Date(),
      },
      create: {
        type: "district",
        externalId,
        genieMapId: genieMapId ?? null,
        name,
        parentId: toFiniteNumber(emirateObj?.genieMapId) ?? null,
        metadata: raw as any,
        isActive: true,
      },
    });

    // Also link/upsert into areas
    const existingArea =
      (genieMapId !== undefined
        ? await prisma.area.findUnique({ where: { genieMapId } })
        : null) ??
      (await prisma.area.findUnique({ where: { externalId } }));

    if (existingArea) {
      await prisma.area.update({
        where: { id: existingArea.id },
        data: {
          genieMapId: genieMapId ?? existingArea.genieMapId,
          costLevel: costLevel ?? existingArea.costLevel,
          emirate: emirateName,
          city: emirateName,
        },
      });
      return "updated";
    }

    await prisma.area.create({
      data: {
        externalId,
        genieMapId: genieMapId ?? null,
        source: "propertyaster",
        name,
        slug: buildUniqueSlug(name, genieMapId ?? externalId),
        emirate: emirateName,
        city: emirateName,
        costLevel: costLevel ?? null,
        description: raw.description ? String(raw.description) : null,
        status: "published",
      },
    });
    return "created";
  }

  private async upsertProjectFromRaw(
    raw: Record<string, unknown>,
    units?: Record<string, unknown>[]
  ): Promise<"created" | "updated" | "skipped"> {
    const externalId = raw._id ? String(raw._id) : raw.genieMapId !== undefined ? String(raw.genieMapId) : "";
    const name = raw.name ? String(raw.name).trim() : "";
    if (!externalId || !name) return "skipped";

    const genieMapId = toFiniteNumber(raw.genieMapId);

    // Resolve developer relationship
    let developerId: number | undefined;
    const devObj = raw.developer as Record<string, unknown> | undefined;
    if (devObj?.name) {
      const devGenieId = toFiniteNumber(devObj.genieMapId);
      const existingDev =
        (devGenieId !== undefined
          ? await prisma.developer.findUnique({ where: { genieMapId: devGenieId } })
          : null) ??
        (await prisma.developer.findFirst({ where: { name: String(devObj.name) } }));

      if (existingDev) {
        developerId = existingDev.id;
      } else {
        const createdDev = await prisma.developer.create({
          data: {
            externalId: devGenieId !== undefined ? `gm-${devGenieId}` : null,
            genieMapId: devGenieId ?? null,
            source: "propertyaster",
            name: String(devObj.name),
            slug: buildUniqueSlug(String(devObj.name), devGenieId ?? Date.now()),
            logoText: String(devObj.name).charAt(0).toUpperCase(),
            syncStatus: SyncStatus.synced,
            lastSyncedAt: new Date(),
          },
        });
        developerId = createdDev.id;
      }
    }

    // Resolve area / district relationship
    let areaId: number | undefined;
    const distObj = raw.district as Record<string, unknown> | undefined;
    const emirateObj = distObj?.emirate as Record<string, unknown> | undefined;
    const emirateName = emirateObj?.name ? String(emirateObj.name) : "Dubai";
    const communityName = distObj?.name ? String(distObj.name) : undefined;

    if (communityName) {
      const distGenieId = toFiniteNumber(distObj?.genieMapId);
      const existingArea =
        (distGenieId !== undefined
          ? await prisma.area.findUnique({ where: { genieMapId: distGenieId } })
          : null) ??
        (await prisma.area.findFirst({ where: { name: communityName } }));

      if (existingArea) {
        areaId = existingArea.id;
      } else {
        const createdArea = await prisma.area.create({
          data: {
            externalId: distGenieId !== undefined ? `gm-${distGenieId}` : null,
            genieMapId: distGenieId ?? null,
            source: "propertyaster",
            name: communityName,
            slug: buildUniqueSlug(communityName, distGenieId ?? Date.now()),
            emirate: emirateName,
            city: emirateName,
            costLevel: toFiniteNumber(distObj?.costLevel) ?? null,
            status: "published",
          },
        });
        areaId = createdArea.id;
      }
    }

    const priceRange = raw.unitPriceRange as Record<string, unknown> | undefined;
    const areaRange = raw.unitAreaRange as Record<string, unknown> | undefined;
    const point = raw.point as Record<string, unknown> | undefined;
    const images = toStringArray(raw.images);
    const documents = toStringArray(raw.documents);
    const paymentPlans = Array.isArray(raw.paymentPlans) ? raw.paymentPlans : undefined;
    const firstPlan = paymentPlans?.[0] as Record<string, unknown> | undefined;

    const existing =
      (genieMapId !== undefined
        ? await prisma.offPlanProject.findUnique({ where: { genieMapId } })
        : null) ??
      (await prisma.offPlanProject.findUnique({ where: { externalId } }));

    const baseData: Record<string, unknown> = {
      externalId,
      genieMapId: genieMapId ?? null,
      name,
      developerId,
      areaId,
      projectStatus: mapProjectStatus(raw.status),
      constructionStatus: raw.status ? String(raw.status) : undefined,
      ownershipType: raw.ownershipType ? String(raw.ownershipType) : undefined,
      serviceCharge: toFiniteNumber(raw.serviceCharge),
      handoverDate: formatHandover(raw.handover),
      startingPrice: toFiniteNumber(priceRange?.from),
      priceTo: toFiniteNumber(priceRange?.to),
      areaFrom: toFiniteNumber(areaRange?.from),
      areaTo: toFiniteNumber(areaRange?.to),
      currency: "AED",
      paymentPlanSummary: firstPlan?.name ? String(firstPlan.name).slice(0, 180) : undefined,
      downPayment:
        firstPlan?.downPayment !== undefined && firstPlan?.downPayment !== null
          ? `${firstPlan.downPayment}%`
          : undefined,
      emirate: emirateName,
      city: emirateName,
      community: communityName,
      locationText: [communityName, emirateName].filter(Boolean).join(", ") || undefined,
      latitude: toFiniteNumber(point?.lat),
      longitude: toFiniteNumber(point?.lon),
      description: raw.description ? String(raw.description) : undefined,
      coverImage: images?.[0],
      gallery: images,
      brochures: documents,
      amenities: Array.isArray(raw.amenities) ? raw.amenities : undefined,
      finishes: Array.isArray(raw.finishes) ? raw.finishes : undefined,
      unitTypes: Array.isArray(raw.unitTypes) ? raw.unitTypes : undefined,
      unitLayouts: Array.isArray(raw.unitLayouts) ? raw.unitLayouts : undefined,
      unitFeatures: Array.isArray(raw.unitFeatures) ? raw.unitFeatures : undefined,
      saleTypes: raw.saleTypes ?? undefined,
      paymentPlans,
      externalOrderBy: toFiniteNumber(raw.orderBy) ?? null,
      companySettings: raw.companySettings ?? undefined,
      rawPayload: raw,
      syncStatus: SyncStatus.synced,
      lastSyncedAt: new Date(),
    };

    let projectId: number;
    let outcome: "created" | "updated";

    if (existing) {
      const safe = stripProtectedFields(baseData, existing.lockedFields);
      await prisma.offPlanProject.update({ where: { id: existing.id }, data: safe as any });
      projectId = existing.id;
      outcome = "updated";
    } else {
      const created = await prisma.offPlanProject.create({
        data: {
          source: "propertyaster",
          slug: buildUniqueSlug(name, genieMapId ?? externalId),
          isFeatured: Boolean(raw.isFeatured),
          isActive: raw.isActive !== false,
          ...(stripProtectedFields(baseData, []) as any),
        },
      });
      projectId = created.id;
      outcome = "created";
    }

    // Persist units if returned by ?includeUnits=true
    if (Array.isArray(units) && units.length > 0) {
      await prisma.projectUnit.deleteMany({ where: { projectId } });
      await prisma.projectUnit.createMany({
        data: units.map((u) => ({
          projectId,
          externalId: u._id ? String(u._id) : u.genieMapId !== undefined ? String(u.genieMapId) : null,
          unitType: String(u.unitType ?? u.name ?? u.layout ?? "Unit").slice(0, 120),
          bedrooms: toFiniteNumber(u.bedrooms) ?? null,
          bathrooms: toFiniteNumber(u.bathrooms) ?? null,
          areaSqft: toFiniteNumber(u.area ?? u.areaSqft ?? u.size) ?? null,
          priceFrom: toFiniteNumber(u.price ?? u.priceFrom) ?? null,
          floorPlanUrl: u.floorPlan ? String(u.floorPlan) : null,
          availability: u.status ? String(u.status).slice(0, 60) : null,
        })),
      });
    }

    return outcome;
  }

  private async runWithLog(opts: {
    syncType: SyncType;
    triggerSource: "manual" | "scheduled" | "single";
    triggeredById?: number;
    targetExternalId?: string;
    label: string;
    worker: (ctx: { baseUrl: string; headers: Record<string, string>; stats: SyncStats }) => Promise<void>;
  }) {
    const { integration, baseUrl, headers } = await this.getConfig();
    const syncLog = await prisma.syncLog.create({
      data: {
        integrationId: integration.id,
        syncType: opts.syncType,
        status: SyncRunStatus.running,
        triggeredById: opts.triggeredById ?? null,
        triggerSource: opts.triggerSource,
        targetExternalId: opts.targetExternalId ?? opts.label,
      },
    });

    const stats = createEmptyStats();
    try {
      await opts.worker({ baseUrl, headers, stats });
      const status = stats.failed > 0 ? SyncRunStatus.partial : SyncRunStatus.success;
      const summary = `[${opts.label}] Fetched ${stats.fetched}, created ${stats.created}, updated ${stats.updated}, skipped ${stats.skipped}, removed ${stats.removed}, failed ${stats.failed}.`;

      const finished = await prisma.syncLog.update({
        where: { id: syncLog.id },
        data: {
          status,
          recordsFetched: stats.fetched,
          recordsCreated: stats.created,
          recordsUpdated: stats.updated,
          recordsSkipped: stats.skipped,
          recordsRemoved: stats.removed,
          recordsFailed: stats.failed,
          details: { label: opts.label, summary },
          finishedAt: new Date(),
        },
      });
      await prisma.apiIntegration.update({
        where: { id: integration.id },
        data: { isConfigured: true, lastSyncAt: new Date(), lastSyncStatus: status, lastSyncMessage: summary },
      });
      return finished;
    } catch (err) {
      const message = err instanceof Error ? err.message : `${opts.label} sync failed`;
      const finished = await prisma.syncLog.update({
        where: { id: syncLog.id },
        data: {
          status: SyncRunStatus.failed,
          recordsFetched: stats.fetched,
          recordsCreated: stats.created,
          recordsUpdated: stats.updated,
          recordsSkipped: stats.skipped,
          recordsRemoved: stats.removed,
          recordsFailed: stats.failed,
          errorSummary: message,
          finishedAt: new Date(),
        },
      });
      await prisma.apiIntegration.update({
        where: { id: integration.id },
        data: { lastSyncAt: new Date(), lastSyncStatus: SyncRunStatus.failed, lastSyncMessage: message },
      });
      return finished;
    }
  }

  async syncDevelopers(opts: { triggerSource?: "manual" | "scheduled"; triggeredById?: number } = {}) {
    return this.runWithLog({
      syncType: SyncType.full,
      triggerSource: opts.triggerSource ?? "manual",
      triggeredById: opts.triggeredById,
      label: "developers",
      worker: async ({ baseUrl, headers, stats }) => {
        const list = await this.fetchAllPages(baseUrl, "/offplan/public/developers", headers, 100);
        stats.fetched = list.length;
        for (const raw of list) {
          try {
            const res = await this.upsertDeveloperFromRaw(raw);
            stats[res] += 1;
          } catch (err) {
            stats.failed += 1;
            console.error("[pa:developers] Item failed:", err);
          }
        }
      },
    });
  }

  async syncDistricts(opts: { triggerSource?: "manual" | "scheduled"; triggeredById?: number } = {}) {
    return this.runWithLog({
      syncType: SyncType.full,
      triggerSource: opts.triggerSource ?? "manual",
      triggeredById: opts.triggeredById,
      label: "districts",
      worker: async ({ baseUrl, headers, stats }) => {
        const list = await this.fetchAllPages(baseUrl, "/offplan/public/districts", headers, 100);
        stats.fetched = list.length;
        for (const raw of list) {
          try {
            const res = await this.upsertDistrictFromRaw(raw);
            stats[res] += 1;
          } catch (err) {
            stats.failed += 1;
            console.error("[pa:districts] Item failed:", err);
          }
        }
      },
    });
  }

  async syncMasters(opts: { triggerSource?: "manual" | "scheduled"; triggeredById?: number } = {}) {
    return this.runWithLog({
      syncType: SyncType.full,
      triggerSource: opts.triggerSource ?? "manual",
      triggeredById: opts.triggeredById,
      label: "masters",
      worker: async ({ baseUrl, headers, stats }) => {
        for (const m of MASTER_ENDPOINTS) {
          try {
            const list = await this.fetchAllPages(baseUrl, m.path, headers, 200);
            stats.fetched += list.length;
            for (const raw of list) {
              const externalId = raw._id ? String(raw._id) : raw.genieMapId !== undefined ? String(raw.genieMapId) : "";
              const name = raw.name ? String(raw.name).trim() : "";
              if (!externalId || !name) {
                stats.skipped += 1;
                continue;
              }
              await prisma.offPlanMaster.upsert({
                where: { type_externalId: { type: m.type, externalId } },
                update: {
                  genieMapId: toFiniteNumber(raw.genieMapId) ?? null,
                  name,
                  code: raw.code ? String(raw.code) : null,
                  metadata: raw as any,
                  isActive: true,
                  lastSyncedAt: new Date(),
                },
                create: {
                  type: m.type,
                  externalId,
                  genieMapId: toFiniteNumber(raw.genieMapId) ?? null,
                  name,
                  code: raw.code ? String(raw.code) : null,
                  metadata: raw as any,
                  isActive: true,
                },
              });

              if (m.type === "amenity") {
                const aSlug = toSlug(name);
                if (aSlug) {
                  await prisma.amenity.upsert({
                    where: { slug: aSlug },
                    update: { name, isActive: true },
                    create: { name, slug: aSlug, isActive: true },
                  });
                }
              }
              stats.updated += 1;
            }
          } catch (err) {
            stats.failed += 1;
            console.error(`[pa:masters] ${m.type} failed:`, err);
          }
        }
      },
    });
  }

  async syncProjects(opts: {
    triggerSource?: "manual" | "scheduled";
    triggeredById?: number;
    maxPages?: number;
    limit?: number;
  } = {}) {
    return this.runWithLog({
      syncType: SyncType.full,
      triggerSource: opts.triggerSource ?? "manual",
      triggeredById: opts.triggeredById,
      label: "projects",
      worker: async ({ baseUrl, headers, stats }) => {
        const list = await this.fetchAllPages(
          baseUrl,
          "/offplan/public/projects",
          headers,
          opts.limit ?? 100,
          opts.maxPages ?? 100
        );
        stats.fetched = list.length;
        const seenExternalIds = new Set<string>();

        for (const raw of list) {
          try {
            const externalId = raw._id ? String(raw._id) : raw.genieMapId !== undefined ? String(raw.genieMapId) : "";
            if (externalId) seenExternalIds.add(externalId);
            const res = await this.upsertProjectFromRaw(raw);
            stats[res] += 1;
          } catch (err) {
            stats.failed += 1;
            console.error("[pa:projects] Item failed:", err);
          }
        }

        // Only soft-deactivate missing records on a complete unbounded full sync
        if (!opts.maxPages && seenExternalIds.size > 0) {
          const removedRes = await prisma.offPlanProject.updateMany({
            where: {
              source: "propertyaster",
              externalId: { notIn: Array.from(seenExternalIds) },
              isActive: true,
              deletedAt: null,
            },
            data: { projectStatus: OffPlanProjectStatus.unavailable, isActive: false, syncStatus: SyncStatus.removed },
          });
          stats.removed = removedRes.count;
        }
      },
    });
  }

  async syncProjectDetail(idOrGenieMapId: string, opts: { triggeredById?: number } = {}) {
    return this.runWithLog({
      syncType: SyncType.single,
      triggerSource: "single",
      triggeredById: opts.triggeredById,
      targetExternalId: idOrGenieMapId,
      label: `project:${idOrGenieMapId}`,
      worker: async ({ baseUrl, headers, stats }) => {
        const url = `${baseUrl}/offplan/public/projects/${encodeURIComponent(idOrGenieMapId)}?includeUnits=true`;
        const res = await fetchWithRetry<PaDetailResponse>(url, headers);
        if (!res?.data) {
          stats.skipped = 1;
          return;
        }
        stats.fetched = 1;
        const outcome = await this.upsertProjectFromRaw(res.data, res.units);
        stats[outcome] += 1;
      },
    });
  }

  async syncAll(opts: { triggerSource?: "manual" | "scheduled"; triggeredById?: number } = {}) {
    const masters = await this.syncMasters(opts);
    const districts = await this.syncDistricts(opts);
    const developers = await this.syncDevelopers(opts);
    const projects = await this.syncProjects(opts);
    return { masters, districts, developers, projects };
  }
}

export const offPlanV2SyncService = new OffPlanV2SyncService();
