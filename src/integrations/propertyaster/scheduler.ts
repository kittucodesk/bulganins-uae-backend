import cron, { type ScheduledTask } from "node-cron";
import { IntegrationType, SyncType } from "@prisma/client";
import { prisma } from "../../config/prisma";
import { secondaryPropertySyncService } from "./secondary.service";
import { offPlanProjectSyncService } from "./offplan.service";

const activeJobs = new Map<IntegrationType, ScheduledTask>();

export async function refreshSyncSchedules() {
  for (const [, task] of activeJobs) {
    task.stop();
  }
  activeJobs.clear();

  const integrations = await prisma.apiIntegration.findMany({
    where: { isEnabled: true, isConfigured: true },
  });

  for (const integration of integrations) {
    if (!cron.validate(integration.syncCron)) continue;

    const job = cron.schedule(integration.syncCron, () => {
      if (integration.type === IntegrationType.propertyaster_secondary) {
        void secondaryPropertySyncService.runSync({
          syncType: SyncType.full,
          triggerSource: "scheduled",
        });
      } else if (integration.type === IntegrationType.propertyaster_offplan) {
        void offPlanProjectSyncService.runSync({
          syncType: SyncType.full,
          triggerSource: "scheduled",
        });
      }
    });

    activeJobs.set(integration.type, job);
  }
}
