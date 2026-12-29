import { SyncType } from "@prisma/client";
import { offPlanV2SyncService } from "./offplanV2.service";

export class OffPlanProjectSyncService {
  async runSync(opts: {
    syncType: SyncType;
    triggeredById?: number;
    triggerSource: "manual" | "scheduled" | "single";
    targetExternalId?: string;
  }) {
    if (opts.syncType === "single" && opts.targetExternalId) {
      return offPlanV2SyncService.syncProjectDetail(opts.targetExternalId, {
        triggeredById: opts.triggeredById,
      });
    }
    const triggerSource = opts.triggerSource === "scheduled" ? "scheduled" : "manual";
    const result = await offPlanV2SyncService.syncAll({
      triggerSource,
      triggeredById: opts.triggeredById,
    });
    return result.projects;
  }
}

export const offPlanProjectSyncService = new OffPlanProjectSyncService();
