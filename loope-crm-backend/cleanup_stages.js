const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function fullCleanup() {
  console.log('Cleaning up duplicate stages across all branches...');

  const branches = await prisma.branch.findMany();

  for (const branch of branches) {
    const isDefault = branch.id === 'branch_default';
    const suffix = isDefault ? '' : `_${branch.code.toLowerCase()}`;

    const canonicalStages = [
      { id: `stage_discovery${suffix}`, name: 'Discovery', order: 1, prob: 10, color: '#6366F1' },
      { id: `stage_proposal${suffix}`, name: 'Proposal', order: 2, prob: 30, color: '#8B5CF6' },
      { id: `stage_negotiation${suffix}`, name: 'Negotiation', order: 3, prob: 60, color: '#F59E0B' },
      { id: `stage_confirmed_po${suffix}`, name: 'Confirmed PO', order: 4, prob: 100, color: '#10B981' }
    ];

    // Ensure canonical stages exist
    for (const c of canonicalStages) {
      await prisma.pipelinestage.upsert({
        where: { id: c.id },
        update: { name: c.name, order: c.order, probability: c.prob, color: c.color, branchId: branch.id, pipelineId: 'default-pipeline' },
        create: { id: c.id, name: c.name, order: c.order, probability: c.prob, color: c.color, branchId: branch.id, pipelineId: 'default-pipeline' }
      });
    }

    // Fetch all stages for branch
    const allBranchStages = await prisma.pipelinestage.findMany({
      where: { branchId: branch.id }
    });

    const canonicalIds = canonicalStages.map(c => c.id);

    for (const s of allBranchStages) {
      if (!canonicalIds.includes(s.id)) {
        // Map s to appropriate canonical stage based on order or name
        let targetId = canonicalStages[0].id;
        if (s.order === 2 || s.name.toLowerCase().includes('proposal') || s.name.toLowerCase().includes('quote')) {
          targetId = canonicalStages[1].id;
        } else if (s.order === 3 || s.name.toLowerCase().includes('negotiat')) {
          targetId = canonicalStages[2].id;
        } else if (s.order >= 4 || s.name.toLowerCase().includes('closing') || s.name.toLowerCase().includes('confirmed')) {
          targetId = canonicalStages[3].id;
        }

        console.log(`Reassigning deals from duplicate stage "${s.name}" (${s.id}) to canonical stage (${targetId})...`);
        await prisma.deal.updateMany({
          where: { stageId: s.id },
          data: { stageId: targetId }
        });

        console.log(`Deleting duplicate stage ${s.id}...`);
        await prisma.pipelinestage.delete({ where: { id: s.id } });
      }
    }
  }

  // Print final clean state
  console.log('\n--- FINAL CLEAN PIPELINE STAGES ---');
  const finalStages = await prisma.pipelinestage.findMany({
    orderBy: [{ branchId: 'asc' }, { order: 'asc' }]
  });
  finalStages.forEach(s => {
    console.log(`[Branch: ${s.branchId}] ID: ${s.id} | Name: "${s.name}" | Order: ${s.order}`);
  });

  await prisma.$disconnect();
}

fullCleanup().catch(err => {
  console.error('Error during full cleanup:', err);
  process.exit(1);
});
