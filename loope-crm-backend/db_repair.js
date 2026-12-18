const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  console.log('Repairing Pipeline Stages...');

  // 1. Get all stages
  const existingStages = await prisma.pipelineStage.findMany();
  
  // 2. Clear all stages (since we'll recreate them specifically)
  // Check if any deals exist first to avoid FK errors
  const dealCount = await prisma.deal.count();
  if (dealCount > 0) {
    console.log(`Deals found: ${dealCount}. Reassigning deals to a temporary stage before clearing...`);
    // Create a temp stage
    const tempStage = await prisma.pipelineStage.create({
        data: { id: 'temp-maintenance', name: 'Maintenance', order: 99, probability: 0 }
    });
    await prisma.deal.updateMany({
        data: { stageId: tempStage.id }
    });
  }

  // Delete all stages except temp
  await prisma.pipelineStage.deleteMany({
    where: { id: { not: 'temp-maintenance' } }
  });

  // 3. Define target stages
  const targetStages = [
    { name: 'Discovery', order: 1, probability: 10, color: '#6366F1' },
    { name: 'Proposal', order: 2, probability: 30, color: '#8B5CF6' },
    { name: 'Negotiation', order: 3, probability: 60, color: '#F59E0B' },
    { name: 'Closing', order: 4, probability: 90, color: '#10B981' }
  ];

  console.log('Recreating stages...');
  const newStages = [];
  for (const s of targetStages) {
    const created = await prisma.pipelineStage.create({ data: s });
    newStages.push(created);
  }

  // 4. Reassign deals to first stage (Discovery)
  if (dealCount > 0) {
    await prisma.deal.updateMany({
        data: { stageId: newStages[0].id }
    });
    // Delete temp stage
    await prisma.pipelineStage.delete({ where: { id: 'temp-maintenance' } });
  }

  console.log('Database repair complete.');
  await prisma.$disconnect();
}

main().catch(err => {
    console.error(err);
    process.exit(1);
});
