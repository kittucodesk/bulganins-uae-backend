-- CreateTable
CREATE TABLE `roles` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `name` VARCHAR(80) NOT NULL,
    `slug` VARCHAR(80) NOT NULL,
    `description` VARCHAR(255) NULL,
    `isSystem` BOOLEAN NOT NULL DEFAULT false,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `roles_name_key`(`name`),
    UNIQUE INDEX `roles_slug_key`(`slug`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `permissions` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `module` VARCHAR(60) NOT NULL,
    `action` VARCHAR(40) NOT NULL,
    `key` VARCHAR(110) NOT NULL,
    `description` VARCHAR(255) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `permissions_key_key`(`key`),
    INDEX `permissions_module_idx`(`module`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `role_permissions` (
    `roleId` INTEGER NOT NULL,
    `permissionId` INTEGER NOT NULL,
    `assignedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    PRIMARY KEY (`roleId`, `permissionId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `users` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `name` VARCHAR(150) NOT NULL,
    `email` VARCHAR(190) NOT NULL,
    `passwordHash` VARCHAR(255) NOT NULL,
    `phone` VARCHAR(40) NULL,
    `avatar` VARCHAR(500) NULL,
    `roleId` INTEGER NOT NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `lastLoginAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    `deletedAt` DATETIME(3) NULL,

    UNIQUE INDEX `users_email_key`(`email`),
    INDEX `users_roleId_idx`(`roleId`),
    INDEX `users_isActive_idx`(`isActive`),
    INDEX `users_deletedAt_idx`(`deletedAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `sessions` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `userId` INTEGER NOT NULL,
    `refreshTokenHash` VARCHAR(255) NOT NULL,
    `userAgent` VARCHAR(500) NULL,
    `ipAddress` VARCHAR(64) NULL,
    `expiresAt` DATETIME(3) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `sessions_userId_idx`(`userId`),
    INDEX `sessions_expiresAt_idx`(`expiresAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `password_reset_tokens` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `userId` INTEGER NOT NULL,
    `tokenHash` VARCHAR(255) NOT NULL,
    `expiresAt` DATETIME(3) NOT NULL,
    `usedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `password_reset_tokens_tokenHash_key`(`tokenHash`),
    INDEX `password_reset_tokens_userId_idx`(`userId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `activity_logs` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `userId` INTEGER NULL,
    `action` VARCHAR(80) NOT NULL,
    `module` VARCHAR(60) NOT NULL,
    `entityType` VARCHAR(80) NULL,
    `entityId` VARCHAR(80) NULL,
    `summary` VARCHAR(500) NULL,
    `metadata` JSON NULL,
    `ipAddress` VARCHAR(64) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `activity_logs_userId_idx`(`userId`),
    INDEX `activity_logs_module_idx`(`module`),
    INDEX `activity_logs_createdAt_idx`(`createdAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `property_types` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `name` VARCHAR(100) NOT NULL,
    `slug` VARCHAR(100) NOT NULL,
    `description` VARCHAR(255) NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `property_types_name_key`(`name`),
    UNIQUE INDEX `property_types_slug_key`(`slug`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `amenities` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `name` VARCHAR(120) NOT NULL,
    `slug` VARCHAR(120) NOT NULL,
    `category` VARCHAR(80) NULL,
    `icon` VARCHAR(80) NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `amenities_name_key`(`name`),
    UNIQUE INDEX `amenities_slug_key`(`slug`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `developers` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `externalId` VARCHAR(120) NULL,
    `genieMapId` INTEGER NULL,
    `source` ENUM('manual', 'propertyaster') NOT NULL DEFAULT 'manual',
    `name` VARCHAR(180) NOT NULL,
    `slug` VARCHAR(190) NOT NULL,
    `tier` VARCHAR(100) NULL,
    `logo` VARCHAR(500) NULL,
    `logoText` VARCHAR(10) NULL,
    `description` LONGTEXT NULL,
    `specialty` TEXT NULL,
    `images` JSON NULL,
    `website` VARCHAR(500) NULL,
    `address` VARCHAR(500) NULL,
    `contactName` VARCHAR(160) NULL,
    `contactEmail` VARCHAR(190) NULL,
    `contactPhone` VARCHAR(60) NULL,
    `startingPrice` VARCHAR(80) NULL,
    `activeLaunches` INTEGER NOT NULL DEFAULT 0,
    `projectsCountLabel` VARCHAR(100) NULL,
    `established` VARCHAR(40) NULL,
    `headquarters` VARCHAR(180) NULL,
    `isFeatured` BOOLEAN NOT NULL DEFAULT false,
    `isPublished` BOOLEAN NOT NULL DEFAULT true,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,
    `seoTitle` VARCHAR(255) NULL,
    `seoDescription` VARCHAR(500) NULL,
    `canonicalUrl` VARCHAR(500) NULL,
    `ogImage` VARCHAR(500) NULL,
    `rawPayload` JSON NULL,
    `lockedFields` JSON NULL,
    `syncStatus` ENUM('never', 'synced', 'pending', 'failed', 'removed') NOT NULL DEFAULT 'never',
    `lastSyncedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    `deletedAt` DATETIME(3) NULL,

    UNIQUE INDEX `developers_externalId_key`(`externalId`),
    UNIQUE INDEX `developers_genieMapId_key`(`genieMapId`),
    UNIQUE INDEX `developers_slug_key`(`slug`),
    INDEX `developers_isFeatured_idx`(`isFeatured`),
    INDEX `developers_isPublished_idx`(`isPublished`),
    INDEX `developers_source_idx`(`source`),
    INDEX `developers_deletedAt_idx`(`deletedAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `areas` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `externalId` VARCHAR(120) NULL,
    `genieMapId` INTEGER NULL,
    `source` ENUM('manual', 'propertyaster') NOT NULL DEFAULT 'manual',
    `name` VARCHAR(180) NOT NULL,
    `slug` VARCHAR(190) NOT NULL,
    `city` VARCHAR(100) NOT NULL DEFAULT 'Dubai',
    `emirate` VARCHAR(100) NOT NULL DEFAULT 'Dubai',
    `costLevel` INTEGER NULL,
    `description` LONGTEXT NULL,
    `shortDesc` VARCHAR(500) NULL,
    `bannerImage` VARCHAR(500) NULL,
    `gallery` JSON NULL,
    `latitude` DECIMAL(10, 7) NULL,
    `longitude` DECIMAL(10, 7) NULL,
    `avgPrice` VARCHAR(100) NULL,
    `avgRent` VARCHAR(100) NULL,
    `avgYield` VARCHAR(40) NULL,
    `startingPrice` VARCHAR(100) NULL,
    `lifestyle` JSON NULL,
    `propertyTypes` JSON NULL,
    `landmarks` JSON NULL,
    `listingCount` INTEGER NOT NULL DEFAULT 0,
    `isFeatured` BOOLEAN NOT NULL DEFAULT false,
    `status` ENUM('draft', 'published', 'scheduled', 'archived') NOT NULL DEFAULT 'published',
    `sortOrder` INTEGER NOT NULL DEFAULT 0,
    `seoTitle` VARCHAR(255) NULL,
    `seoDescription` VARCHAR(500) NULL,
    `canonicalUrl` VARCHAR(500) NULL,
    `ogImage` VARCHAR(500) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    `deletedAt` DATETIME(3) NULL,

    UNIQUE INDEX `areas_externalId_key`(`externalId`),
    UNIQUE INDEX `areas_genieMapId_key`(`genieMapId`),
    UNIQUE INDEX `areas_slug_key`(`slug`),
    INDEX `areas_emirate_idx`(`emirate`),
    INDEX `areas_city_idx`(`city`),
    INDEX `areas_isFeatured_idx`(`isFeatured`),
    INDEX `areas_status_idx`(`status`),
    INDEX `areas_deletedAt_idx`(`deletedAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `agents` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `externalId` VARCHAR(120) NULL,
    `source` ENUM('manual', 'propertyaster') NOT NULL DEFAULT 'manual',
    `name` VARCHAR(160) NOT NULL,
    `slug` VARCHAR(180) NOT NULL,
    `profileImage` VARCHAR(500) NULL,
    `designation` VARCHAR(180) NULL,
    `description` TEXT NULL,
    `email` VARCHAR(190) NULL,
    `phone` VARCHAR(60) NULL,
    `whatsapp` VARCHAR(60) NULL,
    `languages` JSON NULL,
    `reraNumber` VARCHAR(80) NULL,
    `ornNumber` VARCHAR(80) NULL,
    `specialization` VARCHAR(255) NULL,
    `experience` VARCHAR(120) NULL,
    `areasCovered` VARCHAR(255) NULL,
    `socialLinks` JSON NULL,
    `isFeatured` BOOLEAN NOT NULL DEFAULT false,
    `isPublished` BOOLEAN NOT NULL DEFAULT true,
    `displayOrder` INTEGER NOT NULL DEFAULT 0,
    `seoTitle` VARCHAR(255) NULL,
    `seoDescription` VARCHAR(500) NULL,
    `rawPayload` JSON NULL,
    `lockedFields` JSON NULL,
    `lastSyncedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    `deletedAt` DATETIME(3) NULL,

    UNIQUE INDEX `agents_externalId_key`(`externalId`),
    UNIQUE INDEX `agents_slug_key`(`slug`),
    INDEX `agents_isFeatured_idx`(`isFeatured`),
    INDEX `agents_isPublished_idx`(`isPublished`),
    INDEX `agents_displayOrder_idx`(`displayOrder`),
    INDEX `agents_deletedAt_idx`(`deletedAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `team_members` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `name` VARCHAR(160) NOT NULL,
    `slug` VARCHAR(180) NOT NULL,
    `designation` VARCHAR(180) NOT NULL,
    `profileImage` VARCHAR(500) NULL,
    `bio` TEXT NULL,
    `department` VARCHAR(120) NULL,
    `specialization` VARCHAR(255) NULL,
    `experience` VARCHAR(120) NULL,
    `licenseNumber` VARCHAR(80) NULL,
    `languages` JSON NULL,
    `email` VARCHAR(190) NULL,
    `phone` VARCHAR(60) NULL,
    `socialLinks` JSON NULL,
    `displayOrder` INTEGER NOT NULL DEFAULT 0,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    `deletedAt` DATETIME(3) NULL,

    UNIQUE INDEX `team_members_slug_key`(`slug`),
    INDEX `team_members_department_idx`(`department`),
    INDEX `team_members_isActive_idx`(`isActive`),
    INDEX `team_members_displayOrder_idx`(`displayOrder`),
    INDEX `team_members_deletedAt_idx`(`deletedAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `properties` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `externalId` VARCHAR(150) NULL,
    `referenceNo` VARCHAR(100) NULL,
    `source` ENUM('manual', 'propertyaster') NOT NULL DEFAULT 'manual',
    `slug` VARCHAR(220) NOT NULL,
    `title` VARCHAR(255) NOT NULL,
    `purpose` ENUM('sale', 'rent') NOT NULL DEFAULT 'sale',
    `status` ENUM('active', 'inactive', 'draft', 'sold', 'rented', 'unavailable', 'archived') NOT NULL DEFAULT 'active',
    `statusLabel` VARCHAR(120) NULL,
    `statusBadge` VARCHAR(40) NULL,
    `category` VARCHAR(80) NULL,
    `propertyTypeId` INTEGER NULL,
    `typeLabel` VARCHAR(100) NULL,
    `developerId` INTEGER NULL,
    `areaId` INTEGER NULL,
    `agentId` INTEGER NULL,
    `price` DECIMAL(16, 2) NOT NULL,
    `currency` VARCHAR(10) NOT NULL DEFAULT 'AED',
    `pricePeriod` VARCHAR(40) NULL,
    `bedrooms` INTEGER NOT NULL DEFAULT 0,
    `bathrooms` INTEGER NOT NULL DEFAULT 0,
    `areaSqft` DECIMAL(12, 2) NULL,
    `furnishing` VARCHAR(60) NULL,
    `completionStatus` VARCHAR(80) NULL,
    `expectedYield` VARCHAR(40) NULL,
    `paymentPlan` VARCHAR(150) NULL,
    `emirate` VARCHAR(80) NOT NULL DEFAULT 'Dubai',
    `city` VARCHAR(100) NOT NULL DEFAULT 'Dubai',
    `community` VARCHAR(160) NULL,
    `subCommunity` VARCHAR(160) NULL,
    `buildingName` VARCHAR(180) NULL,
    `locationText` VARCHAR(255) NULL,
    `latitude` DECIMAL(10, 7) NULL,
    `longitude` DECIMAL(10, 7) NULL,
    `description` LONGTEXT NULL,
    `customDescription` LONGTEXT NULL,
    `features` JSON NULL,
    `coverImage` VARCHAR(500) NULL,
    `gallery` JSON NULL,
    `floorPlanUrl` VARCHAR(500) NULL,
    `brochureUrl` VARCHAR(500) NULL,
    `videoUrl` VARCHAR(500) NULL,
    `virtualTourUrl` VARCHAR(500) NULL,
    `isWaterfront` BOOLEAN NOT NULL DEFAULT false,
    `isBranded` BOOLEAN NOT NULL DEFAULT false,
    `hasPrivatePool` BOOLEAN NOT NULL DEFAULT false,
    `isFeatured` BOOLEAN NOT NULL DEFAULT false,
    `showOnHomepage` BOOLEAN NOT NULL DEFAULT false,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `seoTitle` VARCHAR(255) NULL,
    `seoDescription` VARCHAR(500) NULL,
    `canonicalUrl` VARCHAR(500) NULL,
    `ogImage` VARCHAR(500) NULL,
    `rawPayload` JSON NULL,
    `lockedFields` JSON NULL,
    `syncStatus` ENUM('never', 'synced', 'pending', 'failed', 'removed') NOT NULL DEFAULT 'never',
    `lastSyncedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    `deletedAt` DATETIME(3) NULL,

    UNIQUE INDEX `properties_externalId_key`(`externalId`),
    UNIQUE INDEX `properties_slug_key`(`slug`),
    INDEX `properties_purpose_idx`(`purpose`),
    INDEX `properties_status_idx`(`status`),
    INDEX `properties_source_idx`(`source`),
    INDEX `properties_developerId_idx`(`developerId`),
    INDEX `properties_areaId_idx`(`areaId`),
    INDEX `properties_agentId_idx`(`agentId`),
    INDEX `properties_propertyTypeId_idx`(`propertyTypeId`),
    INDEX `properties_referenceNo_idx`(`referenceNo`),
    INDEX `properties_bedrooms_idx`(`bedrooms`),
    INDEX `properties_price_idx`(`price`),
    INDEX `properties_isFeatured_idx`(`isFeatured`),
    INDEX `properties_showOnHomepage_idx`(`showOnHomepage`),
    INDEX `properties_isActive_idx`(`isActive`),
    INDEX `properties_deletedAt_idx`(`deletedAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `property_media` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `propertyId` INTEGER NOT NULL,
    `url` VARCHAR(500) NOT NULL,
    `altText` VARCHAR(255) NULL,
    `mediaType` ENUM('image', 'document', 'video', 'other') NOT NULL DEFAULT 'image',
    `sortOrder` INTEGER NOT NULL DEFAULT 0,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `property_media_propertyId_idx`(`propertyId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `property_amenities` (
    `propertyId` INTEGER NOT NULL,
    `amenityId` INTEGER NOT NULL,

    PRIMARY KEY (`propertyId`, `amenityId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `off_plan_projects` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `externalId` VARCHAR(150) NULL,
    `genieMapId` INTEGER NULL,
    `referenceNo` VARCHAR(100) NULL,
    `source` ENUM('manual', 'propertyaster') NOT NULL DEFAULT 'manual',
    `slug` VARCHAR(220) NOT NULL,
    `name` VARCHAR(255) NOT NULL,
    `developerId` INTEGER NULL,
    `areaId` INTEGER NULL,
    `projectStatus` ENUM('launching', 'under_construction', 'ready_soon', 'completed', 'sold_out', 'inactive', 'unavailable') NOT NULL DEFAULT 'launching',
    `constructionStatus` VARCHAR(120) NULL,
    `ownershipType` VARCHAR(60) NULL,
    `serviceCharge` DECIMAL(10, 2) NULL,
    `handoverDate` VARCHAR(80) NULL,
    `completionPercent` INTEGER NULL,
    `startingPrice` DECIMAL(16, 2) NULL,
    `priceTo` DECIMAL(16, 2) NULL,
    `areaFrom` DECIMAL(12, 2) NULL,
    `areaTo` DECIMAL(12, 2) NULL,
    `currency` VARCHAR(10) NOT NULL DEFAULT 'AED',
    `paymentPlanSummary` VARCHAR(180) NULL,
    `downPayment` VARCHAR(120) NULL,
    `expectedYield` VARCHAR(40) NULL,
    `totalFloors` INTEGER NULL,
    `totalUnits` INTEGER NULL,
    `emirate` VARCHAR(80) NOT NULL DEFAULT 'Dubai',
    `city` VARCHAR(100) NOT NULL DEFAULT 'Dubai',
    `community` VARCHAR(160) NULL,
    `locationText` VARCHAR(255) NULL,
    `latitude` DECIMAL(10, 7) NULL,
    `longitude` DECIMAL(10, 7) NULL,
    `description` LONGTEXT NULL,
    `customDescription` LONGTEXT NULL,
    `coverImage` VARCHAR(500) NULL,
    `gallery` JSON NULL,
    `brochures` JSON NULL,
    `floorPlans` JSON NULL,
    `features` JSON NULL,
    `amenities` JSON NULL,
    `finishes` JSON NULL,
    `unitTypes` JSON NULL,
    `unitLayouts` JSON NULL,
    `unitFeatures` JSON NULL,
    `saleTypes` JSON NULL,
    `paymentPlans` JSON NULL,
    `externalOrderBy` INTEGER NULL,
    `companySettings` JSON NULL,
    `isFeatured` BOOLEAN NOT NULL DEFAULT false,
    `showOnHomepage` BOOLEAN NOT NULL DEFAULT false,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `seoTitle` VARCHAR(255) NULL,
    `seoDescription` VARCHAR(500) NULL,
    `canonicalUrl` VARCHAR(500) NULL,
    `ogImage` VARCHAR(500) NULL,
    `rawPayload` JSON NULL,
    `lockedFields` JSON NULL,
    `syncStatus` ENUM('never', 'synced', 'pending', 'failed', 'removed') NOT NULL DEFAULT 'never',
    `lastSyncedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    `deletedAt` DATETIME(3) NULL,

    UNIQUE INDEX `off_plan_projects_externalId_key`(`externalId`),
    UNIQUE INDEX `off_plan_projects_genieMapId_key`(`genieMapId`),
    UNIQUE INDEX `off_plan_projects_slug_key`(`slug`),
    INDEX `off_plan_projects_projectStatus_idx`(`projectStatus`),
    INDEX `off_plan_projects_developerId_idx`(`developerId`),
    INDEX `off_plan_projects_areaId_idx`(`areaId`),
    INDEX `off_plan_projects_source_idx`(`source`),
    INDEX `off_plan_projects_startingPrice_idx`(`startingPrice`),
    INDEX `off_plan_projects_isFeatured_idx`(`isFeatured`),
    INDEX `off_plan_projects_showOnHomepage_idx`(`showOnHomepage`),
    INDEX `off_plan_projects_isActive_idx`(`isActive`),
    INDEX `off_plan_projects_deletedAt_idx`(`deletedAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `project_media` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `projectId` INTEGER NOT NULL,
    `url` VARCHAR(500) NOT NULL,
    `title` VARCHAR(255) NULL,
    `altText` VARCHAR(255) NULL,
    `mediaType` ENUM('image', 'document', 'video', 'other') NOT NULL DEFAULT 'image',
    `sortOrder` INTEGER NOT NULL DEFAULT 0,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `project_media_projectId_idx`(`projectId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `project_units` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `projectId` INTEGER NOT NULL,
    `externalId` VARCHAR(150) NULL,
    `unitType` VARCHAR(120) NOT NULL,
    `bedrooms` INTEGER NULL,
    `bathrooms` INTEGER NULL,
    `areaSqft` DECIMAL(12, 2) NULL,
    `priceFrom` DECIMAL(16, 2) NULL,
    `floorPlanUrl` VARCHAR(500) NULL,
    `availability` VARCHAR(60) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `project_units_projectId_idx`(`projectId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `blog_categories` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `name` VARCHAR(120) NOT NULL,
    `slug` VARCHAR(140) NOT NULL,
    `description` VARCHAR(255) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `blog_categories_name_key`(`name`),
    UNIQUE INDEX `blog_categories_slug_key`(`slug`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `tags` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `name` VARCHAR(100) NOT NULL,
    `slug` VARCHAR(120) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `tags_name_key`(`name`),
    UNIQUE INDEX `tags_slug_key`(`slug`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `blogs` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `title` VARCHAR(255) NOT NULL,
    `slug` VARCHAR(260) NOT NULL,
    `excerpt` TEXT NULL,
    `content` LONGTEXT NOT NULL,
    `featuredImage` VARCHAR(500) NULL,
    `gallery` JSON NULL,
    `categoryId` INTEGER NULL,
    `authorId` INTEGER NULL,
    `authorName` VARCHAR(150) NULL,
    `authorRole` VARCHAR(150) NULL,
    `authorImage` VARCHAR(500) NULL,
    `readTime` VARCHAR(40) NULL,
    `status` ENUM('draft', 'published', 'scheduled', 'archived') NOT NULL DEFAULT 'draft',
    `isFeatured` BOOLEAN NOT NULL DEFAULT false,
    `publishedAt` DATETIME(3) NULL,
    `scheduledAt` DATETIME(3) NULL,
    `relatedBlogIds` JSON NULL,
    `seoTitle` VARCHAR(255) NULL,
    `seoDescription` VARCHAR(500) NULL,
    `canonicalUrl` VARCHAR(500) NULL,
    `ogImage` VARCHAR(500) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    `deletedAt` DATETIME(3) NULL,

    UNIQUE INDEX `blogs_slug_key`(`slug`),
    INDEX `blogs_status_idx`(`status`),
    INDEX `blogs_categoryId_idx`(`categoryId`),
    INDEX `blogs_isFeatured_idx`(`isFeatured`),
    INDEX `blogs_publishedAt_idx`(`publishedAt`),
    INDEX `blogs_deletedAt_idx`(`deletedAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `blog_tags` (
    `blogId` INTEGER NOT NULL,
    `tagId` INTEGER NOT NULL,

    PRIMARY KEY (`blogId`, `tagId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `enquiries` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `fullName` VARCHAR(160) NOT NULL,
    `email` VARCHAR(190) NOT NULL,
    `phone` VARCHAR(60) NOT NULL,
    `whatsapp` VARCHAR(60) NULL,
    `message` TEXT NULL,
    `enquiryType` ENUM('property', 'offplan', 'contact', 'valuation', 'sell', 'agent', 'general', 'golden_visa', 'career') NOT NULL DEFAULT 'general',
    `sourcePage` VARCHAR(255) NULL,
    `referenceText` VARCHAR(255) NULL,
    `metadata` JSON NULL,
    `dedupeHash` VARCHAR(64) NULL,
    `propertyId` INTEGER NULL,
    `offPlanProjectId` INTEGER NULL,
    `agentId` INTEGER NULL,
    `assignedUserId` INTEGER NULL,
    `leadStatus` ENUM('new', 'contacted', 'follow_up', 'qualified', 'converted', 'closed', 'spam') NOT NULL DEFAULT 'new',
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    `deletedAt` DATETIME(3) NULL,

    INDEX `enquiries_leadStatus_idx`(`leadStatus`),
    INDEX `enquiries_enquiryType_idx`(`enquiryType`),
    INDEX `enquiries_agentId_idx`(`agentId`),
    INDEX `enquiries_assignedUserId_idx`(`assignedUserId`),
    INDEX `enquiries_email_idx`(`email`),
    INDEX `enquiries_dedupeHash_idx`(`dedupeHash`),
    INDEX `enquiries_createdAt_idx`(`createdAt`),
    INDEX `enquiries_deletedAt_idx`(`deletedAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `enquiry_notes` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `enquiryId` INTEGER NOT NULL,
    `userId` INTEGER NULL,
    `note` TEXT NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `enquiry_notes_enquiryId_idx`(`enquiryId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `newsletter_subscribers` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `email` VARCHAR(190) NOT NULL,
    `sourcePage` VARCHAR(255) NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `newsletter_subscribers_email_key`(`email`),
    INDEX `newsletter_subscribers_isActive_idx`(`isActive`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `pages` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `title` VARCHAR(200) NOT NULL,
    `slug` VARCHAR(200) NOT NULL,
    `content` LONGTEXT NULL,
    `sections` JSON NULL,
    `heroImage` VARCHAR(500) NULL,
    `status` ENUM('draft', 'published', 'scheduled', 'archived') NOT NULL DEFAULT 'published',
    `seoTitle` VARCHAR(255) NULL,
    `seoDescription` VARCHAR(500) NULL,
    `canonicalUrl` VARCHAR(500) NULL,
    `ogImage` VARCHAR(500) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    `deletedAt` DATETIME(3) NULL,

    UNIQUE INDEX `pages_slug_key`(`slug`),
    INDEX `pages_status_idx`(`status`),
    INDEX `pages_deletedAt_idx`(`deletedAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `homepage_sections` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `key` VARCHAR(100) NOT NULL,
    `title` VARCHAR(180) NOT NULL,
    `content` JSON NOT NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `homepage_sections_key_key`(`key`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `navigation_items` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `location` VARCHAR(40) NOT NULL,
    `label` VARCHAR(120) NOT NULL,
    `href` VARCHAR(500) NOT NULL,
    `tag` VARCHAR(60) NULL,
    `parentId` INTEGER NULL,
    `meta` JSON NULL,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `navigation_items_location_idx`(`location`),
    INDEX `navigation_items_parentId_idx`(`parentId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `media` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `fileName` VARCHAR(255) NOT NULL,
    `originalName` VARCHAR(255) NOT NULL,
    `mimeType` VARCHAR(120) NOT NULL,
    `mediaType` ENUM('image', 'document', 'video', 'other') NOT NULL DEFAULT 'image',
    `sizeBytes` INTEGER NOT NULL,
    `path` VARCHAR(500) NOT NULL,
    `url` VARCHAR(500) NOT NULL,
    `folder` VARCHAR(100) NOT NULL DEFAULT 'general',
    `altText` VARCHAR(255) NULL,
    `uploadedById` INTEGER NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,
    `deletedAt` DATETIME(3) NULL,

    INDEX `media_folder_idx`(`folder`),
    INDEX `media_mediaType_idx`(`mediaType`),
    INDEX `media_deletedAt_idx`(`deletedAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `services` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `slug` VARCHAR(150) NOT NULL,
    `title` VARCHAR(200) NOT NULL,
    `shortDesc` VARCHAR(500) NULL,
    `description` TEXT NULL,
    `features` JSON NULL,
    `icon` VARCHAR(80) NULL,
    `ctaText` VARCHAR(120) NULL,
    `ctaLink` VARCHAR(255) NULL,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `services_slug_key`(`slug`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `career_roles` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `slug` VARCHAR(180) NOT NULL,
    `title` VARCHAR(200) NOT NULL,
    `department` VARCHAR(120) NOT NULL,
    `location` VARCHAR(150) NOT NULL,
    `type` VARCHAR(60) NOT NULL DEFAULT 'Full-Time',
    `experience` VARCHAR(120) NULL,
    `description` TEXT NOT NULL,
    `requirements` JSON NULL,
    `benefits` JSON NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `career_roles_slug_key`(`slug`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `testimonials` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `name` VARCHAR(150) NOT NULL,
    `country` VARCHAR(100) NULL,
    `propertyType` VARCHAR(160) NULL,
    `text` TEXT NOT NULL,
    `rating` INTEGER NOT NULL DEFAULT 5,
    `isFeatured` BOOLEAN NOT NULL DEFAULT true,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `faqs` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `category` VARCHAR(100) NOT NULL DEFAULT 'general',
    `question` VARCHAR(400) NOT NULL,
    `answer` TEXT NOT NULL,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `redirects` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `fromPath` VARCHAR(300) NOT NULL,
    `toPath` VARCHAR(500) NOT NULL,
    `statusCode` INTEGER NOT NULL DEFAULT 301,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `redirects_fromPath_key`(`fromPath`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `email_templates` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `key` VARCHAR(100) NOT NULL,
    `name` VARCHAR(150) NOT NULL,
    `subject` VARCHAR(255) NOT NULL,
    `bodyHtml` LONGTEXT NOT NULL,
    `variables` JSON NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `email_templates_key_key`(`key`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `site_settings` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `key` VARCHAR(120) NOT NULL,
    `group` VARCHAR(60) NOT NULL DEFAULT 'general',
    `value` JSON NOT NULL,
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `site_settings_key_key`(`key`),
    INDEX `site_settings_group_idx`(`group`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `api_integrations` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `type` ENUM('propertyaster_secondary', 'propertyaster_offplan') NOT NULL,
    `name` VARCHAR(150) NOT NULL,
    `baseUrl` VARCHAR(500) NULL,
    `apiKeyEncrypted` TEXT NULL,
    `apiSecretEncrypted` TEXT NULL,
    `customHeadersEnc` TEXT NULL,
    `authMethod` VARCHAR(40) NOT NULL DEFAULT 'bearer',
    `endpointsConfig` JSON NULL,
    `fieldMappingConfig` JSON NULL,
    `isConfigured` BOOLEAN NOT NULL DEFAULT false,
    `isEnabled` BOOLEAN NOT NULL DEFAULT false,
    `syncCron` VARCHAR(60) NOT NULL DEFAULT '0 */4 * * *',
    `lastSyncAt` DATETIME(3) NULL,
    `lastSyncStatus` ENUM('running', 'success', 'partial', 'failed') NULL,
    `lastSyncMessage` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `api_integrations_type_key`(`type`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `sync_logs` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `integrationId` INTEGER NOT NULL,
    `syncType` ENUM('full', 'incremental', 'single') NOT NULL DEFAULT 'full',
    `status` ENUM('running', 'success', 'partial', 'failed') NOT NULL DEFAULT 'running',
    `triggeredById` INTEGER NULL,
    `triggerSource` VARCHAR(40) NOT NULL DEFAULT 'manual',
    `targetExternalId` VARCHAR(150) NULL,
    `recordsFetched` INTEGER NOT NULL DEFAULT 0,
    `recordsCreated` INTEGER NOT NULL DEFAULT 0,
    `recordsUpdated` INTEGER NOT NULL DEFAULT 0,
    `recordsSkipped` INTEGER NOT NULL DEFAULT 0,
    `recordsRemoved` INTEGER NOT NULL DEFAULT 0,
    `recordsFailed` INTEGER NOT NULL DEFAULT 0,
    `errorSummary` TEXT NULL,
    `details` JSON NULL,
    `startedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `finishedAt` DATETIME(3) NULL,

    INDEX `sync_logs_integrationId_idx`(`integrationId`),
    INDEX `sync_logs_status_idx`(`status`),
    INDEX `sync_logs_startedAt_idx`(`startedAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `off_plan_masters` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `type` VARCHAR(40) NOT NULL,
    `externalId` VARCHAR(120) NOT NULL,
    `genieMapId` INTEGER NULL,
    `name` VARCHAR(255) NOT NULL,
    `code` VARCHAR(120) NULL,
    `parentId` INTEGER NULL,
    `metadata` JSON NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `lastSyncedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `off_plan_masters_type_idx`(`type`),
    INDEX `off_plan_masters_genieMapId_idx`(`genieMapId`),
    UNIQUE INDEX `off_plan_masters_type_externalId_key`(`type`, `externalId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `role_permissions` ADD CONSTRAINT `role_permissions_roleId_fkey` FOREIGN KEY (`roleId`) REFERENCES `roles`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `role_permissions` ADD CONSTRAINT `role_permissions_permissionId_fkey` FOREIGN KEY (`permissionId`) REFERENCES `permissions`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `users` ADD CONSTRAINT `users_roleId_fkey` FOREIGN KEY (`roleId`) REFERENCES `roles`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `sessions` ADD CONSTRAINT `sessions_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `password_reset_tokens` ADD CONSTRAINT `password_reset_tokens_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `activity_logs` ADD CONSTRAINT `activity_logs_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `properties` ADD CONSTRAINT `properties_propertyTypeId_fkey` FOREIGN KEY (`propertyTypeId`) REFERENCES `property_types`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `properties` ADD CONSTRAINT `properties_developerId_fkey` FOREIGN KEY (`developerId`) REFERENCES `developers`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `properties` ADD CONSTRAINT `properties_areaId_fkey` FOREIGN KEY (`areaId`) REFERENCES `areas`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `properties` ADD CONSTRAINT `properties_agentId_fkey` FOREIGN KEY (`agentId`) REFERENCES `agents`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `property_media` ADD CONSTRAINT `property_media_propertyId_fkey` FOREIGN KEY (`propertyId`) REFERENCES `properties`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `property_amenities` ADD CONSTRAINT `property_amenities_propertyId_fkey` FOREIGN KEY (`propertyId`) REFERENCES `properties`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `property_amenities` ADD CONSTRAINT `property_amenities_amenityId_fkey` FOREIGN KEY (`amenityId`) REFERENCES `amenities`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `off_plan_projects` ADD CONSTRAINT `off_plan_projects_developerId_fkey` FOREIGN KEY (`developerId`) REFERENCES `developers`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `off_plan_projects` ADD CONSTRAINT `off_plan_projects_areaId_fkey` FOREIGN KEY (`areaId`) REFERENCES `areas`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `project_media` ADD CONSTRAINT `project_media_projectId_fkey` FOREIGN KEY (`projectId`) REFERENCES `off_plan_projects`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `project_units` ADD CONSTRAINT `project_units_projectId_fkey` FOREIGN KEY (`projectId`) REFERENCES `off_plan_projects`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `blogs` ADD CONSTRAINT `blogs_categoryId_fkey` FOREIGN KEY (`categoryId`) REFERENCES `blog_categories`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `blogs` ADD CONSTRAINT `blogs_authorId_fkey` FOREIGN KEY (`authorId`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `blog_tags` ADD CONSTRAINT `blog_tags_blogId_fkey` FOREIGN KEY (`blogId`) REFERENCES `blogs`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `blog_tags` ADD CONSTRAINT `blog_tags_tagId_fkey` FOREIGN KEY (`tagId`) REFERENCES `tags`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `enquiries` ADD CONSTRAINT `enquiries_propertyId_fkey` FOREIGN KEY (`propertyId`) REFERENCES `properties`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `enquiries` ADD CONSTRAINT `enquiries_offPlanProjectId_fkey` FOREIGN KEY (`offPlanProjectId`) REFERENCES `off_plan_projects`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `enquiries` ADD CONSTRAINT `enquiries_agentId_fkey` FOREIGN KEY (`agentId`) REFERENCES `agents`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `enquiries` ADD CONSTRAINT `enquiries_assignedUserId_fkey` FOREIGN KEY (`assignedUserId`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `enquiry_notes` ADD CONSTRAINT `enquiry_notes_enquiryId_fkey` FOREIGN KEY (`enquiryId`) REFERENCES `enquiries`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `enquiry_notes` ADD CONSTRAINT `enquiry_notes_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `navigation_items` ADD CONSTRAINT `navigation_items_parentId_fkey` FOREIGN KEY (`parentId`) REFERENCES `navigation_items`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `sync_logs` ADD CONSTRAINT `sync_logs_integrationId_fkey` FOREIGN KEY (`integrationId`) REFERENCES `api_integrations`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `sync_logs` ADD CONSTRAINT `sync_logs_triggeredById_fkey` FOREIGN KEY (`triggeredById`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;


-- Bulganins UAE CMS Seed Data (Roles, Permissions, Super Admin, Integrations, Settings)
SET NAMES utf8mb4;

-- 1. Roles
INSERT INTO `roles` (`id`, `name`, `slug`, `description`, `isSystem`, `createdAt`, `updatedAt`) VALUES (1, 'Super Admin', 'super-admin', 'Full unrestricted system access', 1, NOW(3), NOW(3)) ON DUPLICATE KEY UPDATE `name`=VALUES(`name`), `description`=VALUES(`description`);
INSERT INTO `roles` (`id`, `name`, `slug`, `description`, `isSystem`, `createdAt`, `updatedAt`) VALUES (2, 'Admin', 'admin', 'Manage all operational CMS modules', 1, NOW(3), NOW(3)) ON DUPLICATE KEY UPDATE `name`=VALUES(`name`), `description`=VALUES(`description`);
INSERT INTO `roles` (`id`, `name`, `slug`, `description`, `isSystem`, `createdAt`, `updatedAt`) VALUES (3, 'Manager', 'manager', 'Manage assigned operational areas and leads', 1, NOW(3), NOW(3)) ON DUPLICATE KEY UPDATE `name`=VALUES(`name`), `description`=VALUES(`description`);
INSERT INTO `roles` (`id`, `name`, `slug`, `description`, `isSystem`, `createdAt`, `updatedAt`) VALUES (4, 'Content Editor', 'content-editor', 'Manage blogs, pages, homepage, and media', 1, NOW(3), NOW(3)) ON DUPLICATE KEY UPDATE `name`=VALUES(`name`), `description`=VALUES(`description`);
INSERT INTO `roles` (`id`, `name`, `slug`, `description`, `isSystem`, `createdAt`, `updatedAt`) VALUES (5, 'Property Manager', 'property-manager', 'Manage properties, off-plan, developers, areas, and agents', 1, NOW(3), NOW(3)) ON DUPLICATE KEY UPDATE `name`=VALUES(`name`), `description`=VALUES(`description`);
INSERT INTO `roles` (`id`, `name`, `slug`, `description`, `isSystem`, `createdAt`, `updatedAt`) VALUES (6, 'Sales/Agent User', 'sales-agent', 'Access assigned enquiries and view listings', 1, NOW(3), NOW(3)) ON DUPLICATE KEY UPDATE `name`=VALUES(`name`), `description`=VALUES(`description`);

-- 2. Permissions
INSERT INTO `permissions` (`id`, `module`, `action`, `key`, `description`, `createdAt`) VALUES (1, 'dashboard', 'view', 'dashboard.view', 'view access for dashboard', NOW(3)) ON DUPLICATE KEY UPDATE `description`=VALUES(`description`);
INSERT INTO `permissions` (`id`, `module`, `action`, `key`, `description`, `createdAt`) VALUES (2, 'properties', 'view', 'properties.view', 'view access for properties', NOW(3)) ON DUPLICATE KEY UPDATE `description`=VALUES(`description`);
INSERT INTO `permissions` (`id`, `module`, `action`, `key`, `description`, `createdAt`) VALUES (3, 'properties', 'create', 'properties.create', 'create access for properties', NOW(3)) ON DUPLICATE KEY UPDATE `description`=VALUES(`description`);
INSERT INTO `permissions` (`id`, `module`, `action`, `key`, `description`, `createdAt`) VALUES (4, 'properties', 'edit', 'properties.edit', 'edit access for properties', NOW(3)) ON DUPLICATE KEY UPDATE `description`=VALUES(`description`);
INSERT INTO `permissions` (`id`, `module`, `action`, `key`, `description`, `createdAt`) VALUES (5, 'properties', 'delete', 'properties.delete', 'delete access for properties', NOW(3)) ON DUPLICATE KEY UPDATE `description`=VALUES(`description`);
INSERT INTO `permissions` (`id`, `module`, `action`, `key`, `description`, `createdAt`) VALUES (6, 'properties', 'publish', 'properties.publish', 'publish access for properties', NOW(3)) ON DUPLICATE KEY UPDATE `description`=VALUES(`description`);
INSERT INTO `permissions` (`id`, `module`, `action`, `key`, `description`, `createdAt`) VALUES (7, 'offplan', 'view', 'offplan.view', 'view access for offplan', NOW(3)) ON DUPLICATE KEY UPDATE `description`=VALUES(`description`);
INSERT INTO `permissions` (`id`, `module`, `action`, `key`, `description`, `createdAt`) VALUES (8, 'offplan', 'create', 'offplan.create', 'create access for offplan', NOW(3)) ON DUPLICATE KEY UPDATE `description`=VALUES(`description`);
INSERT INTO `permissions` (`id`, `module`, `action`, `key`, `description`, `createdAt`) VALUES (9, 'offplan', 'edit', 'offplan.edit', 'edit access for offplan', NOW(3)) ON DUPLICATE KEY UPDATE `description`=VALUES(`description`);
INSERT INTO `permissions` (`id`, `module`, `action`, `key`, `description`, `createdAt`) VALUES (10, 'offplan', 'delete', 'offplan.delete', 'delete access for offplan', NOW(3)) ON DUPLICATE KEY UPDATE `description`=VALUES(`description`);
INSERT INTO `permissions` (`id`, `module`, `action`, `key`, `description`, `createdAt`) VALUES (11, 'offplan', 'publish', 'offplan.publish', 'publish access for offplan', NOW(3)) ON DUPLICATE KEY UPDATE `description`=VALUES(`description`);
INSERT INTO `permissions` (`id`, `module`, `action`, `key`, `description`, `createdAt`) VALUES (12, 'developers', 'view', 'developers.view', 'view access for developers', NOW(3)) ON DUPLICATE KEY UPDATE `description`=VALUES(`description`);
INSERT INTO `permissions` (`id`, `module`, `action`, `key`, `description`, `createdAt`) VALUES (13, 'developers', 'create', 'developers.create', 'create access for developers', NOW(3)) ON DUPLICATE KEY UPDATE `description`=VALUES(`description`);
INSERT INTO `permissions` (`id`, `module`, `action`, `key`, `description`, `createdAt`) VALUES (14, 'developers', 'edit', 'developers.edit', 'edit access for developers', NOW(3)) ON DUPLICATE KEY UPDATE `description`=VALUES(`description`);
INSERT INTO `permissions` (`id`, `module`, `action`, `key`, `description`, `createdAt`) VALUES (15, 'developers', 'delete', 'developers.delete', 'delete access for developers', NOW(3)) ON DUPLICATE KEY UPDATE `description`=VALUES(`description`);
INSERT INTO `permissions` (`id`, `module`, `action`, `key`, `description`, `createdAt`) VALUES (16, 'areas', 'view', 'areas.view', 'view access for areas', NOW(3)) ON DUPLICATE KEY UPDATE `description`=VALUES(`description`);
INSERT INTO `permissions` (`id`, `module`, `action`, `key`, `description`, `createdAt`) VALUES (17, 'areas', 'create', 'areas.create', 'create access for areas', NOW(3)) ON DUPLICATE KEY UPDATE `description`=VALUES(`description`);
INSERT INTO `permissions` (`id`, `module`, `action`, `key`, `description`, `createdAt`) VALUES (18, 'areas', 'edit', 'areas.edit', 'edit access for areas', NOW(3)) ON DUPLICATE KEY UPDATE `description`=VALUES(`description`);
INSERT INTO `permissions` (`id`, `module`, `action`, `key`, `description`, `createdAt`) VALUES (19, 'areas', 'delete', 'areas.delete', 'delete access for areas', NOW(3)) ON DUPLICATE KEY UPDATE `description`=VALUES(`description`);
INSERT INTO `permissions` (`id`, `module`, `action`, `key`, `description`, `createdAt`) VALUES (20, 'agents', 'view', 'agents.view', 'view access for agents', NOW(3)) ON DUPLICATE KEY UPDATE `description`=VALUES(`description`);
INSERT INTO `permissions` (`id`, `module`, `action`, `key`, `description`, `createdAt`) VALUES (21, 'agents', 'create', 'agents.create', 'create access for agents', NOW(3)) ON DUPLICATE KEY UPDATE `description`=VALUES(`description`);
INSERT INTO `permissions` (`id`, `module`, `action`, `key`, `description`, `createdAt`) VALUES (22, 'agents', 'edit', 'agents.edit', 'edit access for agents', NOW(3)) ON DUPLICATE KEY UPDATE `description`=VALUES(`description`);
INSERT INTO `permissions` (`id`, `module`, `action`, `key`, `description`, `createdAt`) VALUES (23, 'agents', 'delete', 'agents.delete', 'delete access for agents', NOW(3)) ON DUPLICATE KEY UPDATE `description`=VALUES(`description`);
INSERT INTO `permissions` (`id`, `module`, `action`, `key`, `description`, `createdAt`) VALUES (24, 'team', 'view', 'team.view', 'view access for team', NOW(3)) ON DUPLICATE KEY UPDATE `description`=VALUES(`description`);
INSERT INTO `permissions` (`id`, `module`, `action`, `key`, `description`, `createdAt`) VALUES (25, 'team', 'create', 'team.create', 'create access for team', NOW(3)) ON DUPLICATE KEY UPDATE `description`=VALUES(`description`);
INSERT INTO `permissions` (`id`, `module`, `action`, `key`, `description`, `createdAt`) VALUES (26, 'team', 'edit', 'team.edit', 'edit access for team', NOW(3)) ON DUPLICATE KEY UPDATE `description`=VALUES(`description`);
INSERT INTO `permissions` (`id`, `module`, `action`, `key`, `description`, `createdAt`) VALUES (27, 'team', 'delete', 'team.delete', 'delete access for team', NOW(3)) ON DUPLICATE KEY UPDATE `description`=VALUES(`description`);
INSERT INTO `permissions` (`id`, `module`, `action`, `key`, `description`, `createdAt`) VALUES (28, 'blogs', 'view', 'blogs.view', 'view access for blogs', NOW(3)) ON DUPLICATE KEY UPDATE `description`=VALUES(`description`);
INSERT INTO `permissions` (`id`, `module`, `action`, `key`, `description`, `createdAt`) VALUES (29, 'blogs', 'create', 'blogs.create', 'create access for blogs', NOW(3)) ON DUPLICATE KEY UPDATE `description`=VALUES(`description`);
INSERT INTO `permissions` (`id`, `module`, `action`, `key`, `description`, `createdAt`) VALUES (30, 'blogs', 'edit', 'blogs.edit', 'edit access for blogs', NOW(3)) ON DUPLICATE KEY UPDATE `description`=VALUES(`description`);
INSERT INTO `permissions` (`id`, `module`, `action`, `key`, `description`, `createdAt`) VALUES (31, 'blogs', 'delete', 'blogs.delete', 'delete access for blogs', NOW(3)) ON DUPLICATE KEY UPDATE `description`=VALUES(`description`);
INSERT INTO `permissions` (`id`, `module`, `action`, `key`, `description`, `createdAt`) VALUES (32, 'blogs', 'publish', 'blogs.publish', 'publish access for blogs', NOW(3)) ON DUPLICATE KEY UPDATE `description`=VALUES(`description`);
INSERT INTO `permissions` (`id`, `module`, `action`, `key`, `description`, `createdAt`) VALUES (33, 'enquiries', 'view', 'enquiries.view', 'view access for enquiries', NOW(3)) ON DUPLICATE KEY UPDATE `description`=VALUES(`description`);
INSERT INTO `permissions` (`id`, `module`, `action`, `key`, `description`, `createdAt`) VALUES (34, 'enquiries', 'edit', 'enquiries.edit', 'edit access for enquiries', NOW(3)) ON DUPLICATE KEY UPDATE `description`=VALUES(`description`);
INSERT INTO `permissions` (`id`, `module`, `action`, `key`, `description`, `createdAt`) VALUES (35, 'enquiries', 'delete', 'enquiries.delete', 'delete access for enquiries', NOW(3)) ON DUPLICATE KEY UPDATE `description`=VALUES(`description`);
INSERT INTO `permissions` (`id`, `module`, `action`, `key`, `description`, `createdAt`) VALUES (36, 'enquiries', 'export', 'enquiries.export', 'export access for enquiries', NOW(3)) ON DUPLICATE KEY UPDATE `description`=VALUES(`description`);
INSERT INTO `permissions` (`id`, `module`, `action`, `key`, `description`, `createdAt`) VALUES (37, 'pages', 'view', 'pages.view', 'view access for pages', NOW(3)) ON DUPLICATE KEY UPDATE `description`=VALUES(`description`);
INSERT INTO `permissions` (`id`, `module`, `action`, `key`, `description`, `createdAt`) VALUES (38, 'pages', 'create', 'pages.create', 'create access for pages', NOW(3)) ON DUPLICATE KEY UPDATE `description`=VALUES(`description`);
INSERT INTO `permissions` (`id`, `module`, `action`, `key`, `description`, `createdAt`) VALUES (39, 'pages', 'edit', 'pages.edit', 'edit access for pages', NOW(3)) ON DUPLICATE KEY UPDATE `description`=VALUES(`description`);
INSERT INTO `permissions` (`id`, `module`, `action`, `key`, `description`, `createdAt`) VALUES (40, 'pages', 'delete', 'pages.delete', 'delete access for pages', NOW(3)) ON DUPLICATE KEY UPDATE `description`=VALUES(`description`);
INSERT INTO `permissions` (`id`, `module`, `action`, `key`, `description`, `createdAt`) VALUES (41, 'media', 'view', 'media.view', 'view access for media', NOW(3)) ON DUPLICATE KEY UPDATE `description`=VALUES(`description`);
INSERT INTO `permissions` (`id`, `module`, `action`, `key`, `description`, `createdAt`) VALUES (42, 'media', 'create', 'media.create', 'create access for media', NOW(3)) ON DUPLICATE KEY UPDATE `description`=VALUES(`description`);
INSERT INTO `permissions` (`id`, `module`, `action`, `key`, `description`, `createdAt`) VALUES (43, 'media', 'delete', 'media.delete', 'delete access for media', NOW(3)) ON DUPLICATE KEY UPDATE `description`=VALUES(`description`);
INSERT INTO `permissions` (`id`, `module`, `action`, `key`, `description`, `createdAt`) VALUES (44, 'users', 'view', 'users.view', 'view access for users', NOW(3)) ON DUPLICATE KEY UPDATE `description`=VALUES(`description`);
INSERT INTO `permissions` (`id`, `module`, `action`, `key`, `description`, `createdAt`) VALUES (45, 'users', 'create', 'users.create', 'create access for users', NOW(3)) ON DUPLICATE KEY UPDATE `description`=VALUES(`description`);
INSERT INTO `permissions` (`id`, `module`, `action`, `key`, `description`, `createdAt`) VALUES (46, 'users', 'edit', 'users.edit', 'edit access for users', NOW(3)) ON DUPLICATE KEY UPDATE `description`=VALUES(`description`);
INSERT INTO `permissions` (`id`, `module`, `action`, `key`, `description`, `createdAt`) VALUES (47, 'users', 'delete', 'users.delete', 'delete access for users', NOW(3)) ON DUPLICATE KEY UPDATE `description`=VALUES(`description`);
INSERT INTO `permissions` (`id`, `module`, `action`, `key`, `description`, `createdAt`) VALUES (48, 'settings', 'view', 'settings.view', 'view access for settings', NOW(3)) ON DUPLICATE KEY UPDATE `description`=VALUES(`description`);
INSERT INTO `permissions` (`id`, `module`, `action`, `key`, `description`, `createdAt`) VALUES (49, 'settings', 'edit', 'settings.edit', 'edit access for settings', NOW(3)) ON DUPLICATE KEY UPDATE `description`=VALUES(`description`);
INSERT INTO `permissions` (`id`, `module`, `action`, `key`, `description`, `createdAt`) VALUES (50, 'integrations', 'view', 'integrations.view', 'view access for integrations', NOW(3)) ON DUPLICATE KEY UPDATE `description`=VALUES(`description`);
INSERT INTO `permissions` (`id`, `module`, `action`, `key`, `description`, `createdAt`) VALUES (51, 'integrations', 'manage', 'integrations.manage', 'manage access for integrations', NOW(3)) ON DUPLICATE KEY UPDATE `description`=VALUES(`description`);
INSERT INTO `permissions` (`id`, `module`, `action`, `key`, `description`, `createdAt`) VALUES (52, 'sync', 'view', 'sync.view', 'view access for sync', NOW(3)) ON DUPLICATE KEY UPDATE `description`=VALUES(`description`);
INSERT INTO `permissions` (`id`, `module`, `action`, `key`, `description`, `createdAt`) VALUES (53, 'sync', 'manage', 'sync.manage', 'manage access for sync', NOW(3)) ON DUPLICATE KEY UPDATE `description`=VALUES(`description`);
INSERT INTO `permissions` (`id`, `module`, `action`, `key`, `description`, `createdAt`) VALUES (54, 'audit', 'view', 'audit.view', 'view access for audit', NOW(3)) ON DUPLICATE KEY UPDATE `description`=VALUES(`description`);

-- 3. Role Permissions
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (1, 1, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (1, 2, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (1, 3, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (1, 4, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (1, 5, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (1, 6, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (1, 7, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (1, 8, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (1, 9, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (1, 10, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (1, 11, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (1, 12, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (1, 13, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (1, 14, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (1, 15, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (1, 16, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (1, 17, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (1, 18, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (1, 19, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (1, 20, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (1, 21, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (1, 22, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (1, 23, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (1, 24, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (1, 25, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (1, 26, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (1, 27, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (1, 28, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (1, 29, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (1, 30, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (1, 31, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (1, 32, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (1, 33, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (1, 34, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (1, 35, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (1, 36, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (1, 37, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (1, 38, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (1, 39, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (1, 40, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (1, 41, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (1, 42, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (1, 43, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (1, 44, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (1, 45, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (1, 46, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (1, 47, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (1, 48, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (1, 49, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (1, 50, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (1, 51, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (1, 52, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (1, 53, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (1, 54, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (2, 1, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (2, 2, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (2, 3, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (2, 4, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (2, 5, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (2, 6, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (2, 7, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (2, 8, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (2, 9, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (2, 10, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (2, 11, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (2, 12, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (2, 13, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (2, 14, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (2, 15, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (2, 16, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (2, 17, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (2, 18, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (2, 19, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (2, 20, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (2, 21, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (2, 22, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (2, 23, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (2, 24, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (2, 25, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (2, 26, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (2, 27, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (2, 28, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (2, 29, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (2, 30, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (2, 31, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (2, 32, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (2, 33, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (2, 34, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (2, 35, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (2, 36, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (2, 37, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (2, 38, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (2, 39, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (2, 40, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (2, 41, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (2, 42, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (2, 43, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (2, 44, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (2, 45, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (2, 46, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (2, 47, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (2, 48, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (2, 49, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (2, 50, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (2, 51, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (2, 52, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (2, 53, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (2, 54, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (3, 1, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (3, 2, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (3, 3, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (3, 4, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (3, 5, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (3, 6, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (3, 7, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (3, 8, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (3, 9, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (3, 10, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (3, 11, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (3, 12, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (3, 13, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (3, 14, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (3, 15, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (3, 16, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (3, 17, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (3, 18, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (3, 19, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (3, 20, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (3, 21, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (3, 22, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (3, 23, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (3, 24, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (3, 25, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (3, 26, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (3, 27, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (3, 28, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (3, 29, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (3, 30, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (3, 31, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (3, 32, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (3, 33, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (3, 34, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (3, 35, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (3, 36, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (3, 37, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (3, 38, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (3, 39, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (3, 40, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (3, 41, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (3, 42, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (3, 43, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (3, 48, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (3, 49, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (3, 52, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (3, 53, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (4, 1, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (4, 12, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (4, 13, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (4, 14, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (4, 15, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (4, 16, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (4, 17, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (4, 18, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (4, 19, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (4, 28, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (4, 29, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (4, 30, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (4, 31, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (4, 32, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (4, 37, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (4, 38, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (4, 39, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (4, 40, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (4, 41, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (4, 42, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (4, 43, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (5, 1, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (5, 2, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (5, 3, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (5, 4, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (5, 5, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (5, 6, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (5, 7, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (5, 8, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (5, 9, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (5, 10, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (5, 11, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (5, 12, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (5, 13, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (5, 14, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (5, 15, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (5, 16, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (5, 17, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (5, 18, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (5, 19, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (5, 20, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (5, 21, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (5, 22, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (5, 23, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (5, 41, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (5, 42, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (5, 43, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (5, 52, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (5, 53, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (6, 1, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (6, 2, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (6, 7, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (6, 33, NOW(3));
INSERT IGNORE INTO `role_permissions` (`roleId`, `permissionId`, `assignedAt`) VALUES (6, 34, NOW(3));

-- 4. Super Admin User (Email: admin@bulganins.ae | Password: Bulganins@2026)
INSERT INTO `users` (`name`, `email`, `passwordHash`, `roleId`, `isActive`, `createdAt`, `updatedAt`) VALUES ('Super Administrator', 'admin@bulganins.ae', '$2b$12$X4cabiOmFxk1XWvz9woTYuRGUahIuibIB3E9cJG4xF4Xc9U.m0xKa', 1, 1, NOW(3), NOW(3)) ON DUPLICATE KEY UPDATE `roleId`=1, `isActive`=1, `passwordHash`='$2b$12$X4cabiOmFxk1XWvz9woTYuRGUahIuibIB3E9cJG4xF4Xc9U.m0xKa';

-- 5. PropertyAster API Integration Slots
INSERT INTO `api_integrations` (`type`, `name`, `syncCron`, `isConfigured`, `isEnabled`, `createdAt`, `updatedAt`) VALUES ('propertyaster_secondary', 'PropertyAster — Secondary / Ready Properties', '0 */4 * * *', 0, 0, NOW(3), NOW(3)) ON DUPLICATE KEY UPDATE `name`=VALUES(`name`);
INSERT INTO `api_integrations` (`type`, `name`, `baseUrl`, `authMethod`, `endpointsConfig`, `syncCron`, `isConfigured`, `isEnabled`, `createdAt`, `updatedAt`) VALUES ('propertyaster_offplan', 'PropertyAster — Off-Plan Projects (v2)', 'https://gulf.propertyaster.com/api/v2', 'bearer', '{"projects":"/offplan/public/projects","projectDetail":"/offplan/public/projects/{id}?includeUnits=true","developers":"/offplan/public/developers","developerDetail":"/offplan/public/developers/{id}","districts":"/offplan/public/districts","districtDetail":"/offplan/public/districts/{id}","emirates":"/offplan/public/emirates","amenities":"/offplan/public/amenities","finishes":"/offplan/public/finishes","unitTypes":"/offplan/public/unit-types","unitLayouts":"/offplan/public/unit-layouts","unitFeatures":"/offplan/public/unit-features","filters":"/offplan/public/filters"}', '0 */6 * * *', 1, 1, NOW(3), NOW(3)) ON DUPLICATE KEY UPDATE `baseUrl`=VALUES(`baseUrl`), `endpointsConfig`=VALUES(`endpointsConfig`);

-- 6. Default Site Settings
INSERT INTO `site_settings` (`key`, `group`, `value`, `updatedAt`) VALUES ('company_name', 'general', '"Bulganins Real Estate"', NOW(3)) ON DUPLICATE KEY UPDATE `group`=VALUES(`group`);
INSERT INTO `site_settings` (`key`, `group`, `value`, `updatedAt`) VALUES ('company_email', 'contact', '"advisory@bulganins.com"', NOW(3)) ON DUPLICATE KEY UPDATE `group`=VALUES(`group`);
INSERT INTO `site_settings` (`key`, `group`, `value`, `updatedAt`) VALUES ('company_phone', 'contact', '"+971 4 800 0100"', NOW(3)) ON DUPLICATE KEY UPDATE `group`=VALUES(`group`);
INSERT INTO `site_settings` (`key`, `group`, `value`, `updatedAt`) VALUES ('company_address', 'contact', '"Level 42, Boulevard Plaza Tower 1, Downtown Dubai, UAE"', NOW(3)) ON DUPLICATE KEY UPDATE `group`=VALUES(`group`);
INSERT INTO `site_settings` (`key`, `group`, `value`, `updatedAt`) VALUES ('orn_number', 'legal', '"ORN: 32184"', NOW(3)) ON DUPLICATE KEY UPDATE `group`=VALUES(`group`);
INSERT INTO `site_settings` (`key`, `group`, `value`, `updatedAt`) VALUES ('ded_number', 'legal', '"DED: 1048291"', NOW(3)) ON DUPLICATE KEY UPDATE `group`=VALUES(`group`);
