const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const { assertBranchAccess } = require('../utils/branchScope');
const { claimOwner, setAccountManager, moveVouchers } = require('../utils/accountOwner');
const fail = (message, statusCode = 400) => { throw { statusCode, message }; };

// What can be taken: its table, who it belongs to, and the permission that lets someone work on it.
const TYPES = {
  lead: { table: 'lead', field: 'assignedToId', module: 'leads', name: 'lead' },
  customer: { table: 'customer', field: 'accountManagerId', module: 'customers', name: 'customer' },
  deal: { table: 'deal', field: 'ownerId', module: 'deals', name: 'deal' },
  quote: { table: 'quote', field: 'assignedToId', module: 'quotes', name: 'quotation' },
  order: { table: 'salesorder', field: 'assignedToId', module: 'orders', name: 'order' },
  contract: { table: 'amccontract', field: 'ownerId', module: 'contracts', name: 'contract' }
};

/**
 * Take an unassigned record. If its customer has no owner yet, this first assignment makes the person the owner.
 */
async function take(typeName, id, user) {
  const type = Object.hasOwn(TYPES, typeName) ? TYPES[typeName] : fail('This cannot be taken', 404);
  if (!['SUPER', 'ADMIN', 'MANAGER', 'AGENT'].includes(user.role)) fail('Only sales staff can take this', 403);
  if (user.role !== 'SUPER') {
    const { effectivePermissions } = await require('./privilege.service').getUserPermissions(user.id);
    const rules = effectivePermissions[type.module] || {};
    if (!rules.edit && !(typeName === 'order' && rules.update_stage) && !(typeName === 'contract' && rules.create)) fail(`You do not have permission to work on this ${type.name}`, 403);
  }
  return prisma.$transaction(async tx => {
    const record = await tx[type.table].findUnique({ where: { id } });
    if (!record) fail(`This ${type.name} was not found`, 404);
    assertBranchAccess(record, user);
    if (record[type.field] === user.id) return { id, taken: false };
    if (typeName === 'customer') {
      const claimed = await tx.customer.updateMany({ where: { id, accountManagerId: null }, data: { accountManagerId: user.id } });
      if (!claimed.count) fail('Someone else already has this customer. Refresh the page.', 409);
      await setAccountManager(tx, { customerId: id, userId: user.id, actorId: user.id, previousId: null });
      return { id, taken: true };
    }
    // Only the first of two people clicking at once gets it.
    const claimed = await tx[type.table].updateMany({ where: { id, [type.field]: null }, data: { [type.field]: user.id, ...(['lead', 'contract'].includes(typeName) ? { revision: { increment: 1 } } : {}) } });
    if (!claimed.count) fail(`Someone else already has this ${type.name}. Refresh the page.`, 409);
    const leadId = typeName === 'lead' ? id : record.leadId || null;
    if (typeName === 'lead') {
      await tx.activity.createMany({ data: [{ leadId: id, userId: user.id, type: 'NOTE', title: 'Lead Taken', description: 'Took this unassigned lead' }] });
      // The deals and quotations nobody has yet come with the lead.
      await moveVouchers(tx, { lead: { id }, from: null, to: user.id });
    }
    if (typeName === 'contract') await tx.amcevent.create({ data: { contractId: id, actorId: user.id, kind: 'UPDATED', message: 'Took this unassigned contract' } });
    await claimOwner(tx, { leadId, customerId: record.customerId || null, userId: user.id, actorId: user.id });
    return { id, taken: true };
  });
}

module.exports = { take };
