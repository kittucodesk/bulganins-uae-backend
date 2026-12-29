import {
  IntegrationType,
  PropertyListingStatus,
  PropertyPurpose,
  SyncRunStatus,
  SyncStatus,
  SyncType,
} from "@prisma/client";
import { env } from "../../config/env";
import { prisma } from "../../config/prisma";
import { decryptSecret } from "../../utils/crypto";
import { toSlug } from "../../utils/slug";
import { buildAuthHeaders, fetchWithRetry } from "./httpClient";
import {
  getByPath,
  stripProtectedFields,
  type PropertyAsterEndpointsConfig,
  type SecondaryMappedProperty,
} from "./types";

const DEFAULT_BASE_URL = "https://gulf.propertyaster.com/api/v2";

function titleCase(str: string): string {
  return str
    .replace(/[-_]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function parseLocalizedText(val: unknown): string | undefined {
  if (typeof val === "string") return val.trim() || undefined;
  if (val && typeof val === "object") {
    const rec = val as Record<string, unknown>;
    const text = rec.en ?? rec.ar ?? Object.values(rec).find((v) => typeof v === "string");
    return typeof text === "string" && text.trim() ? text.trim() : undefined;
  }
  return undefined;
}

function parseBedroomsOrBathrooms(val: unknown): number {
  if (typeof val === "number" && Number.isFinite(val)) return Math.max(0, Math.round(val));
  const s = String(val ?? "").toLowerCase().trim();
  if (!s || s === "studio" || s === "none" || s === "null") return 0;
  const n = parseInt(s, 10);
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

function parseListingStatus(rawStatus: unknown, isPublished: unknown): {
  status: "active" | "inactive" | "sold" | "rented" | "unavailable";
  isActive: boolean;
} {
  const s = String(rawStatus ?? "").toLowerCase().trim();
  if (s === "sold") return { status: "sold", isActive: true };
  if (s === "rented") return { status: "rented", isActive: true };
  if (isPublished === true || s === "active" || s === "published" || s === "live") {
    return { status: "active", isActive: true };
  }
  return { status: "inactive", isActive: false };
}

function parsePrice(priceObj: unknown): {
  purpose: PropertyPurpose;
  price: number;
  currency: string;
  pricePeriod?: string;
} {
  const p = (priceObj && typeof priceObj === "object" ? priceObj : {}) as Record<string, unknown>;
  const rawType = String(p.type ?? "sale").toLowerCase();
  const purpose: PropertyPurpose =
    rawType.includes("rent") || rawType.includes("lease") ? PropertyPurpose.rent : PropertyPurpose.sale;
  const currency = typeof p.currency === "string" && p.currency.trim() ? p.currency.trim() : "AED";

  const amounts = (p.amounts && typeof p.amounts === "object" ? p.amounts : {}) as Record<string, unknown>;
  let price = 0;
  let pricePeriod: string | undefined;

  if (purpose === PropertyPurpose.rent) {
    if (amounts.yearly !== undefined && Number(amounts.yearly) > 0) {
      price = Number(amounts.yearly);
      pricePeriod = "yearly";
    } else if (amounts.monthly !== undefined && Number(amounts.monthly) > 0) {
      price = Number(amounts.monthly);
      pricePeriod = "monthly";
    } else if (amounts.weekly !== undefined && Number(amounts.weekly) > 0) {
      price = Number(amounts.weekly);
      pricePeriod = "weekly";
    } else if (amounts.daily !== undefined && Number(amounts.daily) > 0) {
      price = Number(amounts.daily);
      pricePeriod = "daily";
    } else if (amounts.rent !== undefined && Number(amounts.rent) > 0) {
      price = Number(amounts.rent);
      pricePeriod = typeof p.period === "string" ? p.period : "yearly";
    }
  } else if (amounts.sale !== undefined && Number(amounts.sale) > 0) {
    price = Number(amounts.sale);
  }

  if (price === 0) {
    const firstNumeric = Object.values(amounts).find((v) => Number.isFinite(Number(v)) && Number(v) > 0);
    if (firstNumeric !== undefined) price = Number(firstNumeric);
  }

  return { purpose, price: Number.isFinite(price) ? price : 0, currency, pricePeriod };
}

/**
 * Maps a PropertyAster v2 `/listings` document into our normalized Secondary Property shape.
 */
function mapV2ListingItem(raw: Record<string, unknown>): (SecondaryMappedProperty & {
  category?: string;
  completionStatus?: string;
  statusBadge?: string;
  statusLabel?: string;
  isActive: boolean;
  features?: string[];
  floorPlanUrl?: string;
  brochureUrl?: string;
  videoUrl?: string;
}) | null {
  const externalIdVal = raw._id ?? raw.id;
  if (!externalIdVal) return null;
  const externalId = String(externalIdVal);

  const referenceNo = typeof raw.reference === "string" && raw.reference.trim() ? raw.reference.trim() : undefined;
  const title = parseLocalizedText(raw.title) ?? (referenceNo ? `Property ${referenceNo}` : undefined);
  if (!title) return null;

  const description = parseLocalizedText(raw.description);
  const { purpose, price, currency, pricePeriod } = parsePrice(raw.price);
  const { status, isActive } = parseListingStatus(raw.status, raw.isPublished);

  const areaObj = (raw.area && typeof raw.area === "object" ? raw.area : {}) as Record<string, unknown>;
  const rawAreaVal = Number(areaObj.value ?? 0);
  const areaUnit = String(areaObj.unit ?? "sqft").toLowerCase();
  const areaSqft =
    Number.isFinite(rawAreaVal) && rawAreaVal > 0
      ? areaUnit === "sqm"
        ? Math.round(rawAreaVal * 10.7639 * 100) / 100
        : rawAreaVal
      : undefined;

  const locObj = (raw.location && typeof raw.location === "object" ? raw.location : {}) as Record<string, unknown>;
  const coords = (locObj.coordinates && typeof locObj.coordinates === "object" ? locObj.coordinates : {}) as Record<
    string,
    unknown
  >;
  const bayutLoc = (raw.bayut_location && typeof raw.bayut_location === "object"
    ? raw.bayut_location
    : {}) as Record<string, unknown>;

  const rawAddress = typeof locObj.address === "string" ? locObj.address.replace(/,\s*$/, "").trim() : "";
  const addressParts = rawAddress
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  const community =
    (typeof bayutLoc.locality === "string" && bayutLoc.locality.trim()) ||
    (addressParts.length >= 2 ? addressParts[1] : addressParts[0]) ||
    undefined;
  const subCommunity =
    (typeof bayutLoc.sub_locality === "string" && bayutLoc.sub_locality.trim()) || undefined;
  const buildingName =
    (typeof bayutLoc.tower_name === "string" && bayutLoc.tower_name.trim()) ||
    (addressParts.length >= 2 ? addressParts[0] : undefined);

  const emirateRaw = typeof raw.uaeEmirate === "string" && raw.uaeEmirate.trim() ? raw.uaeEmirate : "dubai";
  const emirate = titleCase(emirateRaw);
  const city =
    (typeof locObj.city === "string" && locObj.city.trim()) ||
    (typeof bayutLoc.city === "string" && bayutLoc.city.trim()) ||
    emirate;

  const mediaObj = (raw.media && typeof raw.media === "object" ? raw.media : {}) as Record<string, unknown>;
  const mediaImages = Array.isArray(mediaObj.images) ? mediaObj.images : [];
  const legacyImages = Array.isArray(raw.images) ? raw.images : [];

  const gallery: string[] = [];
  let brochureUrl: string | undefined;

  for (const item of mediaImages) {
    if (typeof item === "string" && item.trim()) {
      gallery.push(item.trim());
    } else if (item && typeof item === "object") {
      const rec = item as Record<string, unknown>;
      const orig = (rec.original && typeof rec.original === "object" ? rec.original : {}) as Record<string, unknown>;
      const url =
        (typeof orig.url === "string" && orig.url.trim()) ||
        (typeof rec.url === "string" && rec.url.trim()) ||
        "";
      if (!url) continue;
      if (rec.isBrochure === true) {
        if (!brochureUrl) brochureUrl = url;
      } else {
        gallery.push(url);
      }
    }
  }
  for (const img of legacyImages) {
    if (typeof img === "string" && img.trim() && !gallery.includes(img.trim())) {
      gallery.push(img.trim());
    }
  }

  if (!brochureUrl && Array.isArray(raw.documents) && typeof raw.documents[0] === "string") {
    brochureUrl = raw.documents[0];
  }

  const floorPlanUrl =
    typeof mediaObj.unitLayout === "string" && mediaObj.unitLayout.trim() ? mediaObj.unitLayout.trim() : undefined;
  const videoUrl =
    Array.isArray(raw.videos) && typeof raw.videos[0] === "string" && raw.videos[0].trim()
      ? raw.videos[0].trim()
      : undefined;

  const features = Array.isArray(raw.amenities)
    ? raw.amenities
        .filter((a): a is string => typeof a === "string" && a.trim().length > 0)
        .map((a) => titleCase(a))
    : undefined;

  const rawProjStatus = String(raw.projectStatus ?? "").toLowerCase();
  const completionStatus = rawProjStatus.includes("off_plan")
    ? "Off-Plan"
    : rawProjStatus.includes("completed") || rawProjStatus.includes("ready")
      ? "Ready"
      : undefined;
  const statusBadge = raw.isExclusive === true ? "Exclusive" : completionStatus ?? "Resale";

  const devName =
    typeof raw.developer === "string" && raw.developer.trim()
      ? raw.developer.trim()
      : raw.developer && typeof raw.developer === "object" && "name" in raw.developer
        ? String((raw.developer as Record<string, unknown>).name ?? "").trim() || undefined
        : undefined;

  const agentObj = (raw.agent && typeof raw.agent === "object" ? raw.agent : undefined) as
    | Record<string, unknown>
    | undefined;

  const lat = Number(coords.lat);
  const lng = Number(coords.lng);

  return {
    externalId,
    referenceNo,
    title,
    purpose,
    status,
    statusLabel: typeof raw.status === "string" ? raw.status : undefined,
    statusBadge,
    isActive,
    category: typeof raw.category === "string" ? titleCase(raw.category) : undefined,
    typeLabel: typeof raw.type === "string" && raw.type.trim() ? titleCase(raw.type) : undefined,
    price,
    currency,
    pricePeriod,
    bedrooms: parseBedroomsOrBathrooms(raw.bedrooms),
    bathrooms: parseBedroomsOrBathrooms(raw.bathrooms),
    areaSqft,
    furnishing: typeof raw.furnishingType === "string" && raw.furnishingType.trim() ? raw.furnishingType.trim() : undefined,
    completionStatus,
    emirate,
    city,
    community,
    subCommunity,
    buildingName,
    locationText: rawAddress || community || city,
    latitude: Number.isFinite(lat) && lat !== 0 ? lat : undefined,
    longitude: Number.isFinite(lng) && lng !== 0 ? lng : undefined,
    description,
    features,
    coverImage: gallery[0],
    gallery: gallery.length > 0 ? gallery : undefined,
    floorPlanUrl,
    brochureUrl,
    videoUrl,
    developerName: devName,
    agentName: agentObj && typeof agentObj.name === "string" ? agentObj.name.trim() || undefined : undefined,
    agentExternalId: agentObj && agentObj._id ? String(agentObj._id) : undefined,
    agentEmail: agentObj && typeof agentObj.email === "string" ? agentObj.email.trim() || undefined : undefined,
    rawPayload: raw,
  };
}

/**
 * Fallback custom-mapping mapper when an administrator explicitly provides fieldMappingConfig.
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
    const hasEnvKey = Boolean(env.PROPERTYASTER_SECONDARY_API_KEY);
    const integration = await prisma.apiIntegration.upsert({
      where: { type: IntegrationType.propertyaster_secondary },
      update: {},
      create: {
        type: IntegrationType.propertyaster_secondary,
        name: "PropertyAster — Secondary / Ready Properties (Listings v2)",
        baseUrl: env.PROPERTYASTER_SECONDARY_BASE_URL || DEFAULT_BASE_URL,
        authMethod: "bearer",
        syncCron: env.PROPERTYASTER_SYNC_CRON_SECONDARY,
        isConfigured: hasEnvKey,
        isEnabled: hasEnvKey,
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

    const baseUrl = (
      integration.baseUrl ||
      env.PROPERTYASTER_SECONDARY_BASE_URL ||
      DEFAULT_BASE_URL
    ).replace(/\/+$/, "");

    let apiKey = "";
    if (integration.apiKeyEncrypted) {
      apiKey = decryptSecret(integration.apiKeyEncrypted);
    } else if (env.PROPERTYASTER_SECONDARY_API_KEY) {
      apiKey = env.PROPERTYASTER_SECONDARY_API_KEY;
    }

    if (!apiKey) {
      const msg =
        "Secondary PropertyAster API key is not configured. Add your PropertyAster Listings API Bearer token in Admin → Integrations or set PROPERTYASTER_SECONDARY_API_KEY.";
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
    if (!headers["Authorization"] && !headers["X-API-Key"]) {
      headers["Authorization"] = `Bearer ${apiKey}`;
    }

    const endpoints = integration.endpointsConfig as PropertyAsterEndpointsConfig | null;
    const mapping = integration.fieldMappingConfig as Record<string, string> | null;
    const useCustomMapping = Boolean(mapping?.externalId && mapping?.title);

    const listPath = endpoints?.listPath || "/listings";
    const detailPathTemplate = endpoints?.detailPathTemplate || "/listings/{externalId}";
    const itemsPath = endpoints?.itemsPath || "data";
    const totalPagesPath = endpoints?.totalPagesPath || "pages";

    const seenExternalIds = new Set<string>();
    let fetched = 0;
    let created = 0;
    let updated = 0;
    let skipped = 0;
    let failed = 0;
    let removed = 0;

    try {
      const items: Record<string, unknown>[] = [];
      if (opts.syncType === "single" && opts.targetExternalId) {
        const detailPath = detailPathTemplate.replace("{externalId}", encodeURIComponent(opts.targetExternalId));
        const res = await fetchWithRetry<Record<string, unknown>>(`${baseUrl}${detailPath}`, headers);
        const item = (getByPath(res, itemsPath) ?? res) as Record<string, unknown>;
        if (item && typeof item === "object") items.push(item);
      } else {
        const pageParam = endpoints?.pageParam ?? "page";
        const limitParam = endpoints?.limitParam ?? "limit";
        let page = 1;
        let totalPages = 1;
        do {
          const url = new URL(`${baseUrl}${listPath}`);
          url.searchParams.set(pageParam, String(page));
          url.searchParams.set(limitParam, "50");
          const res = await fetchWithRetry<Record<string, unknown>>(url.toString(), headers);
          const list = getByPath(res, itemsPath) ?? res;
          if (Array.isArray(list)) {
            items.push(...(list as Record<string, unknown>[]));
          }
          totalPages = Number(getByPath(res, totalPagesPath) ?? 1) || 1;
          page += 1;
        } while (page <= totalPages && page <= 100);
      }

      fetched = items.length;

      for (const raw of items) {
        try {
          const mapped = useCustomMapping
            ? mapSecondaryItem(raw, mapping!)
            : mapV2ListingItem(raw);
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
              update: {
                ...(mapped.agentEmail ? { email: mapped.agentEmail } : {}),
                ...(mapped.agentPhone ? { phone: mapped.agentPhone } : {}),
                lastSyncedAt: new Date(),
              },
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

          let areaId: number | undefined;
          if (mapped.community) {
            const areaSlug = toSlug(mapped.community);
            const matchedArea = await prisma.area.findFirst({
              where: {
                OR: [{ slug: areaSlug }, { name: mapped.community }],
                deletedAt: null,
              },
              select: { id: true },
            });
            if (matchedArea) areaId = matchedArea.id;
          }

          const existing = await prisma.property.findUnique({
            where: { externalId: mapped.externalId },
          });

          const v2Extras = mapped as ReturnType<typeof mapV2ListingItem> & {};
          const baseData: Record<string, unknown> = {
            referenceNo: mapped.referenceNo,
            title: mapped.title,
            purpose: mapped.purpose,
            status: mapped.status ?? PropertyListingStatus.active,
            statusLabel: v2Extras.statusLabel,
            statusBadge: v2Extras.statusBadge,
            isActive: v2Extras.isActive ?? true,
            category: v2Extras.category,
            typeLabel: mapped.typeLabel,
            price: mapped.price,
            currency: mapped.currency ?? "AED",
            pricePeriod: mapped.pricePeriod,
            bedrooms: mapped.bedrooms ?? 0,
            bathrooms: mapped.bathrooms ?? 0,
            areaSqft: mapped.areaSqft,
            furnishing: mapped.furnishing,
            completionStatus: v2Extras.completionStatus,
            emirate: mapped.emirate ?? "Dubai",
            city: mapped.city ?? "Dubai",
            community: mapped.community,
            subCommunity: mapped.subCommunity,
            buildingName: mapped.buildingName,
            locationText: mapped.locationText,
            latitude: mapped.latitude,
            longitude: mapped.longitude,
            description: mapped.description,
            features: v2Extras.features,
            coverImage: mapped.coverImage,
            gallery: mapped.gallery,
            floorPlanUrl: v2Extras.floorPlanUrl,
            brochureUrl: v2Extras.brochureUrl,
            videoUrl: v2Extras.videoUrl,
            developerId,
            agentId,
            areaId,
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
        data: {
          baseUrl,
          isConfigured: true,
          isEnabled: true,
          lastSyncAt: new Date(),
          lastSyncStatus: finalStatus,
          lastSyncMessage: summary,
        },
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
