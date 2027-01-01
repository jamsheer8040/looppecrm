-- Records may be left unassigned. Quotes and sales orders get an assigned person of their own.
ALTER TABLE `deal` MODIFY `ownerId` VARCHAR(191) NULL;
ALTER TABLE `task` MODIFY `assignedToId` VARCHAR(191) NULL;
ALTER TABLE `poc` MODIFY `assignedToId` VARCHAR(191) NULL;
ALTER TABLE `amccontract` MODIFY `ownerId` VARCHAR(191) NULL;

ALTER TABLE `quote` ADD COLUMN `assignedToId` VARCHAR(191) NULL;
ALTER TABLE `salesorder` ADD COLUMN `assignedToId` VARCHAR(191) NULL;

-- Existing records start with the person already responsible: the deal owner, otherwise whoever made the quotation.
UPDATE `quote` q LEFT JOIN `deal` d ON d.`id` = q.`dealId`
    SET q.`assignedToId` = COALESCE(d.`ownerId`, q.`createdById`), q.`updatedAt` = q.`updatedAt`;
UPDATE `salesorder` s LEFT JOIN `deal` d ON d.`id` = s.`dealId` LEFT JOIN `quote` q ON q.`id` = s.`quoteId`
    SET s.`assignedToId` = COALESCE(d.`ownerId`, q.`createdById`), s.`updatedAt` = s.`updatedAt`;

CREATE INDEX `quote_assignedToId_idx` ON `quote`(`assignedToId`);
CREATE INDEX `salesorder_assignedToId_idx` ON `salesorder`(`assignedToId`);
ALTER TABLE `quote` ADD CONSTRAINT `quote_assignedToId_fkey` FOREIGN KEY (`assignedToId`) REFERENCES `user`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE `salesorder` ADD CONSTRAINT `salesorder_assignedToId_fkey` FOREIGN KEY (`assignedToId`) REFERENCES `user`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
