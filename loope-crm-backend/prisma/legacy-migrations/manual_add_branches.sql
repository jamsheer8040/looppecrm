-- Historical partial migration, retained for reference only.
-- Do not apply after the full initial baseline.
-- Create branch table first
CREATE TABLE branch (
  id VARCHAR(191) NOT NULL,
  name VARCHAR(191) NOT NULL,
  code VARCHAR(191) NOT NULL,
  color VARCHAR(191) NOT NULL,
  isActive BOOLEAN NOT NULL DEFAULT true,
  createdAt DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updatedAt DATETIME(3) NOT NULL,
  UNIQUE INDEX branch_code_key (code),
  PRIMARY KEY (id)
);

-- Insert a default branch for existing data
INSERT INTO branch (id, name, code, color, isActive, createdAt, updatedAt)
VALUES ('branch_default', 'Main Branch', 'HQ', '#6366F1', true, NOW(), NOW());

-- Add branchId columns as nullable first
ALTER TABLE user ADD COLUMN branchId VARCHAR(191) NULL;
ALTER TABLE lead ADD COLUMN branchId VARCHAR(191) NOT NULL DEFAULT 'branch_default';
ALTER TABLE deal ADD COLUMN branchId VARCHAR(191) NOT NULL DEFAULT 'branch_default';
ALTER TABLE quote ADD COLUMN branchId VARCHAR(191) NOT NULL DEFAULT 'branch_default';
ALTER TABLE salesorder ADD COLUMN branchId VARCHAR(191) NOT NULL DEFAULT 'branch_default';
ALTER TABLE customer ADD COLUMN branchId VARCHAR(191) NOT NULL DEFAULT 'branch_default';
ALTER TABLE chatthread ADD COLUMN branchId VARCHAR(191) NOT NULL DEFAULT 'branch_default';
ALTER TABLE task ADD COLUMN branchId VARCHAR(191) NOT NULL DEFAULT 'branch_default';
ALTER TABLE pipelinestage ADD COLUMN branchId VARCHAR(191) NOT NULL DEFAULT 'branch_default';

-- Assign all existing non-SUPER users to main branch
-- Note: role column might be using uppercase in DB even if enum is lowercase in prisma
UPDATE user SET branchId = 'branch_default' WHERE role != 'SUPER';

-- Add foreign key constraints
ALTER TABLE user ADD CONSTRAINT User_branchId_fkey
  FOREIGN KEY (branchId) REFERENCES branch(id) ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE lead ADD CONSTRAINT Lead_branchId_fkey
  FOREIGN KEY (branchId) REFERENCES branch(id) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE deal ADD CONSTRAINT Deal_branchId_fkey
  FOREIGN KEY (branchId) REFERENCES branch(id) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE quote ADD CONSTRAINT Quote_branchId_fkey
  FOREIGN KEY (branchId) REFERENCES branch(id) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE salesorder ADD CONSTRAINT SalesOrder_branchId_fkey
  FOREIGN KEY (branchId) REFERENCES branch(id) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE customer ADD CONSTRAINT Customer_branchId_fkey
  FOREIGN KEY (branchId) REFERENCES branch(id) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE chatthread ADD CONSTRAINT ChatThread_branchId_fkey
  FOREIGN KEY (branchId) REFERENCES branch(id) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE task ADD CONSTRAINT Task_branchId_fkey
  FOREIGN KEY (branchId) REFERENCES branch(id) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE pipelinestage ADD CONSTRAINT PipelineStage_branchId_fkey
  FOREIGN KEY (branchId) REFERENCES branch(id) ON DELETE RESTRICT ON UPDATE CASCADE;

-- Add indexes
CREATE INDEX Lead_branchId_idx ON lead(branchId);
CREATE INDEX Lead_branchId_createdAt_idx ON lead(branchId, createdAt);
CREATE INDEX Deal_branchId_idx ON deal(branchId);
CREATE INDEX Deal_branchId_createdAt_idx ON deal(branchId, createdAt);
CREATE INDEX Quote_branchId_idx ON quote(branchId);
CREATE INDEX SalesOrder_branchId_idx ON salesorder(branchId);
CREATE INDEX SalesOrder_branchId_createdAt_idx ON salesorder(branchId, createdAt);
CREATE INDEX Customer_branchId_idx ON customer(branchId);
CREATE INDEX Task_branchId_idx ON task(branchId);
CREATE INDEX ChatThread_branchId_idx ON chatthread(branchId);
CREATE INDEX PipelineStage_branchId_idx ON pipelinestage(branchId);
