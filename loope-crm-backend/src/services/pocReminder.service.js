const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const { dubaiDay, dateKey } = require('../utils/leadLifecycle');
const { emitToUser } = require('../socket');
const { getUserPermissions } = require('./privilege.service');
async function processReminders(now = new Date()) {
  const today = dubaiDay(now);
  const tomorrow = dateKey(new Date(new Date(`${today}T00:00:00Z`).getTime() + 86400000));
  let cursor; let sent = 0;
  while (true) {
    const items = await prisma.poc.findMany({ where: { assignedToId: { not: null }, status: { in: ['PLANNED', 'IN_PROGRESS'] }, plannedEndDate: { lte: new Date(`${tomorrow}T00:00:00Z`) } },
      orderBy: { id: 'asc' }, take: 100, ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}) });
    for (const item of items) {
      const kind = dateKey(item.plannedEndDate) > today ? 'DAY_BEFORE' : 'DUE';
      const recipient = await prisma.user.findUnique({ where: { id: item.assignedToId }, include: { allowedBranches: true } });
      if (!recipient?.isActive) continue;
      if (recipient.role !== 'SUPER') {
        const rules = (await getUserPermissions(recipient.id)).effectivePermissions.pocs;
        if (!rules?.view || !require('../utils/branchScope').allowedBranchIds(recipient).includes(item.branchId)) continue;
      }
      try {
        const notification = await prisma.$transaction(async tx => {
          // Lock against concurrent completion, date edits and reminder workers.
          await tx.$queryRaw`SELECT id FROM poc WHERE id = ${item.id} FOR UPDATE`;
          const fresh = await tx.poc.findUnique({ where: { id: item.id } });
          if (!fresh || fresh.status === 'COMPLETED' || fresh.assignedToId !== item.assignedToId || dateKey(fresh.plannedEndDate) !== dateKey(item.plannedEndDate)) return null;
          await tx.pocreminder.create({ data: { pocId: item.id, recipientId: item.assignedToId, endDate: item.plannedEndDate, kind } });
          return tx.notification.create({ data: { userId: item.assignedToId, title: kind === 'DAY_BEFORE' ? 'POC ends tomorrow' : 'POC end date reminder',
            message: `${item.title} · Planned end: ${dateKey(item.plannedEndDate)} (Dubai)`, type: 'POC_REMINDER', referenceId: item.id, referenceType: 'POC' } });
        });
        if (notification) { sent++; try { emitToUser(item.assignedToId, 'notification:new', notification); } catch {} }
      } catch (err) { if (err.code !== 'P2002') throw err; }
    }
    if (items.length < 100) break;
    cursor = items[items.length - 1].id;
  }
  return sent;
}
function startReminders() {
  let busy = false;
  const tick = async () => { if (busy) return; busy = true; try { await processReminders(); } catch { console.error('[POC reminders] Could not process reminders; will retry.'); } finally { busy = false; } };
  const timer = setInterval(tick, 60000); timer.unref(); tick();
  return () => clearInterval(timer);
}
module.exports = { processReminders, startReminders };
