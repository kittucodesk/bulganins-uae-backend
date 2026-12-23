import type { ApiIntegration } from "@prisma/client";
import { decryptSecret } from "../../utils/crypto";

export interface HttpClientOptions {
  retries?: number;
  retryDelayMs?: number;
  timeoutMs?: number;
}

export function buildAuthHeaders(integration: ApiIntegration): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: "application/json",
    "Content-Type": "application/json",
  };

  if (integration.customHeadersEnc) {
    try {
      const parsed = JSON.parse(decryptSecret(integration.customHeadersEnc)) as Record<string, string>;
      Object.assign(headers, parsed);
    } catch {
      // Ignore invalid custom headers JSON
    }
  }

  if (integration.apiKeyEncrypted) {
    const apiKey = decryptSecret(integration.apiKeyEncrypted);
    const apiSecret = integration.apiSecretEncrypted ? decryptSecret(integration.apiSecretEncrypted) : "";

    switch (integration.authMethod) {
      case "api_key_header":
        headers["X-API-Key"] = apiKey;
        break;
      case "basic":
        headers["Authorization"] = `Basic ${Buffer.from(`${apiKey}:${apiSecret}`).toString("base64")}`;
        break;
      case "bearer":
      default:
        headers["Authorization"] = `Bearer ${apiKey}`;
        break;
    }
  }

  return headers;
}

export async function fetchWithRetry<T = unknown>(
  url: string,
  headers: Record<string, string>,
  opts: HttpClientOptions = {}
): Promise<T> {
  const retries = opts.retries ?? 3;
  const retryDelayMs = opts.retryDelayMs ?? 1200;
  const timeoutMs = opts.timeoutMs ?? 20000;

  let lastError: unknown;
  for (let attempt = 1; attempt <= retries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(url, { method: "GET", headers, signal: controller.signal });
      clearTimeout(timer);

      if (response.status === 429 || response.status >= 500) {
        throw new Error(`Upstream API returned HTTP ${response.status}`);
      }
      if (!response.ok) {
        const text = await response.text().catch(() => "");
        throw new Error(`PropertyAster HTTP ${response.status}: ${text.slice(0, 300)}`);
      }
      return (await response.json()) as T;
    } catch (err) {
      clearTimeout(timer);
      lastError = err;
      if (attempt < retries) {
        await new Promise((resolve) => setTimeout(resolve, retryDelayMs * attempt));
      }
    }
  }

  throw lastError instanceof Error ? lastError : new Error("PropertyAster request failed");
}
