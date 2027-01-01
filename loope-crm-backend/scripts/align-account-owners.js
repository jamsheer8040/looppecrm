// One-off: make each customer's account manager the owner of its open leads.
// A customer without a manager takes its lead owner. Safe to run again: matching records are skipped.
// Usage: node scripts/align-account-owners.js <id of the user to record the change under> [--apply]
const { PrismaClient } = require('@prisma/client');
const { isOpen, setAccountManager } = require('../src/utils/accountOwner');
const prisma = new PrismaClient();
const [actorId] = process.argv.slice(2); const apply = process.argv.includes('--apply');
(async () => {
  if (!actorId || !await prisma.user.findUnique({ where: { id: actorId } })) throw new Error('Give the id of an existing user');
  const customers = await prisma.customer.findMany({ include: { lead: true, linkedLeads: { orderBy: { createdAt: 'desc' } } } });
  for (const c of customers) {
    const leads = [...new Map([c.lead, ...c.linkedLeads].filter(Boolean).map(l => [l.id, l])).values()];
    const open = leads.filter(isOpen);
    const userId = c.accountManagerId || [...open, ...leads].find(l => l.assignedToId)?.assignedToId;
    if (!userId) { console.log('no owner known:', c.name); continue; }
    const differ = open.filter(l => l.assignedToId !== userId).length;
    if (c.accountManagerId === userId && !differ) continue;
    if (apply) await prisma.$transaction(tx => setAccountManager(tx, { customerId: c.id, userId, actorId }));
    console.log(apply ? 'updated:' : 'would update:', c.name, `(${differ} open leads)`);
  }
})().catch(e => { console.error(e.message); process.exitCode = 1; }).finally(() => prisma.$disconnect());
