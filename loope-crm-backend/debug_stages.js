const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  const stages = await prisma.pipelineStage.findMany({
    orderBy: { order: 'asc' }
  });
  console.log('--- Pipeline Stages ---');
  stages.forEach(s => {
    console.log(`[${s.id}] ${s.name} (order: ${s.order}, prob: ${s.probability})`);
  });
  await prisma.$disconnect();
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
