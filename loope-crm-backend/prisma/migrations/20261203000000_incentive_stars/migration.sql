-- Staff incentive stars ledger and finalized quarterly snapshots.
CREATE TABLE `starentry` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `branchId` VARCHAR(191) NOT NULL DEFAULT 'branch_default',
    `role` ENUM('SUPER', 'ADMIN', 'MANAGER', 'AGENT', 'ENGINEER', 'EXTERNAL_ENGINEER') NOT NULL,
    `monthKey` VARCHAR(7) NOT NULL,
    `quarterKey` VARCHAR(7) NOT NULL,
    `ruleKey` VARCHAR(60) NOT NULL,
    `points` INTEGER NOT NULL,
    `title` VARCHAR(180) NOT NULL,
    `sourceType` VARCHAR(40) NULL,
    `sourceId` VARCHAR(80) NULL,
    `dedupeKey` VARCHAR(160) NULL,
    `awardedById` VARCHAR(191) NULL,
    `note` TEXT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `starentry_dedupeKey_key`(`dedupeKey`),
    INDEX `starentry_userId_quarterKey_idx`(`userId`, `quarterKey`),
    INDEX `starentry_userId_monthKey_idx`(`userId`, `monthKey`),
    INDEX `starentry_quarterKey_branchId_idx`(`quarterKey`, `branchId`),
    INDEX `starentry_sourceType_sourceId_idx`(`sourceType`, `sourceId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `incentivequarter` (
    `id` VARCHAR(191) NOT NULL,
    `quarterKey` VARCHAR(7) NOT NULL,
    `branchId` VARCHAR(191) NOT NULL DEFAULT 'ALL',
    `status` VARCHAR(20) NOT NULL DEFAULT 'FINALIZED',
    `finalizedById` VARCHAR(191) NULL,
    `finalizedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `notes` TEXT NULL,
    `summaryJson` JSON NOT NULL,

    UNIQUE INDEX `incentivequarter_quarterKey_branchId_key`(`quarterKey`, `branchId`),
    INDEX `incentivequarter_quarterKey_idx`(`quarterKey`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `starentry` ADD CONSTRAINT `starentry_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `user`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `starentry` ADD CONSTRAINT `starentry_awardedById_fkey` FOREIGN KEY (`awardedById`) REFERENCES `user`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE `starentry` ADD CONSTRAINT `starentry_branchId_fkey` FOREIGN KEY (`branchId`) REFERENCES `branch`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `incentivequarter` ADD CONSTRAINT `incentivequarter_finalizedById_fkey` FOREIGN KEY (`finalizedById`) REFERENCES `user`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
