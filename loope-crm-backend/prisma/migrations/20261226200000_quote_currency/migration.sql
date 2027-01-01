-- Quotations in the customer's currency. Existing amounts stay in the company currency; these columns are only filled
-- for quotations in another currency (exchangeRate = company currency for one unit of it).
ALTER TABLE `quote`
  ADD COLUMN `currency` VARCHAR(3) NULL,
  ADD COLUMN `exchangeRate` DECIMAL(18, 8) NULL,
  ADD COLUMN `currencyTotal` DECIMAL(15, 3) NULL;

ALTER TABLE `quoteitem`
  ADD COLUMN `currencyUnitPrice` DECIMAL(15, 3) NULL,
  ADD COLUMN `currencyTotalPrice` DECIMAL(15, 3) NULL;

ALTER TABLE `quotesection`
  ADD COLUMN `currencyGroupPrice` DECIMAL(15, 3) NULL;
