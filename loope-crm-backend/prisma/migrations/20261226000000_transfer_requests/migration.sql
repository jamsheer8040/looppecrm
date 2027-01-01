-- One employee asks another to take over a record; the owner changes only when it is accepted.
CREATE TABLE `transferrequest` (
    `id` VARCHAR(191) NOT NULL,
    `recordType` VARCHAR(20) NOT NULL,
    `recordId` VARCHAR(191) NOT NULL,
    `label` VARCHAR(250) NOT NULL,
    `branchId` VARCHAR(191) NOT NULL,
    `fromId` VARCHAR(191) NOT NULL,
    `toId` VARCHAR(191) NOT NULL,
    `reason` VARCHAR(500) NOT NULL,
    `status` ENUM('PENDING', 'ACCEPTED', 'DECLINED', 'CANCELLED') NOT NULL DEFAULT 'PENDING',
    `response` VARCHAR(500) NULL,
    `decidedById` VARCHAR(191) NULL,
    `decidedAt` DATETIME(3) NULL,
    -- Set only while waiting, so a record can have one waiting request at a time.
    `openKey` VARCHAR(220) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `transferrequest_openKey_key`(`openKey`),
    INDEX `transferrequest_toId_status_idx`(`toId`, `status`),
    INDEX `transferrequest_fromId_status_idx`(`fromId`, `status`),
    INDEX `transferrequest_branchId_status_idx`(`branchId`, `status`),
    INDEX `transferrequest_recordType_recordId_idx`(`recordType`, `recordId`),
    INDEX `transferrequest_decidedById_idx`(`decidedById`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `transferrequest` ADD CONSTRAINT `transferrequest_branchId_fkey` FOREIGN KEY (`branchId`) REFERENCES `branch`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `transferrequest` ADD CONSTRAINT `transferrequest_fromId_fkey` FOREIGN KEY (`fromId`) REFERENCES `user`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `transferrequest` ADD CONSTRAINT `transferrequest_toId_fkey` FOREIGN KEY (`toId`) REFERENCES `user`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `transferrequest` ADD CONSTRAINT `transferrequest_decidedById_fkey` FOREIGN KEY (`decidedById`) REFERENCES `user`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
