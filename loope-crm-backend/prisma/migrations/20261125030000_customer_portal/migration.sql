-- DropForeignKey
ALTER TABLE `ticketcomment` DROP FOREIGN KEY `ticketcomment_authorId_fkey`;

-- DropForeignKey
ALTER TABLE `ticketattachment` DROP FOREIGN KEY `ticketattachment_uploadedById_fkey`;

-- AlterTable
ALTER TABLE `ticket` ADD COLUMN `csatAt` DATETIME(3) NULL,
    ADD COLUMN `csatComment` TEXT NULL,
    ADD COLUMN `csatRating` INTEGER NULL,
    ADD COLUMN `customerConfirmedAt` DATETIME(3) NULL,
    ADD COLUMN `portalContactId` VARCHAR(191) NULL;

-- AlterTable
ALTER TABLE `ticketcomment` ADD COLUMN `portalContactId` VARCHAR(191) NULL,
    MODIFY `authorId` VARCHAR(191) NULL;

-- AlterTable
ALTER TABLE `ticketattachment` ADD COLUMN `portalContactId` VARCHAR(191) NULL,
    MODIFY `uploadedById` VARCHAR(191) NULL;

-- CreateTable
CREATE TABLE `portalcontact` (
    `id` VARCHAR(191) NOT NULL,
    `customerId` VARCHAR(191) NOT NULL,
    `name` VARCHAR(150) NOT NULL,
    `email` VARCHAR(190) NOT NULL,
    `phone` VARCHAR(50) NULL,
    `passwordHash` VARCHAR(100) NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `tokenVersion` INTEGER NOT NULL DEFAULT 0,
    `inviteTokenHash` VARCHAR(64) NULL,
    `inviteExpiresAt` DATETIME(3) NULL,
    `failedLogins` INTEGER NOT NULL DEFAULT 0,
    `lockedUntil` DATETIME(3) NULL,
    `lastLoginAt` DATETIME(3) NULL,
    `createdById` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `portalcontact_email_key`(`email`),
    UNIQUE INDEX `portalcontact_inviteTokenHash_key`(`inviteTokenHash`),
    INDEX `portalcontact_customerId_idx`(`customerId`),
    INDEX `portalcontact_createdById_idx`(`createdById`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE INDEX `ticket_portalContactId_idx` ON `ticket`(`portalContactId`);

-- CreateIndex
CREATE INDEX `ticketcomment_portalContactId_idx` ON `ticketcomment`(`portalContactId`);

-- CreateIndex
CREATE INDEX `ticketattachment_portalContactId_idx` ON `ticketattachment`(`portalContactId`);

-- AddForeignKey
ALTER TABLE `ticket` ADD CONSTRAINT `ticket_portalContactId_fkey` FOREIGN KEY (`portalContactId`) REFERENCES `portalcontact`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ticketcomment` ADD CONSTRAINT `ticketcomment_authorId_fkey` FOREIGN KEY (`authorId`) REFERENCES `user`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ticketcomment` ADD CONSTRAINT `ticketcomment_portalContactId_fkey` FOREIGN KEY (`portalContactId`) REFERENCES `portalcontact`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ticketattachment` ADD CONSTRAINT `ticketattachment_uploadedById_fkey` FOREIGN KEY (`uploadedById`) REFERENCES `user`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ticketattachment` ADD CONSTRAINT `ticketattachment_portalContactId_fkey` FOREIGN KEY (`portalContactId`) REFERENCES `portalcontact`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `portalcontact` ADD CONSTRAINT `portalcontact_customerId_fkey` FOREIGN KEY (`customerId`) REFERENCES `customer`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `portalcontact` ADD CONSTRAINT `portalcontact_createdById_fkey` FOREIGN KEY (`createdById`) REFERENCES `user`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

