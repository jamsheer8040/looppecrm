const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');

const prisma = new PrismaClient();

async function main() {
  console.log('Start seeding...');

  // 0. Seed Branches
  console.log('Seeding Branches...');
  const branches = [
    { id: 'branch_default', name: 'Dubai HQ', code: 'DXB', color: '#6366F1' },
    { id: 'branch_oman', name: 'Oman Branch', code: 'OMN', color: '#8B5CF6' },
  ];

  for (const branch of branches) {
    await prisma.branch.upsert({
      where: { id: branch.id },
      update: { name: branch.name, code: branch.code, color: branch.color },
      create: branch
    });
  }

  // Cleanup Abu Dhabi placeholder if orphaned
  try {
    // Delete dependent stages first
    await prisma.pipelinestage.deleteMany({ where: { branchId: 'branch_auh' } });
    await prisma.branch.delete({ where: { id: 'branch_auh' } });
    console.log('Removed orphaned Abu Dhabi branch and its stages.');
  } catch (e) {
    // Ignore if not found
  }

  // 1. Seed Default Pipeline
  console.log('Seeding Default Pipeline...');
  const defaultPipeline = await prisma.pipeline.upsert({
    where: { id: 'default-pipeline' },
    update: { updatedAt: new Date() },
    create: {
      id: 'default-pipeline',
      name: 'Standard Sales Pipeline',
      isDefault: true,
      updatedAt: new Date()
    }
  });

  // 2. Seed Pipeline Stages
  const stages = [
    { key: 'discovery', name: 'Discovery', order: 1, probability: 10, color: '#6366F1' },
    { key: 'proposal', name: 'Proposal', order: 2, probability: 30, color: '#8B5CF6' },
    { key: 'negotiation', name: 'Negotiation', order: 3, probability: 60, color: '#F59E0B' },
    { key: 'confirmed_po', name: 'Confirmed PO', order: 4, probability: 100, color: '#10B981' },
  ];

  console.log('Seeding Pipeline Stages for all branches...');
  for (const branch of branches) {
    for (const stage of stages) {
      // Keep deterministic IDs based on key
      const stageId = branch.id === 'branch_default' 
        ? `stage_${stage.key}` 
        : `stage_${stage.key}_${branch.code.toLowerCase()}`;

      await prisma.pipelinestage.upsert({
        where: { id: stageId },
        update: {
          pipelineId: defaultPipeline.id,
          branchId: branch.id,
          order: stage.order,
          probability: stage.probability,
          color: stage.color,
          updatedAt: new Date()
        },
        create: {
          id: stageId,
          name: stage.name,
          pipelineId: defaultPipeline.id,
          branchId: branch.id,
          order: stage.order,
          probability: stage.probability,
          color: stage.color,
          updatedAt: new Date()
        },
      });
    }
  }

  // Link any orphaned stages in DB to default pipeline (if any remain)
  // Removed problematic branchId: null check since branchId is non-nullable in schema

  // 3. Seed Execution Stage Templates
  const executionStages = [
    { name: 'Order Received', order: 1 },
    { name: 'Processing', order: 2 },
    { name: 'Quality Check', order: 3 },
    { name: 'Shipping', order: 4 },
    { name: 'Delivered', order: 5 },
  ];

  console.log('Seeding Execution Stage Templates...');
  for (const branch of branches) {
    for (const stage of executionStages) {
      const templateId = `exec_template_${stage.name.toLowerCase().replace(/ /g, '_')}_${branch.code.toLowerCase()}`;
      await prisma.executionstagetemplate.upsert({
        where: { id: templateId },
        update: {
          name: stage.name,
          order: stage.order,
          branchId: branch.id,
          updatedAt: new Date()
        },
        create: {
          id: templateId,
          name: stage.name,
          order: stage.order,
          branchId: branch.id
        }
      });
    }
  }

  // 4. Seed Users
  const users = [
    {
      email: 'looppe@loopecrm.com',
      name: 'Looppe',
      role: 'SUPER',
      password: 'Super@1234',
      branchId: null,
    },
    {
      email: 'admin@loopecrm.com',
      name: 'Dubai Admin',
      role: 'ADMIN',
      password: 'Admin@1234',
      branchId: 'branch_default',
    },
    {
      email: 'manager@loopecrm.com',
      name: 'Sales Manager',
      role: 'MANAGER',
      password: 'Manager@1234',
      branchId: 'branch_default',
    },
    {
      email: 'agent@loopecrm.com',
      name: 'Sales Agent',
      role: 'AGENT',
      password: 'Agent@1234',
      branchId: 'branch_default',
    },
  ];

  console.log('Seeding Users and Branch Access...');
  for (const user of users) {
    const passwordHash = await bcrypt.hash(user.password, 10);
    const dbUser = await prisma.user.upsert({
      where: { email: user.email },
      update: {
        role: user.role,
        branchId: user.branchId,
        updatedAt: new Date()
      },
      create: {
        email: user.email,
        name: user.name,
        role: user.role,
        passwordHash,
        branchId: user.branchId,
      },
    });

    // Populate userbranch records
    const targetBranchIds = user.role === 'SUPER' || user.email === 'admin@loopecrm.com'
      ? ['branch_default', 'branch_oman']
      : (user.branchId ? [user.branchId] : ['branch_default']);

    for (const bId of targetBranchIds) {
      await prisma.userbranch.upsert({
        where: { userId_branchId: { userId: dbUser.id, branchId: bId } },
        update: {},
        create: { userId: dbUser.id, branchId: bId }
      });
    }
  }

  console.log('Seeding finished.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
