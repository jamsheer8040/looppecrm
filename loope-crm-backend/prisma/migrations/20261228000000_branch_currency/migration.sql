-- Each branch can have its own base currency (empty = the company currency). Money columns get 3 decimals, which OMR, KWD and BHD need;
-- existing amounts do not change.
-- AlterTable
ALTER TABLE `customer` MODIFY `creditLimit` DECIMAL(15, 3) NOT NULL DEFAULT 0.00;

-- AlterTable
ALTER TABLE `deal` MODIFY `value` DECIMAL(15, 3) NOT NULL DEFAULT 0.00;

-- AlterTable
ALTER TABLE `orderitem` MODIFY `unitPrice` DECIMAL(15, 3) NOT NULL DEFAULT 0.00,
    MODIFY `totalPrice` DECIMAL(15, 3) NOT NULL DEFAULT 0.00;

-- AlterTable
ALTER TABLE `quote` MODIFY `totalAmount` DECIMAL(15, 3) NOT NULL DEFAULT 0.00;

-- AlterTable
ALTER TABLE `quoteitem` MODIFY `unitCost` DECIMAL(15, 3) NOT NULL DEFAULT 0.00,
    MODIFY `unitPrice` DECIMAL(15, 3) NOT NULL DEFAULT 0.00,
    MODIFY `totalPrice` DECIMAL(15, 3) NOT NULL DEFAULT 0.00;

-- AlterTable
ALTER TABLE `quotesection` MODIFY `groupPrice` DECIMAL(15, 3) NULL;

-- AlterTable
ALTER TABLE `salesorder` MODIFY `totalAmount` DECIMAL(15, 3) NOT NULL DEFAULT 0.00;

-- AlterTable
ALTER TABLE `branch` ADD COLUMN `currency` VARCHAR(3) NULL;

-- AlterTable
ALTER TABLE `product` MODIFY `unitPrice` DECIMAL(15, 3) NOT NULL DEFAULT 0.00,
    MODIFY `unitCost` DECIMAL(15, 3) NOT NULL DEFAULT 0.00;

-- AlterTable
ALTER TABLE `user` MODIFY `target` DECIMAL(15, 3) NOT NULL DEFAULT 0.00;

-- AlterTable
ALTER TABLE `supplierpricequote` MODIFY `unitCost` DECIMAL(15, 3) NOT NULL;

-- AlterTable
ALTER TABLE `purchaseorder` MODIFY `subtotal` DECIMAL(15, 3) NOT NULL,
    MODIFY `taxTotal` DECIMAL(15, 3) NOT NULL,
    MODIFY `total` DECIMAL(15, 3) NOT NULL;

-- AlterTable
ALTER TABLE `purchaseitem` MODIFY `unitCost` DECIMAL(15, 3) NOT NULL,
    MODIFY `subtotal` DECIMAL(15, 3) NOT NULL,
    MODIFY `taxTotal` DECIMAL(15, 3) NOT NULL,
    MODIFY `total` DECIMAL(15, 3) NOT NULL;

-- AlterTable
ALTER TABLE `amccontract` MODIFY `contractValue` DECIMAL(15, 3) NOT NULL DEFAULT 0,
    MODIFY `extraCallRate` DECIMAL(15, 3) NULL;

