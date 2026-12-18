-- CreateTable
CREATE TABLE `poc` (
    `id` VARCHAR(191) NOT NULL,
    `title` VARCHAR(200) NOT NULL,
    `description` TEXT NULL,
    `branchId` VARCHAR(191) NOT NULL,
    `leadId` VARCHAR(191) NOT NULL,
    `customerId` VARCHAR(191) NULL,
    `brandId` VARCHAR(191) NOT NULL,
    `assignedToId` VARCHAR(191) NOT NULL,
    `createdById` VARCHAR(191) NOT NULL,
    `sourceType` VARCHAR(20) NULL,
    `sourceId` VARCHAR(191) NULL,
    `sourceLabel` VARCHAR(191) NULL,
    `plannedStartDate` DATE NOT NULL,
    `plannedEndDate` DATE NOT NULL,
    `startedAt` DATETIME(3) NULL,
    `completedAt` DATETIME(3) NULL,
    `status` ENUM('PLANNED', 'IN_PROGRESS', 'COMPLETED') NOT NULL DEFAULT 'PLANNED',
    `customerFeedback` TEXT NULL,
    `closingProbability` INTEGER NULL,
    `expectedClosingDate` DATE NULL,
    `closingDateUnspecified` BOOLEAN NOT NULL DEFAULT false,
    `revision` INTEGER NOT NULL DEFAULT 0,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `poc_branchId_status_plannedEndDate_idx`(`branchId`, `status`, `plannedEndDate`),
    INDEX `poc_assignedToId_idx`(`assignedToId`),
    INDEX `poc_leadId_idx`(`leadId`),
    INDEX `poc_customerId_idx`(`customerId`),
    INDEX `poc_brandId_idx`(`brandId`),
    INDEX `poc_createdById_idx`(`createdById`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `pocevent` (
    `id` VARCHAR(191) NOT NULL,
    `pocId` VARCHAR(191) NOT NULL,
    `actorId` VARCHAR(191) NOT NULL,
    `kind` VARCHAR(20) NOT NULL,
    `message` TEXT NOT NULL,
    `requestKey` VARCHAR(80) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `pocevent_actorId_idx`(`actorId`),
    INDEX `pocevent_pocId_createdAt_idx`(`pocId`, `createdAt`),
    UNIQUE INDEX `pocevent_pocId_requestKey_key`(`pocId`, `requestKey`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `pocreminder` (
    `id` VARCHAR(191) NOT NULL,
    `pocId` VARCHAR(191) NOT NULL,
    `recipientId` VARCHAR(191) NOT NULL,
    `endDate` DATE NOT NULL,
    `kind` VARCHAR(20) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `pocreminder_recipientId_idx`(`recipientId`),
    UNIQUE INDEX `pocreminder_pocId_recipientId_endDate_kind_key`(`pocId`, `recipientId`, `endDate`, `kind`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `poc` ADD CONSTRAINT `poc_branchId_fkey` FOREIGN KEY (`branchId`) REFERENCES `branch`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `poc` ADD CONSTRAINT `poc_leadId_fkey` FOREIGN KEY (`leadId`) REFERENCES `lead`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `poc` ADD CONSTRAINT `poc_customerId_fkey` FOREIGN KEY (`customerId`) REFERENCES `customer`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `poc` ADD CONSTRAINT `poc_brandId_fkey` FOREIGN KEY (`brandId`) REFERENCES `productbrand`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `poc` ADD CONSTRAINT `poc_assignedToId_fkey` FOREIGN KEY (`assignedToId`) REFERENCES `user`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `poc` ADD CONSTRAINT `poc_createdById_fkey` FOREIGN KEY (`createdById`) REFERENCES `user`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `pocevent` ADD CONSTRAINT `pocevent_pocId_fkey` FOREIGN KEY (`pocId`) REFERENCES `poc`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `pocevent` ADD CONSTRAINT `pocevent_actorId_fkey` FOREIGN KEY (`actorId`) REFERENCES `user`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `pocreminder` ADD CONSTRAINT `pocreminder_pocId_fkey` FOREIGN KEY (`pocId`) REFERENCES `poc`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `pocreminder` ADD CONSTRAINT `pocreminder_recipientId_fkey` FOREIGN KEY (`recipientId`) REFERENCES `user`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

