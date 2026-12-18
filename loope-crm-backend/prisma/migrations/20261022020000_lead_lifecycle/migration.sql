-- AlterTable
ALTER TABLE `lead` ADD COLUMN `closureReason` TEXT NULL,
    ADD COLUMN `followUpScheduledAt` DATETIME(3) NULL,
    ADD COLUMN `nextFollowUpDate` DATE NULL,
    ADD COLUMN `revision` INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN `scheduleRevision` INTEGER NOT NULL DEFAULT 0,
    MODIFY `status` ENUM('NEW', 'CONTACTED', 'QUALIFIED', 'FOLLOW_UP', 'LOST', 'ARCHIVED') NOT NULL DEFAULT 'NEW';

-- CreateTable
CREATE TABLE `leadstatushistory` (
    `id` VARCHAR(191) NOT NULL,
    `leadId` VARCHAR(191) NOT NULL,
    `fromStatus` ENUM('NEW', 'CONTACTED', 'QUALIFIED', 'FOLLOW_UP', 'LOST', 'ARCHIVED') NULL,
    `toStatus` ENUM('NEW', 'CONTACTED', 'QUALIFIED', 'FOLLOW_UP', 'LOST', 'ARCHIVED') NOT NULL,
    `actorId` VARCHAR(191) NULL,
    `source` VARCHAR(40) NOT NULL,
    `reason` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `leadstatushistory_leadId_createdAt_idx`(`leadId`, `createdAt`),
    INDEX `leadstatushistory_actorId_idx`(`actorId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `leadfollowup` (
    `id` VARCHAR(191) NOT NULL,
    `leadId` VARCHAR(191) NOT NULL,
    `channel` VARCHAR(20) NOT NULL,
    `occurredAt` DATETIME(3) NOT NULL,
    `notes` TEXT NOT NULL,
    `actorId` VARCHAR(191) NULL,
    `idempotencyKey` VARCHAR(80) NOT NULL,
    `fingerprint` VARCHAR(64) NOT NULL,
    `storageName` VARCHAR(80) NULL,
    `attachmentName` VARCHAR(200) NULL,
    `attachmentMime` VARCHAR(100) NULL,
    `attachmentSize` INTEGER NULL,
    `result` JSON NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `leadfollowup_leadId_occurredAt_idx`(`leadId`, `occurredAt`),
    INDEX `leadfollowup_actorId_idx`(`actorId`),
    UNIQUE INDEX `leadfollowup_leadId_idempotencyKey_key`(`leadId`, `idempotencyKey`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE INDEX `lead_branchId_status_nextFollowUpDate_idx` ON `lead`(`branchId`, `status`, `nextFollowUpDate`);

-- AddForeignKey
ALTER TABLE `leadstatushistory` ADD CONSTRAINT `leadstatushistory_actorId_fkey` FOREIGN KEY (`actorId`) REFERENCES `user`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `leadstatushistory` ADD CONSTRAINT `leadstatushistory_leadId_fkey` FOREIGN KEY (`leadId`) REFERENCES `lead`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `leadfollowup` ADD CONSTRAINT `leadfollowup_actorId_fkey` FOREIGN KEY (`actorId`) REFERENCES `user`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `leadfollowup` ADD CONSTRAINT `leadfollowup_leadId_fkey` FOREIGN KEY (`leadId`) REFERENCES `lead`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- Snapshot known stages at migration time; historical actors, dates and closure reasons
-- were not recorded. Do not invent earlier contacts or infer creators from assignees.
INSERT INTO `leadstatushistory` (`id`, `leadId`, `toStatus`, `source`, `createdAt`)
SELECT CONCAT('legacy_', UUID()), `id`, `status`, 'LEGACY', CURRENT_TIMESTAMP(3) FROM `lead`;
