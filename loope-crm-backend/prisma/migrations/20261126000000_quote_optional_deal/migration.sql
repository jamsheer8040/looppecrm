-- Quotations link directly to a lead (and through it, the customer); the deal becomes optional.
-- Existing quotations take the lead of their deal, so nothing changes for them.

-- DropForeignKey
ALTER TABLE `quote` DROP FOREIGN KEY `Quote_dealId_fkey`;

-- Add the lead link (filled from the deal before it becomes required)
ALTER TABLE `quote` ADD COLUMN `leadId` VARCHAR(191) NULL;
UPDATE `quote` q JOIN `deal` d ON d.`id` = q.`dealId` SET q.`leadId` = d.`leadId`;
ALTER TABLE `quote` MODIFY `leadId` VARCHAR(191) NOT NULL,
    MODIFY `dealId` VARCHAR(191) NULL;

-- CreateIndex
CREATE INDEX `quote_leadId_idx` ON `quote`(`leadId`);

-- AddForeignKey
ALTER TABLE `quote` ADD CONSTRAINT `Quote_dealId_fkey` FOREIGN KEY (`dealId`) REFERENCES `deal`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `quote` ADD CONSTRAINT `quote_leadId_fkey` FOREIGN KEY (`leadId`) REFERENCES `lead`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
