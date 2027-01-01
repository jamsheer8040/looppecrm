-- Flags raised by people: a reminder for yourself, or something a colleague should do.
CREATE TABLE `flag` (
    `id` VARCHAR(191) NOT NULL,
    `title` VARCHAR(200) NOT NULL,
    `note` VARCHAR(1000) NULL,
    `isUrgent` BOOLEAN NOT NULL DEFAULT false,
    `dueDate` DATE NOT NULL,
    `recordType` VARCHAR(20) NULL,
    `recordId` VARCHAR(191) NULL,
    `label` VARCHAR(250) NULL,
    -- The flag this one was handed over from, if any.
    `sourceKey` VARCHAR(191) NULL,
    `status` ENUM('OPEN', 'DONE', 'CLOSED', 'CANCELLED') NOT NULL DEFAULT 'OPEN',
    `response` VARCHAR(1000) NULL,
    `branchId` VARCHAR(191) NOT NULL,
    `createdById` VARCHAR(191) NOT NULL,
    `assigneeId` VARCHAR(191) NOT NULL,
    -- Set only while waiting on a colleague, so one flag is with one person at a time.
    `openKey` VARCHAR(191) NULL,
    `doneAt` DATETIME(3) NULL,
    `closedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `flag_openKey_key`(`openKey`),
    INDEX `flag_assigneeId_status_idx`(`assigneeId`, `status`),
    INDEX `flag_createdById_status_idx`(`createdById`, `status`),
    INDEX `flag_branchId_idx`(`branchId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- What each person did with a flag. The newest row decides whether it is hidden and until when.
CREATE TABLE `flagaction` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `userId` VARCHAR(191) NOT NULL,
    `flagKey` VARCHAR(191) NOT NULL,
    `action` ENUM('SNOOZE', 'WAKE', 'DONE', 'DIGEST') NOT NULL,
    `until` DATE NULL,
    `note` VARCHAR(1000) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `flagaction_userId_flagKey_idx`(`userId`, `flagKey`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- A lead assigned by someone else is confirmed by the person who got it. The lead is theirs meanwhile.
CREATE TABLE `leadacceptance` (
    `leadId` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `assignedById` VARCHAR(191) NOT NULL,
    `status` ENUM('PENDING', 'ACCEPTED', 'DECLINED') NOT NULL DEFAULT 'PENDING',
    `reason` VARCHAR(500) NULL,
    `assignedAt` DATETIME(3) NOT NULL,
    `answeredAt` DATETIME(3) NULL,

    INDEX `leadacceptance_userId_status_idx`(`userId`, `status`),
    INDEX `leadacceptance_assignedById_status_idx`(`assignedById`, `status`),
    PRIMARY KEY (`leadId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `flag` ADD CONSTRAINT `flag_branchId_fkey` FOREIGN KEY (`branchId`) REFERENCES `branch`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `flag` ADD CONSTRAINT `flag_createdById_fkey` FOREIGN KEY (`createdById`) REFERENCES `user`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `flag` ADD CONSTRAINT `flag_assigneeId_fkey` FOREIGN KEY (`assigneeId`) REFERENCES `user`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `flagaction` ADD CONSTRAINT `flagaction_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `user`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `leadacceptance` ADD CONSTRAINT `leadacceptance_leadId_fkey` FOREIGN KEY (`leadId`) REFERENCES `lead`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `leadacceptance` ADD CONSTRAINT `leadacceptance_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `user`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `leadacceptance` ADD CONSTRAINT `leadacceptance_assignedById_fkey` FOREIGN KEY (`assignedById`) REFERENCES `user`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
