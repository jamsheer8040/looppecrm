-- AlterTable
ALTER TABLE `ticket` ADD COLUMN `contractAssetId` VARCHAR(191) NULL;

-- CreateTable
CREATE TABLE `amccontract` (
    `id` VARCHAR(191) NOT NULL,
    `contractNumber` VARCHAR(30) NOT NULL,
    `title` VARCHAR(200) NOT NULL,
    `customerId` VARCHAR(191) NOT NULL,
    `branchId` VARCHAR(191) NOT NULL,
    `coverage` ENUM('COMPREHENSIVE', 'NON_COMPREHENSIVE') NOT NULL DEFAULT 'COMPREHENSIVE',
    `status` ENUM('DRAFT', 'ACTIVE', 'EXPIRED', 'RENEWED', 'CANCELLED') NOT NULL DEFAULT 'DRAFT',
    `startDate` DATE NOT NULL,
    `endDate` DATE NOT NULL,
    `callsAllowed` INTEGER NULL,
    `ppmVisits` INTEGER NOT NULL DEFAULT 0,
    `contractValue` DECIMAL(14, 2) NOT NULL DEFAULT 0,
    `billingPlan` ENUM('ONE_TIME', 'MONTHLY', 'QUARTERLY', 'HALF_YEARLY', 'YEARLY') NOT NULL DEFAULT 'ONE_TIME',
    `extraCallRate` DECIMAL(14, 2) NULL,
    `sla` JSON NULL,
    `coverageHours` JSON NULL,
    `siteAddress` TEXT NULL,
    `siteContactName` VARCHAR(150) NULL,
    `siteContactPhone` VARCHAR(50) NULL,
    `terms` TEXT NULL,
    `notes` TEXT NULL,
    `paymentStatus` VARCHAR(50) NULL,
    `invoiceRef` VARCHAR(100) NULL,
    `ownerId` VARCHAR(191) NOT NULL,
    `defaultEngineerId` VARCHAR(191) NULL,
    `createdById` VARCHAR(191) NOT NULL,
    `renewedFromId` VARCHAR(191) NULL,
    `activatedAt` DATETIME(3) NULL,
    `cancelledAt` DATETIME(3) NULL,
    `usageAlertSentAt` DATETIME(3) NULL,
    `revision` INTEGER NOT NULL DEFAULT 0,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `amccontract_contractNumber_key`(`contractNumber`),
    UNIQUE INDEX `amccontract_renewedFromId_key`(`renewedFromId`),
    INDEX `amccontract_branchId_status_endDate_idx`(`branchId`, `status`, `endDate`),
    INDEX `amccontract_customerId_idx`(`customerId`),
    INDEX `amccontract_ownerId_idx`(`ownerId`),
    INDEX `amccontract_defaultEngineerId_idx`(`defaultEngineerId`),
    INDEX `amccontract_createdById_idx`(`createdById`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `amccontractasset` (
    `id` VARCHAR(191) NOT NULL,
    `contractId` VARCHAR(191) NOT NULL,
    `productId` VARCHAR(191) NULL,
    `salesOrderId` VARCHAR(191) NULL,
    `description` VARCHAR(300) NOT NULL,
    `quantity` INTEGER NOT NULL DEFAULT 1,
    `serialNumber` VARCHAR(100) NULL,
    `location` VARCHAR(200) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `amccontractasset_contractId_idx`(`contractId`),
    INDEX `amccontractasset_productId_idx`(`productId`),
    INDEX `amccontractasset_salesOrderId_idx`(`salesOrderId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `amcschedule` (
    `id` VARCHAR(191) NOT NULL,
    `contractId` VARCHAR(191) NOT NULL,
    `visitNo` INTEGER NOT NULL,
    `dueDate` DATE NOT NULL,
    `ticketId` VARCHAR(191) NULL,
    `doneAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `amcschedule_ticketId_key`(`ticketId`),
    INDEX `amcschedule_dueDate_idx`(`dueDate`),
    UNIQUE INDEX `amcschedule_contractId_visitNo_key`(`contractId`, `visitNo`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `amcusage` (
    `id` VARCHAR(191) NOT NULL,
    `contractId` VARCHAR(191) NOT NULL,
    `ticketId` VARCHAR(191) NOT NULL,
    `kind` VARCHAR(10) NOT NULL,
    `billable` BOOLEAN NOT NULL DEFAULT false,
    `usedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `amcusage_ticketId_key`(`ticketId`),
    INDEX `amcusage_contractId_kind_idx`(`contractId`, `kind`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `amcevent` (
    `id` VARCHAR(191) NOT NULL,
    `contractId` VARCHAR(191) NOT NULL,
    `actorId` VARCHAR(191) NULL,
    `kind` VARCHAR(30) NOT NULL,
    `message` TEXT NOT NULL,
    `dedupeKey` VARCHAR(60) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `amcevent_contractId_createdAt_idx`(`contractId`, `createdAt`),
    INDEX `amcevent_actorId_idx`(`actorId`),
    UNIQUE INDEX `amcevent_contractId_dedupeKey_key`(`contractId`, `dedupeKey`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE INDEX `ticket_contractId_idx` ON `ticket`(`contractId`);

-- CreateIndex
CREATE INDEX `ticket_contractAssetId_idx` ON `ticket`(`contractAssetId`);

-- AddForeignKey
ALTER TABLE `ticket` ADD CONSTRAINT `ticket_contractId_fkey` FOREIGN KEY (`contractId`) REFERENCES `amccontract`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ticket` ADD CONSTRAINT `ticket_contractAssetId_fkey` FOREIGN KEY (`contractAssetId`) REFERENCES `amccontractasset`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `amccontract` ADD CONSTRAINT `amccontract_customerId_fkey` FOREIGN KEY (`customerId`) REFERENCES `customer`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `amccontract` ADD CONSTRAINT `amccontract_branchId_fkey` FOREIGN KEY (`branchId`) REFERENCES `branch`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `amccontract` ADD CONSTRAINT `amccontract_ownerId_fkey` FOREIGN KEY (`ownerId`) REFERENCES `user`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `amccontract` ADD CONSTRAINT `amccontract_defaultEngineerId_fkey` FOREIGN KEY (`defaultEngineerId`) REFERENCES `user`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `amccontract` ADD CONSTRAINT `amccontract_createdById_fkey` FOREIGN KEY (`createdById`) REFERENCES `user`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `amccontract` ADD CONSTRAINT `amccontract_renewedFromId_fkey` FOREIGN KEY (`renewedFromId`) REFERENCES `amccontract`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `amccontractasset` ADD CONSTRAINT `amccontractasset_contractId_fkey` FOREIGN KEY (`contractId`) REFERENCES `amccontract`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `amccontractasset` ADD CONSTRAINT `amccontractasset_productId_fkey` FOREIGN KEY (`productId`) REFERENCES `product`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `amccontractasset` ADD CONSTRAINT `amccontractasset_salesOrderId_fkey` FOREIGN KEY (`salesOrderId`) REFERENCES `salesorder`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `amcschedule` ADD CONSTRAINT `amcschedule_contractId_fkey` FOREIGN KEY (`contractId`) REFERENCES `amccontract`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `amcschedule` ADD CONSTRAINT `amcschedule_ticketId_fkey` FOREIGN KEY (`ticketId`) REFERENCES `ticket`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `amcusage` ADD CONSTRAINT `amcusage_contractId_fkey` FOREIGN KEY (`contractId`) REFERENCES `amccontract`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `amcusage` ADD CONSTRAINT `amcusage_ticketId_fkey` FOREIGN KEY (`ticketId`) REFERENCES `ticket`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `amcevent` ADD CONSTRAINT `amcevent_contractId_fkey` FOREIGN KEY (`contractId`) REFERENCES `amccontract`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `amcevent` ADD CONSTRAINT `amcevent_actorId_fkey` FOREIGN KEY (`actorId`) REFERENCES `user`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

