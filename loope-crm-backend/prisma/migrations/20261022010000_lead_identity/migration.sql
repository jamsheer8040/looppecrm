-- AlterTable
ALTER TABLE `lead` ADD COLUMN `createdById` VARCHAR(191) NULL,
    ADD COLUMN `leadType` ENUM('COMPANY', 'PERSON') NULL,
    ADD COLUMN `normalizedPhone` VARCHAR(20) NULL;

-- CreateIndex
CREATE INDEX `lead_createdById_idx` ON `lead`(`createdById`);

-- Run scripts/lead-foundation-preflight.js before deployment to an existing database.
-- Its shared phone validator refuses invalid numbers and normalization collisions.
UPDATE `lead`
SET `normalizedPhone` = CONCAT('+', CASE
    WHEN REGEXP_REPLACE(`phone`, '[^0-9]', '') REGEXP '^05[0-9]{8}$'
      THEN CONCAT('971', SUBSTRING(REGEXP_REPLACE(`phone`, '[^0-9]', ''), 2))
    WHEN REGEXP_REPLACE(`phone`, '[^0-9]', '') REGEXP '^5[0-9]{8}$'
      THEN CONCAT('971', REGEXP_REPLACE(`phone`, '[^0-9]', ''))
    WHEN REGEXP_REPLACE(`phone`, '[^0-9]', '') LIKE '00%'
      THEN SUBSTRING(REGEXP_REPLACE(`phone`, '[^0-9]', ''), 3)
    ELSE REGEXP_REPLACE(`phone`, '[^0-9]', '')
END);
UPDATE `lead` SET `phone` = `normalizedPhone`;
ALTER TABLE `lead` MODIFY `normalizedPhone` VARCHAR(20) NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX `lead_branchId_normalizedPhone_key` ON `lead`(`branchId`, `normalizedPhone`);

-- AddForeignKey
ALTER TABLE `lead` ADD CONSTRAINT `lead_createdById_fkey` FOREIGN KEY (`createdById`) REFERENCES `user`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
