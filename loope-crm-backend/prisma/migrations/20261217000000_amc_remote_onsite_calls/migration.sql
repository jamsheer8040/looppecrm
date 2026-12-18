-- Separate Remote & Onsite support call/hour allowances on AMC contracts and usage tracking on AMC tickets/usage.
ALTER TABLE `amccontract`
    ADD COLUMN `remoteCallUnit` VARCHAR(12) NOT NULL DEFAULT 'UNLIMITED',
    ADD COLUMN `remoteCallsLimit` DECIMAL(10, 2) NULL,
    ADD COLUMN `onsiteCallUnit` VARCHAR(12) NOT NULL DEFAULT 'UNLIMITED',
    ADD COLUMN `onsiteCallsLimit` DECIMAL(10, 2) NULL;

ALTER TABLE `ticket`
    ADD COLUMN `callMode` VARCHAR(10) NULL,
    ADD COLUMN `hoursSpent` DECIMAL(6, 2) NULL;

ALTER TABLE `amcusage`
    ADD COLUMN `callMode` VARCHAR(10) NULL,
    ADD COLUMN `hoursUsed` DECIMAL(6, 2) NOT NULL DEFAULT 0.00;
