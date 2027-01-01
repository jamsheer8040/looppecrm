const { test } = require('node:test');
const assert = require('node:assert/strict');
const loadModule = require('./helpers/load-module');
const { claimOwner, usualOwner, moveVouchers } = require('../src/utils/accountOwner');

function world({ manager = null, leadOwner = null, linked = true, role = 'AGENT' } = {}) {
  const users = { sara: { role: 'AGENT' }, omar: { role: 'AGENT' }, eng: { role: 'ENGINEER' } };
  for (const id of Object.keys(users)) Object.assign(users[id], { id, name: id, isActive: true, branchId: 'home', allowedBranches: [] });
  const customer = { id: 'c', branchId: 'home', leadId: 'origin', accountManagerId: manager };
  const lead = { id: 'l', branchId: 'home', status: 'QUALIFIED', convertedAt: null, assignedToId: leadOwner, linkedCustomerId: linked ? 'c' : null, parentLeadId: null, revision: 0 };
  const deal = { id: 'd', branchId: 'home', leadId: 'l', ownerId: null };
  const moves = [];
  const table = (row, name) => ({
    findUnique: async ({ where }) => (where.id && where.id !== row.id) || where.leadId ? null : { ...row },
    findMany: async () => (name === 'lead' && row.assignedToId !== customer.accountManagerId ? [{ id: row.id, assignedTo: null }] : []),
    update: async ({ data }) => Object.assign(row, data),
    updateMany: async ({ where, data }) => {
      if (!where.id) { moves.push([name, where, data]); return { count: 0 }; }
      for (const f of ['ownerId', 'assignedToId', 'accountManagerId']) if (f in where && where[f] !== row[f]) return { count: 0 };
      const { revision, ...rest } = data; Object.assign(row, rest); return { count: 1 };
    }
  });
  const db = { user: { findUnique: async ({ where }) => users[where.id] || null }, customer: table(customer, 'customer'), lead: table(lead, 'lead'), deal: table(deal, 'deal'),
    quote: { updateMany: async a => moves.push(['quote', a.where, a.data]) }, salesorder: { updateMany: async a => moves.push(['order', a.where, a.data]) }, amccontract: { updateMany: async a => moves.push(['amc', a.where, a.data]) },
    activity: { createMany: async () => {} }, $transaction: async fn => fn(db) };
  const { take } = loadModule('src/services/take.service.js', { '@prisma/client': { PrismaClient: class { constructor() { return db; } } },
    './privilege.service': { getUserPermissions: async () => ({ effectivePermissions: { deals: { edit: true }, leads: { edit: true }, customers: { edit: true } } }) } });
  return { db, customer, lead, deal, moves, take, as: id => ({ id, role, branchId: 'home' }) };
}

test('The first assignment makes that person the owner of a customer without one, and never replaces an owner', async () => {
  const w = world();
  assert.equal(await claimOwner(w.db, { leadId: 'l', userId: 'omar', actorId: 'boss' }), true);
  assert.equal(w.customer.accountManagerId, 'omar'); assert.equal(w.lead.assignedToId, 'omar');
  assert.equal(await claimOwner(w.db, { leadId: 'l', userId: 'sara', actorId: 'boss' }), false);
  assert.equal(w.customer.accountManagerId, 'omar');
  const p = world({ linked: false });
  await claimOwner(p.db, { leadId: 'l', userId: 'omar', actorId: 'boss' });
  assert.equal(p.lead.assignedToId, 'omar');
  const e = world();
  assert.equal(await claimOwner(e.db, { customerId: 'c', userId: 'eng', actorId: 'boss' }), false);
  assert.equal(e.customer.accountManagerId, null);
});

test('Taking an unassigned deal works once, and gives the customer an owner only when it has none', async () => {
  const w = world();
  assert.deepEqual(await w.take('deal', 'd', w.as('omar')), { id: 'd', taken: true });
  assert.equal(w.deal.ownerId, 'omar'); assert.equal(w.customer.accountManagerId, 'omar');
  await assert.rejects(w.take('deal', 'd', w.as('sara')), { statusCode: 409 });
  assert.equal(w.deal.ownerId, 'omar');
  const m = world({ manager: 'sara', leadOwner: 'sara' });
  await m.take('deal', 'd', m.as('omar'));
  assert.equal(m.deal.ownerId, 'omar'); assert.equal(m.customer.accountManagerId, 'sara');
});

test('Taking a lead or customer needs sales staff of the branch with permission', async () => {
  const w = world();
  await w.take('lead', 'l', w.as('omar')); assert.equal(w.lead.assignedToId, 'omar'); assert.equal(w.customer.accountManagerId, 'omar');
  const c = world(); await c.take('customer', 'c', c.as('omar')); assert.equal(c.customer.accountManagerId, 'omar');
  await assert.rejects(c.take('order', 'o', c.as('omar')), { statusCode: 403 });
  await assert.rejects(c.take('toString', 'x', c.as('omar')), { statusCode: 404 });
  const e = world({ role: 'ENGINEER' }); await assert.rejects(e.take('deal', 'd', e.as('eng')), { statusCode: 403 });
  const f = world(); await assert.rejects(f.take('deal', 'd', { id: 'omar', role: 'AGENT', branchId: 'other' }));
  assert.equal(f.deal.ownerId, null);
});

test('New vouchers start with the customer owner; when the owner changes only open ones of the old owner move', async () => {
  const w = world({ manager: 'sara', leadOwner: 'sara' });
  assert.equal(await usualOwner(w.db, w.lead, { id: 'boss', role: 'MANAGER' }), 'sara');
  assert.equal(await usualOwner(world().db, w.lead, { id: 'boss', role: 'MANAGER' }), 'boss');
  await moveVouchers(w.db, { lead: { id: 'l' }, customerId: 'c', from: 'sara', to: 'omar' });
  assert.deepEqual(w.moves.map(([n, where, data]) => [n, where.ownerId ?? where.assignedToId, data.ownerId ?? data.assignedToId]), [['deal', 'sara', 'omar'], ['quote', 'sara', 'omar'], ['amc', 'sara', 'omar'], ['order', 'sara', 'omar']]);
  assert.equal(w.moves[0][1].status, 'OPEN'); assert.equal(w.moves[1][1].orderedAt, null); assert.deepEqual(w.moves[2][1].OR, [{ status: { in: ['DRAFT', 'ACTIVE'] } }, { status: 'EXPIRED', renewedTo: { is: null } }]);
  assert.deepEqual(w.moves[3][1].status, { notIn: ['COMPLETED', 'CANCELLED'] });
});
