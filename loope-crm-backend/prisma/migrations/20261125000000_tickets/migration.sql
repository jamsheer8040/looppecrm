-- CreateTable
CREATE TABLE `ticket` (
    `id` VARCHAR(191) NOT NULL,
    `ticketNumber` VARCHAR(30) NOT NULL,
    `type` ENUM('INSTALLATION', 'SUPPORT', 'AMC_CALL', 'PPM', 'SITE_VISIT', 'POC') NOT NULL,
    `category` VARCHAR(100) NULL,
    `title` VARCHAR(200) NOT NULL,
    `description` TEXT NULL,
    `priority` ENUM('LOW', 'MEDIUM', 'HIGH', 'CRITICAL') NOT NULL DEFAULT 'MEDIUM',
    `status` ENUM('NEW', 'ASSIGNED', 'SCHEDULED', 'IN_PROGRESS', 'ON_HOLD', 'RESOLVED', 'CLOSED', 'REOPENED', 'CANCELLED') NOT NULL DEFAULT 'NEW',
    `source` ENUM('PHONE', 'EMAIL', 'WHATSAPP', 'WALK_IN', 'PORTAL', 'INTERNAL', 'AUTO') NOT NULL DEFAULT 'INTERNAL',
    `branchId` VARCHAR(191) NOT NULL,
    `customerId` VARCHAR(191) NULL,
    `leadId` VARCHAR(191) NULL,
    `dealId` VARCHAR(191) NULL,
    `salesOrderId` VARCHAR(191) NULL,
    `pocId` VARCHAR(191) NULL,
    `contractId` VARCHAR(191) NULL,
    `productId` VARCHAR(191) NULL,
    `serialNumber` VARCHAR(100) NULL,
    `siteAddress` TEXT NULL,
    `contactName` VARCHAR(150) NULL,
    `contactPhone` VARCHAR(50) NULL,
    `contactEmail` VARCHAR(150) NULL,
    `assignedToId` VARCHAR(191) NULL,
    `createdById` VARCHAR(191) NOT NULL,
    `parentTicketId` VARCHAR(191) NULL,
    `scheduledAt` DATETIME(3) NULL,
    `responseDueAt` DATETIME(3) NULL,
    `resolutionDueAt` DATETIME(3) NULL,
    `resolutionWarnAt` DATETIME(3) NULL,
    `firstRespondedAt` DATETIME(3) NULL,
    `resolvedAt` DATETIME(3) NULL,
    `closedAt` DATETIME(3) NULL,
    `cancelledAt` DATETIME(3) NULL,
    `holdStartedAt` DATETIME(3) NULL,
    `holdReason` VARCHAR(300) NULL,
    `responseBreached` BOOLEAN NOT NULL DEFAULT false,
    `resolutionBreached` BOOLEAN NOT NULL DEFAULT false,
    `warningSentAt` DATETIME(3) NULL,
    `isBillable` BOOLEAN NOT NULL DEFAULT false,
    `revision` INTEGER NOT NULL DEFAULT 0,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `ticket_ticketNumber_key`(`ticketNumber`),
    INDEX `ticket_branchId_status_idx`(`branchId`, `status`),
    INDEX `ticket_assignedToId_status_idx`(`assignedToId`, `status`),
    INDEX `ticket_customerId_idx`(`customerId`),
    INDEX `ticket_leadId_idx`(`leadId`),
    INDEX `ticket_dealId_idx`(`dealId`),
    INDEX `ticket_salesOrderId_idx`(`salesOrderId`),
    INDEX `ticket_pocId_idx`(`pocId`),
    INDEX `ticket_productId_idx`(`productId`),
    INDEX `ticket_createdById_idx`(`createdById`),
    INDEX `ticket_parentTicketId_idx`(`parentTicketId`),
    INDEX `ticket_status_resolutionDueAt_idx`(`status`, `resolutionDueAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ticketcomment` (
    `id` VARCHAR(191) NOT NULL,
    `ticketId` VARCHAR(191) NOT NULL,
    `authorId` VARCHAR(191) NOT NULL,
    `body` TEXT NOT NULL,
    `isInternal` BOOLEAN NOT NULL DEFAULT false,
    `requestKey` VARCHAR(80) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `ticketcomment_ticketId_createdAt_idx`(`ticketId`, `createdAt`),
    INDEX `ticketcomment_authorId_idx`(`authorId`),
    UNIQUE INDEX `ticketcomment_ticketId_requestKey_key`(`ticketId`, `requestKey`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ticketevent` (
    `id` VARCHAR(191) NOT NULL,
    `ticketId` VARCHAR(191) NOT NULL,
    `actorId` VARCHAR(191) NULL,
    `kind` VARCHAR(30) NOT NULL,
    `message` TEXT NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `ticketevent_ticketId_createdAt_idx`(`ticketId`, `createdAt`),
    INDEX `ticketevent_actorId_idx`(`actorId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `cannedreply` (
    `id` VARCHAR(191) NOT NULL,
    `title` VARCHAR(150) NOT NULL,
    `body` TEXT NOT NULL,
    `createdById` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `cannedreply_createdById_idx`(`createdById`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `ticket` ADD CONSTRAINT `ticket_branchId_fkey` FOREIGN KEY (`branchId`) REFERENCES `branch`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ticket` ADD CONSTRAINT `ticket_customerId_fkey` FOREIGN KEY (`customerId`) REFERENCES `customer`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ticket` ADD CONSTRAINT `ticket_leadId_fkey` FOREIGN KEY (`leadId`) REFERENCES `lead`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ticket` ADD CONSTRAINT `ticket_dealId_fkey` FOREIGN KEY (`dealId`) REFERENCES `deal`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ticket` ADD CONSTRAINT `ticket_salesOrderId_fkey` FOREIGN KEY (`salesOrderId`) REFERENCES `salesorder`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ticket` ADD CONSTRAINT `ticket_pocId_fkey` FOREIGN KEY (`pocId`) REFERENCES `poc`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ticket` ADD CONSTRAINT `ticket_productId_fkey` FOREIGN KEY (`productId`) REFERENCES `product`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ticket` ADD CONSTRAINT `ticket_assignedToId_fkey` FOREIGN KEY (`assignedToId`) REFERENCES `user`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ticket` ADD CONSTRAINT `ticket_createdById_fkey` FOREIGN KEY (`createdById`) REFERENCES `user`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ticket` ADD CONSTRAINT `ticket_parentTicketId_fkey` FOREIGN KEY (`parentTicketId`) REFERENCES `ticket`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ticketcomment` ADD CONSTRAINT `ticketcomment_ticketId_fkey` FOREIGN KEY (`ticketId`) REFERENCES `ticket`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ticketcomment` ADD CONSTRAINT `ticketcomment_authorId_fkey` FOREIGN KEY (`authorId`) REFERENCES `user`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ticketevent` ADD CONSTRAINT `ticketevent_ticketId_fkey` FOREIGN KEY (`ticketId`) REFERENCES `ticket`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ticketevent` ADD CONSTRAINT `ticketevent_actorId_fkey` FOREIGN KEY (`actorId`) REFERENCES `user`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `cannedreply` ADD CONSTRAINT `cannedreply_createdById_fkey` FOREIGN KEY (`createdById`) REFERENCES `user`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

