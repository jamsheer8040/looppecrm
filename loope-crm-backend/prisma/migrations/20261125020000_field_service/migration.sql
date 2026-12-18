-- AlterTable
ALTER TABLE `product` ADD COLUMN `warrantyMonths` INTEGER NULL;

-- AlterTable
ALTER TABLE `user` ADD COLUMN `companyName` VARCHAR(150) NULL,
    MODIFY `role` ENUM('SUPER', 'ADMIN', 'MANAGER', 'AGENT', 'ENGINEER', 'EXTERNAL_ENGINEER') NOT NULL DEFAULT 'AGENT';

-- AlterTable
ALTER TABLE `roleprivilege` MODIFY `role` ENUM('SUPER', 'ADMIN', 'MANAGER', 'AGENT', 'ENGINEER', 'EXTERNAL_ENGINEER') NOT NULL;

-- AlterTable
ALTER TABLE `ticket` ADD COLUMN `warrantyStatus` VARCHAR(20) NULL,
    ADD COLUMN `warrantyUntil` DATE NULL;

-- CreateTable
CREATE TABLE `ticketvisit` (
    `id` VARCHAR(191) NOT NULL,
    `ticketId` VARCHAR(191) NOT NULL,
    `engineerId` VARCHAR(191) NOT NULL,
    `createdById` VARCHAR(191) NOT NULL,
    `status` VARCHAR(20) NOT NULL DEFAULT 'SCHEDULED',
    `scheduledAt` DATETIME(3) NOT NULL,
    `durationMins` INTEGER NOT NULL DEFAULT 60,
    `checkInAt` DATETIME(3) NULL,
    `checkInLat` DECIMAL(9, 6) NULL,
    `checkInLng` DECIMAL(9, 6) NULL,
    `checkOutAt` DATETIME(3) NULL,
    `checkOutLat` DECIMAL(9, 6) NULL,
    `checkOutLng` DECIMAL(9, 6) NULL,
    `workDone` TEXT NULL,
    `outcome` VARCHAR(20) NULL,
    `signedByName` VARCHAR(150) NULL,
    `signatureFile` VARCHAR(80) NULL,
    `notes` TEXT NULL,
    `revision` INTEGER NOT NULL DEFAULT 0,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `ticketvisit_ticketId_idx`(`ticketId`),
    INDEX `ticketvisit_engineerId_scheduledAt_idx`(`engineerId`, `scheduledAt`),
    INDEX `ticketvisit_scheduledAt_idx`(`scheduledAt`),
    INDEX `ticketvisit_createdById_idx`(`createdById`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ticketpart` (
    `id` VARCHAR(191) NOT NULL,
    `ticketId` VARCHAR(191) NOT NULL,
    `visitId` VARCHAR(191) NULL,
    `productId` VARCHAR(191) NULL,
    `description` VARCHAR(300) NOT NULL,
    `quantity` DECIMAL(10, 2) NOT NULL DEFAULT 1,
    `billable` BOOLEAN NOT NULL DEFAULT false,
    `createdById` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `ticketpart_ticketId_idx`(`ticketId`),
    INDEX `ticketpart_visitId_idx`(`visitId`),
    INDEX `ticketpart_productId_idx`(`productId`),
    INDEX `ticketpart_createdById_idx`(`createdById`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ticketattachment` (
    `id` VARCHAR(191) NOT NULL,
    `ticketId` VARCHAR(191) NOT NULL,
    `visitId` VARCHAR(191) NULL,
    `kind` VARCHAR(20) NOT NULL,
    `fileName` VARCHAR(200) NOT NULL,
    `storedName` VARCHAR(80) NOT NULL,
    `mimeType` VARCHAR(50) NOT NULL,
    `size` INTEGER NOT NULL,
    `uploadedById` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `ticketattachment_ticketId_idx`(`ticketId`),
    INDEX `ticketattachment_visitId_idx`(`visitId`),
    INDEX `ticketattachment_uploadedById_idx`(`uploadedById`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `amccontractengineer` (
    `id` VARCHAR(191) NOT NULL,
    `contractId` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `amccontractengineer_userId_idx`(`userId`),
    UNIQUE INDEX `amccontractengineer_contractId_userId_key`(`contractId`, `userId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `ticketvisit` ADD CONSTRAINT `ticketvisit_ticketId_fkey` FOREIGN KEY (`ticketId`) REFERENCES `ticket`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ticketvisit` ADD CONSTRAINT `ticketvisit_engineerId_fkey` FOREIGN KEY (`engineerId`) REFERENCES `user`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ticketvisit` ADD CONSTRAINT `ticketvisit_createdById_fkey` FOREIGN KEY (`createdById`) REFERENCES `user`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ticketpart` ADD CONSTRAINT `ticketpart_ticketId_fkey` FOREIGN KEY (`ticketId`) REFERENCES `ticket`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ticketpart` ADD CONSTRAINT `ticketpart_visitId_fkey` FOREIGN KEY (`visitId`) REFERENCES `ticketvisit`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ticketpart` ADD CONSTRAINT `ticketpart_productId_fkey` FOREIGN KEY (`productId`) REFERENCES `product`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ticketpart` ADD CONSTRAINT `ticketpart_createdById_fkey` FOREIGN KEY (`createdById`) REFERENCES `user`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ticketattachment` ADD CONSTRAINT `ticketattachment_ticketId_fkey` FOREIGN KEY (`ticketId`) REFERENCES `ticket`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ticketattachment` ADD CONSTRAINT `ticketattachment_visitId_fkey` FOREIGN KEY (`visitId`) REFERENCES `ticketvisit`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ticketattachment` ADD CONSTRAINT `ticketattachment_uploadedById_fkey` FOREIGN KEY (`uploadedById`) REFERENCES `user`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `amccontractengineer` ADD CONSTRAINT `amccontractengineer_contractId_fkey` FOREIGN KEY (`contractId`) REFERENCES `amccontract`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `amccontractengineer` ADD CONSTRAINT `amccontractengineer_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `user`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

