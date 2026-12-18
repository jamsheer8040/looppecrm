-- Supplier & manager cost source tracking on quote line items and supplier price history for future pricing monitoring.
ALTER TABLE `quoteitem`
    ADD COLUMN `costSource` VARCHAR(20) NULL,
    ADD COLUMN `supplierId` VARCHAR(191) NULL,
    ADD COLUMN `supplierQuoteDate` DATE NULL,
    ADD COLUMN `supplierQuoteRef` VARCHAR(200) NULL,
    ADD COLUMN `supplierQuoteNotes` TEXT NULL;

CREATE INDEX `QuoteItem_supplierId_fkey` ON `quoteitem`(`supplierId`);
ALTER TABLE `quoteitem` ADD CONSTRAINT `QuoteItem_supplierId_fkey` FOREIGN KEY (`supplierId`) REFERENCES `supplier`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE `supplierpricequote` (
    `id` VARCHAR(191) NOT NULL,
    `branchId` VARCHAR(191) NOT NULL,
    `quoteId` VARCHAR(191) NULL,
    `quoteNumber` VARCHAR(50) NULL,
    `productName` VARCHAR(255) NOT NULL,
    `unitCost` DECIMAL(15, 2) NOT NULL,
    `currency` VARCHAR(3) NOT NULL DEFAULT 'AED',
    `costSource` VARCHAR(20) NOT NULL,
    `supplierId` VARCHAR(191) NULL,
    `supplierName` VARCHAR(200) NOT NULL,
    `quoteReceivedDate` DATE NOT NULL,
    `quoteRef` VARCHAR(200) NULL,
    `notes` TEXT NULL,
    `createdById` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `SupplierPriceQuote_branchId_date_idx`(`branchId`, `quoteReceivedDate`),
    INDEX `SupplierPriceQuote_branchId_source_idx`(`branchId`, `costSource`),
    INDEX `SupplierPriceQuote_supplierId_idx`(`supplierId`),
    INDEX `SupplierPriceQuote_quoteId_idx`(`quoteId`),
    INDEX `SupplierPriceQuote_productName_idx`(`productName`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `supplierpricequote` ADD CONSTRAINT `SupplierPriceQuote_branchId_fkey` FOREIGN KEY (`branchId`) REFERENCES `branch`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `supplierpricequote` ADD CONSTRAINT `SupplierPriceQuote_quoteId_fkey` FOREIGN KEY (`quoteId`) REFERENCES `quote`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE `supplierpricequote` ADD CONSTRAINT `SupplierPriceQuote_supplierId_fkey` FOREIGN KEY (`supplierId`) REFERENCES `supplier`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE `supplierpricequote` ADD CONSTRAINT `SupplierPriceQuote_createdById_fkey` FOREIGN KEY (`createdById`) REFERENCES `user`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
