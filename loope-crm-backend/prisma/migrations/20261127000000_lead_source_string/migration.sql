-- Allow custom configurable lead sources stored in master settings.
ALTER TABLE `lead` MODIFY COLUMN `source` VARCHAR(80) NOT NULL DEFAULT 'MANUAL';
