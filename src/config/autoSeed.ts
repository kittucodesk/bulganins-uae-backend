import bcrypt from "bcryptjs";
import { IntegrationType } from "@prisma/client";
import { env } from "./env";
import { prisma } from "./prisma";
import { encryptSecret } from "../utils/crypto";

const MODULES: Record<string, string[]> = {
  dashboard: ["view"],
  properties: ["view", "create", "edit", "delete", "publish"],
  offplan: ["view", "create", "edit", "delete", "publish"],
  developers: ["view", "create", "edit", "delete"],
  areas: ["view", "create", "edit", "delete"],
  agents: ["view", "create", "edit", "delete"],
  team: ["view", "create", "edit", "delete"],
  blogs: ["view", "create", "edit", "delete", "publish"],
  enquiries: ["view", "edit", "delete", "export"],
  pages: ["view", "create", "edit", "delete"],
  media: ["view", "create", "delete"],
  users: ["view", "create", "edit", "delete"],
  settings: ["view", "edit"],
  integrations: ["view", "manage"],
  sync: ["view", "manage"],
  audit: ["view"],
};

const ROLES = [
  { name: "Super Admin", slug: "super-admin", description: "Full unrestricted system access", isSystem: true },
  { name: "Admin", slug: "admin", description: "Manage all operational CMS modules", isSystem: true },
  { name: "Manager", slug: "manager", description: "Manage assigned operational areas and leads", isSystem: true },
  { name: "Content Editor", slug: "content-editor", description: "Manage blogs, pages, homepage, and media", isSystem: true },
  { name: "Property Manager", slug: "property-manager", description: "Manage properties, off-plan, developers, areas, and agents", isSystem: true },
  { name: "Sales/Agent User", slug: "sales-agent", description: "Access assigned enquiries and view listings", isSystem: true },
];

/**
 * Safe idempotent startup seed for hosting environments without SSH/terminal access.
 * Runs only when roles or users are empty so normal restarts are fast.
 */
export async function runAutoSeedIfNeeded() {
  const [roleCount, userCount] = await Promise.all([prisma.role.count(), prisma.user.count()]);
  if (roleCount > 0 && userCount > 0) {
    return;
  }

  console.log("[auto-seed] Empty database detected — initializing roles, permissions, settings, and admin user...");

  // 1. Permissions
  const allPermissions: { id: number; key: string; module: string }[] = [];
  for (const [module, actions] of Object.entries(MODULES)) {
    for (const action of actions) {
      const key = `${module}.${action}`;
      const perm = await prisma.permission.upsert({
        where: { key },
        update: {},
        create: { key, module, action, description: `${action} access for ${module}` },
      });
      allPermissions.push(perm);
    }
  }

  // 2. Roles & role-permission mappings
  const roleMap = new Map<string, number>();
  for (const r of ROLES) {
    const role = await prisma.role.upsert({
      where: { slug: r.slug },
      update: { name: r.name, description: r.description },
      create: r,
    });
    roleMap.set(role.slug, role.id);

    let grantedKeys: string[] = [];
    if (r.slug === "super-admin" || r.slug === "admin") {
      grantedKeys = allPermissions.map((p) => p.key);
    } else if (r.slug === "manager") {
      grantedKeys = allPermissions
        .filter((p) => !["users", "integrations", "audit"].includes(p.module))
        .map((p) => p.key);
    } else if (r.slug === "content-editor") {
      grantedKeys = allPermissions
        .filter((p) => ["dashboard", "blogs", "pages", "media", "areas", "developers"].includes(p.module))
        .map((p) => p.key);
    } else if (r.slug === "property-manager") {
      grantedKeys = allPermissions
        .filter((p) => ["dashboard", "properties", "offplan", "developers", "areas", "agents", "media", "sync"].includes(p.module))
        .map((p) => p.key);
    } else if (r.slug === "sales-agent") {
      grantedKeys = [
        "dashboard.view",
        "properties.view",
        "offplan.view",
        "enquiries.view",
        "enquiries.edit",
      ];
    }

    for (const key of grantedKeys) {
      const perm = allPermissions.find((p) => p.key === key);
      if (perm) {
        await prisma.rolePermission.upsert({
          where: { roleId_permissionId: { roleId: role.id, permissionId: perm.id } },
          update: {},
          create: { roleId: role.id, permissionId: perm.id },
        });
      }
    }
  }

  // 3. Initial Super Admin User
  if (userCount === 0) {
    const adminEmail = env.SEED_ADMIN_EMAIL.toLowerCase();
    const adminPassword = env.SEED_ADMIN_PASSWORD;
    if (env.NODE_ENV === "production" && adminPassword === "ChangeMe!2026") {
      console.warn(
        "[auto-seed] Skipped creating admin user: set a strong SEED_ADMIN_PASSWORD in your environment variables and restart."
      );
    } else {
      const passwordHash = await bcrypt.hash(adminPassword, 12);
      await prisma.user.upsert({
        where: { email: adminEmail },
        update: {},
        create: {
          name: env.SEED_ADMIN_NAME,
          email: adminEmail,
          passwordHash,
          roleId: roleMap.get("super-admin")!,
          isActive: true,
        },
      });
      console.log(`[auto-seed] Super Admin created: ${adminEmail}`);
    }
  }

  // 4. Separate PropertyAster Integration Slots
  await prisma.apiIntegration.upsert({
    where: { type: IntegrationType.propertyaster_secondary },
    update: {},
    create: {
      type: IntegrationType.propertyaster_secondary,
      name: "PropertyAster — Secondary / Ready Properties",
      syncCron: env.PROPERTYASTER_SYNC_CRON_SECONDARY,
      isConfigured: false,
      isEnabled: false,
    },
  });

  const offplanBaseUrl = env.PROPERTYASTER_OFFPLAN_BASE_URL || "https://gulf.propertyaster.com/api/v2";
  const offplanApiKey = env.PROPERTYASTER_OFFPLAN_API_KEY;
  await prisma.apiIntegration.upsert({
    where: { type: IntegrationType.propertyaster_offplan },
    update: offplanApiKey
      ? {
          baseUrl: offplanBaseUrl,
          apiKeyEncrypted: encryptSecret(offplanApiKey),
          authMethod: "bearer",
          isConfigured: true,
          isEnabled: true,
        }
      : {},
    create: {
      type: IntegrationType.propertyaster_offplan,
      name: "PropertyAster — Off-Plan Projects (v2)",
      baseUrl: offplanBaseUrl,
      apiKeyEncrypted: offplanApiKey ? encryptSecret(offplanApiKey) : null,
      authMethod: "bearer",
      syncCron: env.PROPERTYASTER_SYNC_CRON_OFFPLAN,
      endpointsConfig: {
        projects: "/offplan/public/projects",
        projectDetail: "/offplan/public/projects/{id}?includeUnits=true",
        developers: "/offplan/public/developers",
        developerDetail: "/offplan/public/developers/{id}",
        districts: "/offplan/public/districts",
        districtDetail: "/offplan/public/districts/{id}",
        emirates: "/offplan/public/emirates",
        amenities: "/offplan/public/amenities",
        finishes: "/offplan/public/finishes",
        unitTypes: "/offplan/public/unit-types",
        unitLayouts: "/offplan/public/unit-layouts",
        unitFeatures: "/offplan/public/unit-features",
        filters: "/offplan/public/filters",
      },
      isConfigured: Boolean(offplanApiKey),
      isEnabled: Boolean(offplanApiKey),
    },
  });

  // 5. Core Site Settings
  const defaultSettings = [
    { key: "company_name", group: "general", value: "Bulganins Real Estate" },
    { key: "company_email", group: "contact", value: "advisory@bulganins.com" },
    { key: "company_phone", group: "contact", value: "+971 4 800 0100" },
    { key: "company_address", group: "contact", value: "Level 42, Boulevard Plaza Tower 1, Downtown Dubai, UAE" },
    { key: "orn_number", group: "legal", value: "ORN: 32184" },
    { key: "ded_number", group: "legal", value: "DED: 1048291" },
  ];
  for (const s of defaultSettings) {
    await prisma.siteSetting.upsert({ where: { key: s.key }, update: {}, create: s });
  }

  console.log("[auto-seed] Initialization complete.");
}
