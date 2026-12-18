const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function check() {
  const stages = await prisma.pipelinestage.findMany({
    orderBy: [{ branchId: 'asc' }, { order: 'asc' }]
  });
  console.log('--- ALL PIPELINE STAGES IN DB ---');
  stages.forEach(s => {
    console.log(`ID: ${s.id} | Name: "${s.name}" | Order: ${s.order} | Branch: ${s.branchId}`);
  });
  await prisma.$disconnect();
}

check();
