-- Discount on the whole quotation, on top of any item discounts. Existing quotations have none.
ALTER TABLE `quote` ADD COLUMN `globalDiscount` DECIMAL(5, 2) NOT NULL DEFAULT 0.00;
