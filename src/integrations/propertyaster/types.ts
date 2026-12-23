export interface PropertyAsterEndpointsConfig {
  listPath: string;
  detailPathTemplate?: string; // e.g. "/properties/{externalId}"
  pageParam?: string;
  limitParam?: string;
  itemsPath?: string; // dot-path to array inside JSON response
  totalPagesPath?: string;
}

export interface SecondaryMappedProperty {
  externalId: string;
  referenceNo?: string;
  title: string;
  purpose: "sale" | "rent";
  status?: "active" | "inactive" | "sold" | "rented" | "unavailable";
  typeLabel?: string;
  price: number;
  currency?: string;
  pricePeriod?: string;
  bedrooms?: number;
  bathrooms?: number;
  areaSqft?: number;
  furnishing?: string;
  emirate?: string;
  city?: string;
  community?: string;
  subCommunity?: string;
  buildingName?: string;
  locationText?: string;
  latitude?: number;
  longitude?: number;
  description?: string;
  coverImage?: string;
  gallery?: string[];
  developerName?: string;
  developerExternalId?: string;
  agentName?: string;
  agentExternalId?: string;
  agentEmail?: string;
  agentPhone?: string;
  rawPayload: unknown;
}

export interface OffPlanMappedProject {
  externalId: string;
  referenceNo?: string;
  name: string;
  projectStatus?: "launching" | "under_construction" | "ready_soon" | "completed" | "sold_out" | "unavailable";
  constructionStatus?: string;
  handoverDate?: string;
  completionPercent?: number;
  startingPrice?: number;
  currency?: string;
  paymentPlanSummary?: string;
  downPayment?: string;
  emirate?: string;
  city?: string;
  community?: string;
  locationText?: string;
  latitude?: number;
  longitude?: number;
  description?: string;
  coverImage?: string;
  gallery?: string[];
  brochures?: string[];
  floorPlans?: string[];
  amenities?: string[];
  unitTypes?: string[];
  paymentPlans?: unknown[];
  developerName?: string;
  developerExternalId?: string;
  rawPayload: unknown;
}

export function getByPath(obj: unknown, path?: string): unknown {
  if (!obj || !path) return undefined;
  return path.split(".").reduce<unknown>((acc, key) => {
    if (acc && typeof acc === "object" && key in (acc as Record<string, unknown>)) {
      return (acc as Record<string, unknown>)[key];
    }
    return undefined;
  }, obj);
}

/**
 * Removes any field explicitly locked by administrators or protected SEO/override fields
 * so API synchronisation never overwrites manually managed CMS content.
 */
export function stripProtectedFields<T extends Record<string, unknown>>(
  incoming: T,
  lockedFields: unknown
): Partial<T> {
  const alwaysProtected = new Set([
    "seoTitle",
    "seoDescription",
    "canonicalUrl",
    "ogImage",
    "customDescription",
    "isFeatured",
    "showOnHomepage",
    "lockedFields",
  ]);
  const locked = Array.isArray(lockedFields)
    ? new Set(lockedFields.filter((f): f is string => typeof f === "string"))
    : new Set<string>();

  const result: Partial<T> = {};
  for (const [key, value] of Object.entries(incoming)) {
    if (value === undefined) continue;
    if (alwaysProtected.has(key) || locked.has(key)) continue;
    result[key as keyof T] = value as T[keyof T];
  }
  return result;
}
