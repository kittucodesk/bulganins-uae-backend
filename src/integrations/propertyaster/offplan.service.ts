import { IntegrationType, SyncRunStatus, SyncStatus, SyncType } from "@prisma/client";
import { prisma } from "../../config/prisma";
import { toSlug } from "../../utils/slug";
import { buildAuthHeaders, fetchWithRetry } from "./httpClient";
import {
  getByPath,
  stripProtectedFields,
  type OffPlanMappedProject,
  type PropertyAsterEndpointsConfig,
} from "./types";

/**
 * Independent Off-Plan Project mapper driven strictly by verified fieldMappingConfig
 * stored in api_integrations. Never mixes with secondary properties.
 */
function mapOffPlanItem(raw: Record<string, unknown>, mapping: Record<string, string>): OffPlanMappedProject | null {
  const externalIdVal = getByPath(raw, mapping.externalId);
  const nameVal = getByPath(raw, mapping.name);
  if (externalIdVal === undefined || externalIdVal === null || !nameVal) {
    return null;
  }

  const priceNum = Number(getByPath(raw, mapping.startingPrice) ?? 0);
  const galleryRaw = getByPath(raw, mapping.gallery);
  const gallery = Array.isArray(galleryRaw)
    ? galleryRaw.filter((g): g is string => typeof g === "string")
    : undefined;

  const brochuresRaw = getByPath(raw, mapping.brochures);
  const brochures = Array.isArray(brochuresRaw)
    ? brochuresRaw.filter((b): b is string => typeof b === "string")
    : undefined;

  const floorPlansRaw = getByPath(raw, mapping.floorPlans);
  const floorPlans = Array.isArray(floorPlansRaw)
    ? floorPlansRaw.filter((f): f is string => typeof f === "string")
    : undefined;

  const unitTypesRaw = getByPath(raw, mapping.unitTypes);
  const unitTypes = Array.isArray(unitTypesRaw) ? unitTypesRaw.map(String) : undefined;

  const paymentPlansRaw = getByPath(raw, mapping.paymentPlans);
  const paymentPlans = Array.isArray(paymentPlansRaw) ? paymentPlansRaw : undefined;

  return {
    externalId: String(externalIdVal),
    referenceNo: mapping.referenceNo ? String(getByPath(raw, mapping.referenceNo) ?? "") || undefined : undefined,
    name: String(nameVal),
    constructionStatus: mapping.constructionStatus
      ? String(getByPath(raw, mapping.constructionStatus) ?? "") || undefined
      : undefined,
    handoverDate: mapping.handoverDate ? String(getByPath(raw, mapping.handoverDate) ?? "") || undefined : undefined,
    startingPrice: Number.isFinite(priceNum) && priceNum > 0 ? priceNum : undefined,
    currency: mapping.currency ? String(getByPath(raw, mapping.currency) ?? "AED") : "AED",
    paymentPlanSummary: mapping.paymentPlanSummary
      ? String(getByPath(raw, mapping.paymentPlanSummary) ?? "") || undefined
      : undefined,
    downPayment: mapping.downPayment ? String(getByPath(raw, mapping.downPayment) ?? "") || undefined : undefined,
    emirate: mapping.emirate ? String(getByPath(raw, mapping.emirate) ?? "Dubai") : "Dubai",
    city: mapping.city ? String(getByPath(raw, mapping.city) ?? "Dubai") : "Dubai",
    community: mapping.community ? String(getByPath(raw, mapping.community) ?? "") || undefined : undefined,
    locationText: mapping.locationText ? String(getByPath(raw, mapping.locationText) ?? "") || undefined : undefined,
    description: mapping.description ? String(getByPath(raw, mapping.description) ?? "") || undefined : undefined,
    coverImage: mapping.coverImage ? String(getByPath(raw, mapping.coverImage) ?? "") || gallery?.[0] : gallery?.[0],
    gallery,
    brochures,
    floorPlans,
    unitTypes,
    paymentPlans,
    developerName: mapping.developerName ? String(getByPath(raw, mapping.developerName) ?? "") || undefined : undefined,
    developerExternalId: mapping.developerExternalId
      ? String(getByPath(raw, mapping.developerExternalId) ?? "") || undefined
      : undefined,
    rawPayload: raw,
  };
}

export class OffPlanProjectSyncService {
  async runSync(opts: {
    syncType: SyncType;
    triggeredById?: number;
    triggerSource: "manual" | "scheduled" | "single";
    targetExternalId?: string;
  }) {
    const integration = await prisma.apiIntegration.upsert({
      where: { type: IntegrationType.propertyaster_offplan },
      update: {},
      create: {
        type: IntegrationType.propertyaster_offplan,
        name: "PropertyAster — Off-Plan Projects",
        isConfigured: false,
        isEnabled: false,
      },
    });

    const syncLog = await prisma.syncLog.create({
      data: {
        integrationId: integration.id,
        syncType: opts.syncType,
        status: SyncRunStatus.running,
        triggeredById: opts.triggeredById ?? null,
        triggerSource: opts.triggerSource,
        targetExternalId: opts.targetExternalId,
      },
    });

    const endpoints = integration.endpointsConfig as PropertyAsterEndpointsConfig | null;
    const mapping = integration.fieldMappingConfig as Record<string, string> | null;

    if (!integration.baseUrl || !endpoints?.listPath || !mapping?.externalId || !mapping?.name) {
      const msg =
        "Off-Plan PropertyAster integration is not yet configured with verified API docs, base URL, endpoints, and field mappings.";
      const finished = await prisma.syncLog.update({
        where: { id: syncLog.id },
        data: {
          status: SyncRunStatus.failed,
          errorSummary: msg,
          finishedAt: new Date(),
        },
      });
      await prisma.apiIntegration.update({
        where: { id: integration.id },
        data: { lastSyncAt: new Date(), lastSyncStatus: SyncRunStatus.failed, lastSyncMessage: msg },
      });
      return finished;
    }

    const headers = buildAuthHeaders(integration);
    const seenExternalIds = new Set<string>();
    let fetched = 0;
    let created = 0;
    let updated = 0;
    let skipped = 0;
    let failed = 0;
    let removed = 0;

    try {
      const items: Record<string, unknown>[] = [];
      if (opts.syncType === "single" && opts.targetExternalId && endpoints.detailPathTemplate) {
        const detailPath = endpoints.detailPathTemplate.replace("{externalId}", encodeURIComponent(opts.targetExternalId));
        const res = await fetchWithRetry<Record<string, unknown>>(`${integration.baseUrl}${detailPath}`, headers);
        const item = (endpoints.itemsPath ? getByPath(res, endpoints.itemsPath) : res) as Record<string, unknown>;
        if (item) items.push(item);
      } else {
        const pageParam = endpoints.pageParam ?? "page";
        const limitParam = endpoints.limitParam ?? "limit";
        let page = 1;
        let totalPages = 1;
        do {
          const url = new URL(`${integration.baseUrl}${endpoints.listPath}`);
          url.searchParams.set(pageParam, String(page));
          url.searchParams.set(limitParam, "50");
          const res = await fetchWithRetry<Record<string, unknown>>(url.toString(), headers);
          const list = (endpoints.itemsPath ? getByPath(res, endpoints.itemsPath) : res) as unknown;
          if (Array.isArray(list)) {
            items.push(...(list as Record<string, unknown>[]));
          }
          if (endpoints.totalPagesPath) {
            totalPages = Number(getByPath(res, endpoints.totalPagesPath) ?? 1) || 1;
          } else {
            totalPages = 1;
          }
          page += 1;
        } while (page <= totalPages && page <= 100);
      }

      fetched = items.length;

      for (const raw of items) {
        try {
          const mapped = mapOffPlanItem(raw, mapping);
          if (!mapped) {
            skipped += 1;
            continue;
          }
          seenExternalIds.add(mapped.externalId);

          let developerId: number | undefined;
          if (mapped.developerName) {
            const devSlug = toSlug(mapped.developerName);
            const dev = await prisma.developer.upsert({
              where: mapped.developerExternalId
                ? { externalId: mapped.developerExternalId }
                : { slug: devSlug },
              update: { lastSyncedAt: new Date(), syncStatus: SyncStatus.synced },
              create: {
                externalId: mapped.developerExternalId ?? null,
                source: "propertyaster",
                name: mapped.developerName,
                slug: devSlug,
                syncStatus: SyncStatus.synced,
                lastSyncedAt: new Date(),
              },
            });
            developerId = dev.id;
          }

          const existing = await prisma.offPlanProject.findUnique({
            where: { externalId: mapped.externalId },
          });

          const baseData: Record<string, unknown> = {
            referenceNo: mapped.referenceNo,
            name: mapped.name,
            constructionStatus: mapped.constructionStatus,
            handoverDate: mapped.handoverDate,
            startingPrice: mapped.startingPrice,
            currency: mapped.currency ?? "AED",
            paymentPlanSummary: mapped.paymentPlanSummary,
            downPayment: mapped.downPayment,
            emirate: mapped.emirate,
            city: mapped.city,
            community: mapped.community,
            locationText: mapped.locationText,
            description: mapped.description,
            coverImage: mapped.coverImage,
            gallery: mapped.gallery,
            brochures: mapped.brochures,
            floorPlans: mapped.floorPlans,
            unitTypes: mapped.unitTypes,
            paymentPlans: mapped.paymentPlans,
            developerId,
            rawPayload: mapped.rawPayload,
            syncStatus: SyncStatus.synced,
            lastSyncedAt: new Date(),
          };

          if (existing) {
            const safeUpdate = stripProtectedFields(baseData, existing.lockedFields);
            await prisma.offPlanProject.update({
              where: { id: existing.id },
              data: safeUpdate as any,
            });
            updated += 1;
          } else {
            await prisma.offPlanProject.create({
              data: {
                externalId: mapped.externalId,
                source: "propertyaster",
                slug: `${toSlug(mapped.name)}-${toSlug(mapped.externalId)}`.slice(0, 210),
                name: mapped.name,
                ...(stripProtectedFields(baseData, []) as any),
              },
            });
            created += 1;
          }
        } catch (err) {
          failed += 1;
          console.error("[sync:offplan] Item failed:", err);
        }
      }

      if (opts.syncType === "full" && seenExternalIds.size > 0) {
        const res = await prisma.offPlanProject.updateMany({
          where: {
            source: "propertyaster",
            externalId: { notIn: Array.from(seenExternalIds) },
            isActive: true,
            deletedAt: null,
          },
          data: { projectStatus: "unavailable", isActive: false, syncStatus: SyncStatus.removed },
        });
        removed = res.count;
      }

      const finalStatus = failed > 0 ? SyncRunStatus.partial : SyncRunStatus.success;
      const summary = `Fetched ${fetched}, created ${created}, updated ${updated}, skipped ${skipped}, removed ${removed}, failed ${failed}.`;

      const finished = await prisma.syncLog.update({
        where: { id: syncLog.id },
        data: {
          status: finalStatus,
          recordsFetched: fetched,
          recordsCreated: created,
          recordsUpdated: updated,
          recordsSkipped: skipped,
          recordsRemoved: removed,
          recordsFailed: failed,
          details: { summary },
          finishedAt: new Date(),
        },
      });
      await prisma.apiIntegration.update({
        where: { id: integration.id },
        data: { lastSyncAt: new Date(), lastSyncStatus: finalStatus, lastSyncMessage: summary },
      });
      return finished;
    } catch (err) {
      const message = err instanceof Error ? err.message : "Off-plan sync failed";
      const finished = await prisma.syncLog.update({
        where: { id: syncLog.id },
        data: {
          status: SyncRunStatus.failed,
          recordsFetched: fetched,
          recordsCreated: created,
          recordsUpdated: updated,
          recordsSkipped: skipped,
          recordsRemoved: removed,
          recordsFailed: failed,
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
}

export const offPlanProjectSyncService = new OffPlanProjectSyncService();
