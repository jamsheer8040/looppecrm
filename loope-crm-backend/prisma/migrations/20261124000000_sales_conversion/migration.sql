-- AlterTable
ALTER TABLE `lead` ADD COLUMN `convertedAt` DATETIME(3) NULL,
    ADD COLUMN `convertedOrderId` VARCHAR(191) NULL;

-- AlterTable
ALTER TABLE `quote` ADD COLUMN `orderedAt` DATETIME(3) NULL,
    ADD COLUMN `sentAt` DATETIME(3) NULL,
    ADD COLUMN `sentById` VARCHAR(191) NULL;

-- CreateTable
CREATE TABLE `quoteevent` (
    `id` VARCHAR(191) NOT NULL,
    `quoteId` VARCHAR(191) NOT NULL,
    `type` VARCHAR(30) NOT NULL,
    `channel` VARCHAR(20) NULL,
    `note` TEXT NULL,
    `requestKey` VARCHAR(80) NULL,
    `actorId` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `quoteevent_quoteId_createdAt_idx`(`quoteId`, `createdAt`),
    INDEX `quoteevent_actorId_idx`(`actorId`),
    UNIQUE INDEX `quoteevent_quoteId_requestKey_key`(`quoteId`, `requestKey`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE INDEX `lead_branchId_convertedAt_idx` ON `lead`(`branchId`, `convertedAt`);

-- CreateIndex
CREATE INDEX `quote_sentById_idx` ON `quote`(`sentById`);

-- AddForeignKey
ALTER TABLE `quote` ADD CONSTRAINT `quote_sentById_fkey` FOREIGN KEY (`sentById`) REFERENCES `user`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `quoteevent` ADD CONSTRAINT `quoteevent_quoteId_fkey` FOREIGN KEY (`quoteId`) REFERENCES `quote`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `quoteevent` ADD CONSTRAINT `quoteevent_actorId_fkey` FOREIGN KEY (`actorId`) REFERENCES `user`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;


-- Backfill: a quotation that already produced a sales order is claimed by its earliest order.
UPDATE `quote` q
  JOIN (SELECT `quoteId`, MIN(`createdAt`) AS firstAt FROM `salesorder` WHERE `quoteId` IS NOT NULL GROUP BY `quoteId`) o
    ON o.`quoteId` = q.`id`
SET q.`orderedAt` = o.firstAt;

-- Backfill: mark leads whose customer already has a sales order as Converted, using the earliest order.
UPDATE `lead` l
  JOIN `customer` c ON c.`leadId` = l.`id`
  JOIN (
    SELECT so.`customerId`, so.`id`, so.`createdAt`
    FROM `salesorder` so
    JOIN (SELECT `customerId`, MIN(`createdAt`) AS firstAt FROM `salesorder` GROUP BY `customerId`) f
      ON f.`customerId` = so.`customerId` AND f.firstAt = so.`createdAt`
  ) o ON o.`customerId` = c.`id`
SET l.`convertedAt` = o.`createdAt`, l.`convertedOrderId` = o.`id`
WHERE l.`convertedAt` IS NULL;

-- Converted leads leave the follow-up queue. Record the cleared schedule before changing it.
INSERT INTO `leadstatushistory` (`id`, `leadId`, `fromStatus`, `toStatus`, `actorId`, `source`, `reason`, `createdAt`)
SELECT UUID(), l.`id`, l.`status`, IF(l.`status` = 'FOLLOW_UP', 'QUALIFIED', l.`status`), NULL, 'SALES_ORDER_BACKFILL',
       'Converted to sales order (existing order); pending follow-up cleared', CURRENT_TIMESTAMP(3)
FROM `lead` l
WHERE l.`convertedAt` IS NOT NULL AND (l.`nextFollowUpDate` IS NOT NULL OR l.`status` = 'FOLLOW_UP');

UPDATE `lead`
SET `status` = IF(`status` = 'FOLLOW_UP', 'QUALIFIED', `status`),
    `nextFollowUpDate` = NULL,
    `followUpScheduledAt` = NULL,
    `scheduleRevision` = `scheduleRevision` + 1,
    `revision` = `revision` + 1
WHERE `convertedAt` IS NOT NULL AND (`nextFollowUpDate` IS NOT NULL OR `status` = 'FOLLOW_UP');
