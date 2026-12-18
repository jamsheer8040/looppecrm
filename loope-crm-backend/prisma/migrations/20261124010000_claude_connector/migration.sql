-- CreateTable
CREATE TABLE `oauthclient` (
    `id` VARCHAR(255) NOT NULL,
    `name` VARCHAR(200) NOT NULL,
    `kind` VARCHAR(10) NOT NULL,
    `redirectUris` JSON NOT NULL,
    `fetchedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `oauthcode` (
    `codeHash` VARCHAR(64) NOT NULL,
    `clientId` VARCHAR(255) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `redirectUri` VARCHAR(500) NOT NULL,
    `codeChallenge` VARCHAR(128) NOT NULL,
    `scope` VARCHAR(200) NOT NULL,
    `expiresAt` DATETIME(3) NOT NULL,
    `usedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `oauthcode_userId_idx`(`userId`),
    PRIMARY KEY (`codeHash`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `oauthgrant` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `clientId` VARCHAR(255) NOT NULL,
    `scope` VARCHAR(200) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `lastUsedAt` DATETIME(3) NULL,
    `revokedAt` DATETIME(3) NULL,

    INDEX `oauthgrant_userId_revokedAt_idx`(`userId`, `revokedAt`),
    INDEX `oauthgrant_clientId_idx`(`clientId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `oauthtoken` (
    `tokenHash` VARCHAR(64) NOT NULL,
    `grantId` VARCHAR(191) NOT NULL,
    `type` VARCHAR(10) NOT NULL,
    `expiresAt` DATETIME(3) NOT NULL,
    `usedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `oauthtoken_grantId_idx`(`grantId`),
    INDEX `oauthtoken_expiresAt_idx`(`expiresAt`),
    PRIMARY KEY (`tokenHash`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `oauthcode` ADD CONSTRAINT `oauthcode_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `user`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `oauthgrant` ADD CONSTRAINT `oauthgrant_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `user`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `oauthgrant` ADD CONSTRAINT `oauthgrant_clientId_fkey` FOREIGN KEY (`clientId`) REFERENCES `oauthclient`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `oauthtoken` ADD CONSTRAINT `oauthtoken_grantId_fkey` FOREIGN KEY (`grantId`) REFERENCES `oauthgrant`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

