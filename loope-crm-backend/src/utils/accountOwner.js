// A customer's account manager and the owner of its open leads are the same person.
// Lost, archived and converted leads keep the owner they had, so history stays correct.
const { allowedBranchIds } = require('./branchScope');

const isOpen = lead => !['LOST', 'ARCHIVED'].includes(lead.status) && !lead.convertedAt;

const canOwn = (user, branchId) => Boolean(user?.isActive && user.role !== 'EXTERNAL_ENGINEER'
  && (user.role === 'SUPER' || allowedBranchIds(user).includes(branchId)));

// The customer's manager, or null when there is none or they can no longer take leads in this branch.
async function currentManager(db, customerId) {
  const customer = await db.customer.findUnique({ where: { id: customerId }, select: { branchId: true, accountManagerId: true } });
  if (!customer?.accountManagerId) return null;
  const user = await db.user.findUnique({ where: { id: customer.accountManagerId }, include: { allowedBranches: true } });
  return canOwn(user, customer.branchId) ? user : null;
}

async function leadCustomerId(db, lead) {
  let customerId = lead.linkedCustomerId || null;
  for (const leadId of [lead.id, lead.parentLeadId]) {
    if (!customerId && leadId) customerId = (await db.customer.findUnique({ where: { leadId }, select: { id: true } }))?.id || null;
  }
  return customerId;
}

// The person a new deal, quotation or order for this lead starts with: the customer's account manager.
// Before there is a customer, that is the lead owner. Falls back to the signed-in user.
async function usualOwner(db, lead, user) {
  // An agent working on a lead given to them keeps its deals and quotations, even when someone else manages the customer.
  if (user.role === 'AGENT' && lead.assignedToId === user.id) return user.id;
  const customerId = await leadCustomerId(db, lead);
  if (customerId) return (await currentManager(db, customerId))?.id || user.id;
  if (!lead.assignedToId || lead.assignedToId === user.id) return user.id;
  const owner = await db.user.findUnique({ where: { id: lead.assignedToId }, include: { allowedBranches: true } });
  return canOwn(owner, lead.branchId) ? owner.id : user.id;
}

// Open deals, quotations, orders and AMC contracts (also expired ones that can still be renewed) follow the owner. Those given to someone else, and finished ones, stay as they are.
async function moveVouchers(tx, { lead, customerId = null, from, to }) {
  const current = from || null;
  if (current === (to || null)) return;
  await tx.deal.updateMany({ where: { lead, status: 'OPEN', ownerId: current }, data: { ownerId: to || null } });
  await tx.quote.updateMany({ where: { lead, status: { notIn: ['REJECTED', 'EXPIRED'] }, orderedAt: null, assignedToId: current }, data: { assignedToId: to || null } });
  if (!customerId) return;
  await tx.amccontract.updateMany({ where: { customerId, ownerId: current, OR: [{ status: { in: ['DRAFT', 'ACTIVE'] } }, { status: 'EXPIRED', renewedTo: { is: null } }] }, data: { ownerId: to || null, revision: { increment: 1 } } });
  await tx.salesorder.updateMany({ where: { customerId, status: { notIn: ['COMPLETED', 'CANCELLED'] }, assignedToId: current }, data: { assignedToId: to || null } });
}

/**
 * Save the account manager and hand over the customer's open leads. Call inside a transaction.
 * exceptLeadId: a lead the caller is saving itself. Returns how many leads moved.
 */
async function setAccountManager(tx, { customerId, userId, actorId, exceptLeadId = null, previousId }) {
  const from = previousId !== undefined ? previousId : (await tx.customer.findUnique({ where: { id: customerId }, select: { accountManagerId: true } }))?.accountManagerId;
  const customer = await tx.customer.update({ where: { id: customerId }, data: { accountManagerId: userId }, select: { id: true, leadId: true } });
  await moveVouchers(tx, { lead: { OR: [{ linkedCustomerId: customerId }, { customer: { id: customerId } }] }, customerId, from, to: userId });
  const leads = await tx.lead.findMany({
    where: {
      AND: [
        { OR: [{ linkedCustomerId: customer.id }, ...(customer.leadId ? [{ id: customer.leadId }] : [])] },
        { OR: [{ assignedToId: null }, { assignedToId: { not: userId } }] }
      ],
      status: { notIn: ['LOST', 'ARCHIVED'] }, convertedAt: null,
      ...(exceptLeadId ? { id: { not: exceptLeadId } } : {})
    },
    select: { id: true, assignedTo: { select: { name: true } } }
  });
  if (!leads.length) return 0;
  // The new revision makes anyone with an old copy of the lead open refresh before saving.
  await tx.lead.updateMany({ where: { id: { in: leads.map(l => l.id) } }, data: { assignedToId: userId, revision: { increment: 1 } } });
  const next = userId ? await tx.user.findUnique({ where: { id: userId }, select: { name: true } }) : null;
  await tx.activity.createMany({ data: leads.map(l => ({
    leadId: l.id, userId: actorId, type: 'NOTE', title: 'Account Manager Changed',
    description: `Lead moved from ${l.assignedTo?.name || 'Unassigned'} to ${next?.name || 'Unassigned'} with the customer account`
  })) });
  return leads.length;
}

// The first person given a lead, deal, quotation or order becomes the owner of a customer (or lead) without one.
// It never replaces an owner. Engineers work on orders but do not own customers.
async function claimOwner(tx, { leadId = null, customerId = null, userId, actorId }) {
  if (!userId) return false;
  const person = await tx.user.findUnique({ where: { id: userId }, include: { allowedBranches: true } });
  if (!person || person.role === 'ENGINEER') return false;
  const lead = leadId ? await tx.lead.findUnique({ where: { id: leadId }, select: { id: true, branchId: true, status: true, convertedAt: true, assignedToId: true, linkedCustomerId: true, parentLeadId: true } }) : null;
  const account = customerId || (lead && await leadCustomerId(tx, lead));
  if (account) {
    if (await currentManager(tx, account)) return false;
    const customer = await tx.customer.findUnique({ where: { id: account }, select: { branchId: true } });
    if (!canOwn(person, customer?.branchId)) return false;
    await setAccountManager(tx, { customerId: account, userId, actorId });
    return true;
  }
  if (!lead || lead.assignedToId || !isOpen(lead) || !canOwn(person, lead.branchId)) return false;
  const claimed = await tx.lead.updateMany({ where: { id: lead.id, assignedToId: null }, data: { assignedToId: userId, revision: { increment: 1 } } });
  if (!claimed.count) return false;
  await moveVouchers(tx, { lead: { id: lead.id }, from: null, to: userId });
  await tx.activity.createMany({ data: [{ leadId: lead.id, userId: actorId, type: 'NOTE', title: 'Lead Owner Set', description: `${person.name} became the owner with the first assignment` }] });
  return true;
}

// For a record that is already saved, so a problem here must not fail it.
async function setFirstOwner(prisma, input) {
  if (!input.userId) return;
  try { await prisma.$transaction(tx => claimOwner(tx, input)); }
  catch (err) { console.error('[Owner] Could not set the first owner:', err.message); }
}

module.exports = { claimOwner, setFirstOwner, usualOwner, moveVouchers, isOpen, canOwn, currentManager, leadCustomerId, setAccountManager };
