import { IntegrationType, SyncRunStatus, SyncStatus, SyncType } from "@prisma/client";
import { prisma } from "../../config/prisma";
import { toSlug } from "../../utils/slug";
import { buildAuthHeaders, fetchWithRetry } from "./httpClient";
import {
  getByPath,
  stripProtectedFields,
  type PropertyAsterEndpointsConfig,
  type SecondaryMappedProperty,
} from "./types";

/**
 * Independent mapper driven strictly by verified fieldMappingConfig
 * stored in api_integrations (populated once PropertyAster API docs are supplied).
 * Never assumes undocumented PropertyAster field names.
 */
function mapSecondaryItem(raw: Record<string, unknown>, mapping: Record<string, string>): SecondaryMappedProperty | null {
  const externalIdVal = getByPath(raw, mapping.externalId);
  const titleVal = getByPath(raw, mapping.title);
  if (externalIdVal === undefined || externalIdVal === null || !titleVal) {
    return null;
  }

  const rawPurpose = String(getByPath(raw, mapping.purpose) ?? "sale").toLowerCase();
  const purpose: "sale" | "rent" = rawPurpose.includes("rent") || rawPurpose.includes("lease") ? "rent" : "sale";

  const priceNum = Number(getByPath(raw, mapping.price) ?? 0);
  const galleryRaw = getByPath(raw, mapping.gallery);
  const gallery = Array.isArray(galleryRaw)
    ? galleryRaw.filter((g): g is string => typeof g === "string")
    : undefined;

  return {
    externalId: String(externalIdVal),
    referenceNo: mapping.referenceNo ? String(getByPath(raw, mapping.referenceNo) ?? "") || undefined : undefined,
    title: String(titleVal),
    purpose,
    typeLabel: mapping.typeLabel ? String(getByPath(raw, mapping.typeLabel) ?? "") || undefined : undefined,
    price: Number.isFinite(priceNum) ? priceNum : 0,
    currency: mapping.currency ? String(getByPath(raw, mapping.currency) ?? "AED") : "AED",
    bedrooms: mapping.bedrooms ? Number(getByPath(raw, mapping.bedrooms) ?? 0) || 0 : undefined,
    bathrooms: mapping.bathrooms ? Number(getByPath(raw, mapping.bathrooms) ?? 0) || 0 : undefined,
    areaSqft: mapping.areaSqft ? Number(getByPath(raw, mapping.areaSqft) ?? 0) || undefined : undefined,
    furnishing: mapping.furnishing ? String(getByPath(raw, mapping.furnishing) ?? "") || undefined : undefined,
    emirate: mapping.emirate ? String(getByPath(raw, mapping.emirate) ?? "Dubai") : "Dubai",
    city: mapping.city ? String(getByPath(raw, mapping.city) ?? "Dubai") : "Dubai",
    community: mapping.community ? String(getByPath(raw, mapping.community) ?? "") || undefined : undefined,
    buildingName: mapping.buildingName ? String(getByPath(raw, mapping.buildingName) ?? "") || undefined : undefined,
    locationText: mapping.locationText ? String(getByPath(raw, mapping.locationText) ?? "") || undefined : undefined,
    description: mapping.description ? String(getByPath(raw, mapping.description) ?? "") || undefined : undefined,
    coverImage: mapping.coverImage ? String(getByPath(raw, mapping.coverImage) ?? "") || gallery?.[0] : gallery?.[0],
    gallery,
    developerName: mapping.developerName ? String(getByPath(raw, mapping.developerName) ?? "") || undefined : undefined,
    developerExternalId: mapping.developerExternalId
      ? String(getByPath(raw, mapping.developerExternalId) ?? "") || undefined
      : undefined,
    agentName: mapping.agentName ? String(getByPath(raw, mapping.agentName) ?? "") || undefined : undefined,
    agentExternalId: mapping.agentExternalId
      ? String(getByPath(raw, mapping.agentExternalId) ?? "") || undefined
      : undefined,
    agentEmail: mapping.agentEmail ? String(getByPath(raw, mapping.agentEmail) ?? "") || undefined : undefined,
    agentPhone: mapping.agentPhone ? String(getByPath(raw, mapping.agentPhone) ?? "") || undefined : undefined,
    rawPayload: raw,
  };
}

export class SecondaryPropertySyncService {
  async runSync(opts: {
    syncType: SyncType;
    triggeredById?: number;
    triggerSource: "manual" | "scheduled" | "single";
    targetExternalId?: string;
  }) {
    const integration = await prisma.apiIntegration.upsert({
      where: { type: IntegrationType.propertyaster_secondary },
      update: {},
      create: {
        type: IntegrationType.propertyaster_secondary,
        name: "PropertyAster — Secondary / Ready Properties",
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

    if (!integration.baseUrl || !endpoints?.listPath || !mapping?.externalId || !mapping?.title) {
      const msg =
        "Secondary PropertyAster integration is not yet configured with verified API docs, base URL, endpoints, and field mappings.";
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
          const mapped = mapSecondaryItem(raw, mapping);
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

          let agentId: number | undefined;
          if (mapped.agentName) {
            const agentSlug = toSlug(`${mapped.agentName}-${mapped.agentExternalId ?? "pa"}`);
            const agent = await prisma.agent.upsert({
              where: mapped.agentExternalId ? { externalId: mapped.agentExternalId } : { slug: agentSlug },
              update: { lastSyncedAt: new Date() },
              create: {
                externalId: mapped.agentExternalId ?? null,
                source: "propertyaster",
                name: mapped.agentName,
                slug: agentSlug,
                email: mapped.agentEmail ?? null,
                phone: mapped.agentPhone ?? null,
                lastSyncedAt: new Date(),
              },
            });
            agentId = agent.id;
          }

          const existing = await prisma.property.findUnique({
            where: { externalId: mapped.externalId },
          });

          const baseData: Record<string, unknown> = {
            referenceNo: mapped.referenceNo,
            title: mapped.title,
            purpose: mapped.purpose,
            typeLabel: mapped.typeLabel,
            price: mapped.price,
            currency: mapped.currency ?? "AED",
            bedrooms: mapped.bedrooms,
            bathrooms: mapped.bathrooms,
            areaSqft: mapped.areaSqft,
            furnishing: mapped.furnishing,
            emirate: mapped.emirate,
            city: mapped.city,
            community: mapped.community,
            buildingName: mapped.buildingName,
            locationText: mapped.locationText,
            description: mapped.description,
            coverImage: mapped.coverImage,
            gallery: mapped.gallery,
            developerId,
            agentId,
            rawPayload: mapped.rawPayload,
            syncStatus: SyncStatus.synced,
            lastSyncedAt: new Date(),
          };

          if (existing) {
            const safeUpdate = stripProtectedFields(baseData, existing.lockedFields);
            await prisma.property.update({
              where: { id: existing.id },
              data: safeUpdate as any,
            });
            updated += 1;
          } else {
            await prisma.property.create({
              data: {
                externalId: mapped.externalId,
                source: "propertyaster",
                slug: `${toSlug(mapped.title)}-${toSlug(mapped.externalId)}`.slice(0, 210),
                title: mapped.title,
                purpose: mapped.purpose,
                price: mapped.price,
                ...(stripProtectedFields(baseData, []) as any),
              },
            });
            created += 1;
          }
        } catch (err) {
          failed += 1;
          console.error("[sync:secondary] Item failed:", err);
        }
      }

      if (opts.syncType === "full" && seenExternalIds.size > 0) {
        const res = await prisma.property.updateMany({
          where: {
            source: "propertyaster",
            externalId: { notIn: Array.from(seenExternalIds) },
            status: "active",
            deletedAt: null,
          },
          data: { status: "unavailable", syncStatus: SyncStatus.removed },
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
      const message = err instanceof Error ? err.message : "Secondary sync failed";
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

export const secondaryPropertySyncService = new SecondaryPropertySyncService();
