-- AlterTable
ALTER TABLE `ticket` ADD COLUMN `chatThreadId` VARCHAR(191) NULL;

-- AlterTable
ALTER TABLE `ticketcomment` ADD COLUMN `channel` VARCHAR(20) NULL,
    ADD COLUMN `senderName` VARCHAR(150) NULL;

-- CreateTable
CREATE TABLE `servicerule` (
    `id` VARCHAR(191) NOT NULL,
    `name` VARCHAR(150) NOT NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `sortOrder` INTEGER NOT NULL DEFAULT 0,
    `conditions` JSON NOT NULL,
    `actions` JSON NOT NULL,
    `stopProcessing` BOOLEAN NOT NULL DEFAULT false,
    `createdById` VARCHAR(191) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `servicerule_isActive_sortOrder_idx`(`isActive`, `sortOrder`),
    INDEX `servicerule_createdById_idx`(`createdById`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ticketemail` (
    `id` VARCHAR(191) NOT NULL,
    `messageId` VARCHAR(255) NOT NULL,
    `conversationId` VARCHAR(255) NULL,
    `ticketId` VARCHAR(191) NULL,
    `fromEmail` VARCHAR(190) NOT NULL,
    `fromName` VARCHAR(190) NULL,
    `subject` VARCHAR(255) NULL,
    `receivedAt` DATETIME(3) NOT NULL,
    `outcome` VARCHAR(20) NOT NULL,
    `note` VARCHAR(255) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `ticketemail_messageId_key`(`messageId`),
    INDEX `ticketemail_conversationId_idx`(`conversationId`),
    INDEX `ticketemail_ticketId_idx`(`ticketId`),
    INDEX `ticketemail_receivedAt_idx`(`receivedAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE INDEX `ticket_chatThreadId_idx` ON `ticket`(`chatThreadId`);

-- AddForeignKey
ALTER TABLE `ticket` ADD CONSTRAINT `ticket_chatThreadId_fkey` FOREIGN KEY (`chatThreadId`) REFERENCES `chatthread`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `servicerule` ADD CONSTRAINT `servicerule_createdById_fkey` FOREIGN KEY (`createdById`) REFERENCES `user`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ticketemail` ADD CONSTRAINT `ticketemail_ticketId_fkey` FOREIGN KEY (`ticketId`) REFERENCES `ticket`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

