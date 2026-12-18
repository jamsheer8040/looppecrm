-- Multi-inquiry lead support: link repeat inquiries to an existing customer or parent lead,
-- store optional requirement subject and urgency, and allow linked leads to reuse the customer's phone.
ALTER TABLE `lead`
    MODIFY `normalizedPhone` VARCHAR(20) NULL,
    ADD COLUMN `subject` VARCHAR(150) NULL,
    ADD COLUMN `urgency` VARCHAR(20) NOT NULL DEFAULT 'NORMAL',
    ADD COLUMN `linkedCustomerId` VARCHAR(191) NULL,
    ADD COLUMN `parentLeadId` VARCHAR(191) NULL;

CREATE INDEX `lead_linkedCustomerId_idx` ON `lead`(`linkedCustomerId`);
CREATE INDEX `lead_parentLeadId_idx` ON `lead`(`parentLeadId`);

ALTER TABLE `lead` ADD CONSTRAINT `lead_linkedCustomerId_fkey` FOREIGN KEY (`linkedCustomerId`) REFERENCES `customer`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE `lead` ADD CONSTRAINT `lead_parentLeadId_fkey` FOREIGN KEY (`parentLeadId`) REFERENCES `lead`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
