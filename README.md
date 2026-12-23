# Bulganins UAE — Backend API & CMS Engine

Production-ready Node.js + Express + TypeScript + Prisma (**MySQL / MariaDB**) backend powering the Bulganins UAE real estate website and CMS.

## Architecture Highlights

- **Strict Separation:** Secondary / Ready properties (`properties`) and Off-Plan projects (`off_plan_projects`) have independent database tables, API endpoints, sync services, and response mappers.
- **PropertyAster Ready (No Assumed Fields):** Both `SecondaryPropertySyncService` and `OffPlanProjectSyncService` read verified endpoint paths and JSON field mappings from `api_integrations` (encrypted credentials via AES-256-GCM). No undocumented fields are guessed.
- **Protected CMS Fields:** `seoTitle`, `seoDescription`, `canonicalUrl`, `ogImage`, `customDescription`, `isFeatured`, `showOnHomepage`, and any admin-configured `lockedFields` are never overwritten during API syncs.
- **RBAC Enforced Server-Side:** 6 seeded roles (`super-admin`, `admin`, `manager`, `content-editor`, `property-manager`, `sales-agent`) with granular `module.action` permission checks on every `/api/admin/*` route.
- **Security:** Helmet, CORS allowlist, rate limiting (general / auth / enquiries), bcrypt password hashing, JWT access + hashed refresh sessions, Zod request validation, safe file upload filtering, duplicate enquiry guard, and audit logging.

## Quick Start

```bash
cd bulganins-uae-backend
cp .env.example .env
# Edit .env with your MySQL DATABASE_URL, JWT secrets, and 64-hex ENCRYPTION_KEY

npm install
npm run prisma:generate
npm run prisma:push       # or: npm run prisma:migrate
npm run prisma:seed       # seeds 6 roles, permissions, super admin, integration slots, settings
npm run dev               # http://localhost:5000/api/health
```

## Build & Production

```bash
npm run typecheck
npm run build
npm start
```

## API Surface

### Health & Auth
- `GET  /api/health`
- `POST /api/auth/login`
- `POST /api/auth/refresh`
- `POST /api/auth/logout`
- `GET  /api/auth/me`
- `POST /api/auth/change-password`
- `POST /api/auth/forgot-password`
- `POST /api/auth/reset-password`

### Public Frontend APIs (`/api/public/*`)
- `GET  /api/public/properties` & `/api/public/properties/:slug` (`purpose=sale|rent`, `type`, `area`, `developer`, `minBeds`, `minPrice`, `maxPrice`, `search`, `sort`, `page`, `limit`)
- `GET  /api/public/off-plan` & `/api/public/off-plan/:slug`
- `GET  /api/public/developers` & `/api/public/developers/:slug`
- `GET  /api/public/areas` & `/api/public/areas/:slug`
- `GET  /api/public/agents`
- `GET  /api/public/team`
- `GET  /api/public/blogs` & `/api/public/blogs/:slug`
- `GET  /api/public/pages/:slug`
- `GET  /api/public/homepage`
- `GET  /api/public/navigation`
- `GET  /api/public/settings`
- `GET  /api/public/services`, `/careers`, `/testimonials`, `/faqs`
- `POST /api/public/enquiries` (rate-limited, duplicate-guarded, SMTP notification)
- `POST /api/public/newsletter`
- `GET  /api/public/seo/sitemap`

### Admin CMS APIs (`/api/admin/*` — JWT + RBAC required)
- `GET  /api/admin/dashboard`
- `CRUD /api/admin/properties` + `POST /api/admin/properties/:id/sync`
- `CRUD /api/admin/offplan` + `POST /api/admin/offplan/:id/sync`
- `CRUD /api/admin/developers`
- `CRUD /api/admin/areas`
- `CRUD /api/admin/agents`
- `CRUD /api/admin/team`
- `CRUD /api/admin/blogs` + `GET /api/admin/blogs/categories/all`
- `CRUD /api/admin/pages`
- `GET/PUT /api/admin/homepage`
- `CRUD /api/admin/navigation`
- `GET/PUT /api/admin/enquiries`, `POST /:id/notes`, `GET /export/csv`, `GET /newsletter/subscribers`
- `GET/POST/DELETE /api/admin/media` (`/upload` multipart)
- `GET/POST/PUT /api/admin/users` + `GET /roles/all`
- `GET/PUT /api/admin/integrations/:type` (`propertyaster_secondary` | `propertyaster_offplan`)
- `POST /api/admin/sync/secondary`, `POST /api/admin/sync/offplan`, `GET /api/admin/sync/logs`
- `GET  /api/admin/audit-logs`
- `CRUD /api/admin/services`, `/careers`, `/testimonials`, `/faqs`, `/settings`

## Activating PropertyAster Integration

Once you receive official PropertyAster API documentation:
1. Update each integration independently via `PUT /api/admin/integrations/propertyaster_secondary` and `PUT /api/admin/integrations/propertyaster_offplan` with:
   - `baseUrl`
   - `apiKey` (encrypted before storage)
   - `authMethod` (`bearer`, `api_key_header`, `basic`, or `custom`)
   - `endpointsConfig` (`listPath`, `detailPathTemplate`, `pageParam`, `limitParam`, `itemsPath`, `totalPagesPath`)
   - `fieldMappingConfig` (verified dot-paths mapping PropertyAster JSON keys to internal fields)
   - `syncCron` and `isEnabled: true`
2. Trigger an initial sync via `POST /api/admin/sync/secondary` and `POST /api/admin/sync/offplan`.
3. Inspect results in `GET /api/admin/sync/logs`.
