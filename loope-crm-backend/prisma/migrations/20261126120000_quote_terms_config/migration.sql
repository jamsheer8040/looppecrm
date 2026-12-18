-- Add configurable commercial terms (Payment Terms, Delivery Method, Delivery Period, Warranty) to quote.
ALTER TABLE `quote` ADD COLUMN `termsConfig` JSON NULL;
