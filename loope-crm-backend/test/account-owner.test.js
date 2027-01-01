const { test } = require('node:test');
const assert = require('node:assert/strict');
const loadModule = require('./helpers/load-module');

// Small in-memory CRM: just enough of the database for the owner rules.
function world({ manager = 'sara', inactive = [], role = 'ADMIN', assign = true } = {}) {
  const users = Object.fromEntries(['boss', 'sara', 'omar', 'ext'].map(id => [id, { id, name: id, role: id === 'ext' ? 'EXTERNAL_ENGINEER' : 'AGENT', branchId: 'home', isActive: !inactive.includes(id), allowedBranches: [] }]));
  users.away = { id: 'away', name: 'away', role: 'AGENT', branchId: 'other', isActive: true, allowedBranches: [] };
  const customer = { id: 'c1', name: 'Al Noor', branchId: 'home', leadId: 'origin', status: 'APPROVED', accountManagerId: manager };
  const lead = (id, extra = {}) => ({ id, company: 'Al Noor', branchId: 'home', status: 'QUALIFIED', revision: 0, scheduleRevision: 0, score: 0, convertedAt: null, linkedCustomerId: 'c1', parentLeadId: 'origin', assignedToId: 'sara', ...extra });
  const leads = { origin: lead('origin', { linkedCustomerId: null, parentLeadId: null }), open: lead('open'), lost: lead('lost', { status: 'LOST', closureReason: 'Budget' }), sold: lead('sold', { convertedAt: new Date() }), alone: lead('alone', { linkedCustomerId: null, parentLeadId: null }) };
  const notes = []; const notices = [];
  const patch = (row, data) => { for (const [k, v] of Object.entries(data)) row[k] = v?.increment ? row[k] + v.increment : v; return row; };
  const full = row => row && { ...row, linkedCustomer: row.linkedCustomerId ? customer : null, customer: row.id === 'origin' ? customer : null };
  const db = {
    user: { findUnique: async ({ where }) => users[where.id] || null },
    customer: { findUnique: async () => ({ ...customer }), update: async ({ data }) => ({ ...patch(customer, data) }) },
    lead: {
      findUnique: async ({ where }) => full(leads[where.id]) || null,
      findMany: async ({ where }) => {
        if (!where.AND) return []; // related leads on the lead page
        const next = where.AND[1].OR[1].assignedToId.not;
        return Object.values(leads).filter(l => (l.linkedCustomerId === 'c1' || l.id === 'origin') && !where.status.notIn.includes(l.status) && !l.convertedAt && l.assignedToId !== next && l.id !== where.id?.not)
          .map(l => ({ id: l.id, assignedTo: users[l.assignedToId] }));
      },
      updateMany: async ({ where, data }) => { const ids = where.id.in || [where.id]; ids.forEach(id => patch(leads[id], data)); return { count: ids.length }; },
      create: async ({ data }) => (leads.fresh = { id: 'fresh', convertedAt: null, ...data })
    },
    activity: { create: async () => {}, createMany: async ({ data }) => notes.push(...data) },
    leadstatushistory: { create: async () => {} },
    deal: { updateMany: async () => ({ count: 0 }) }, quote: { updateMany: async () => ({ count: 0 }) }, salesorder: { updateMany: async () => ({ count: 0 }) }, amccontract: { updateMany: async () => ({ count: 0 }) },
    $transaction: async fn => fn(db)
  };
  const prisma = { PrismaClient: class { constructor() { return db; } } };
  const leadService = loadModule('src/services/lead.service.js', {
    '@prisma/client': prisma, './settings.service': { getLeadConfig: async () => null }, '../utils/eventBus': { emit() {} },
    './privilege.service': { getUserPermissions: async () => ({ effectivePermissions: { leads: { create: true, view: true, edit: true, assign, scope: 'ALL' } } }) },
    './notification.service': { createNotification: async (userId, n) => notices.push([userId, n.referenceType]) }
  });
  const customerService = loadModule('src/services/customer.service.js', { '@prisma/client': prisma, './lead.service': leadService });
  return { leadService, customerService, customer, leads, notes, notices, user: { id: 'boss', role, branchId: 'home' } };
}
const owners = w => Object.fromEntries(Object.entries(w.leads).map(([k, l]) => [k, l.assignedToId]));

test('Changing the owner on a customer lead changes the account manager and the other open leads only', async () => {
  const w = world();
  await w.leadService.updateLead('open', { assignedToId: 'omar' }, w.user);
  assert.equal(w.customer.accountManagerId, 'omar');
  assert.deepEqual(owners(w), { origin: 'omar', open: 'omar', lost: 'sara', sold: 'sara', alone: 'sara' });
  assert.equal(w.leads.origin.revision, 1);
  assert.equal(w.notes.length, 1);
  assert.deepEqual(w.notices, [['omar', 'CUSTOMER']]);
});

test('Changing the account manager on the customer moves its open leads', async () => {
  const w = world();
  await w.customerService.updateCustomer('c1', { accountManagerId: 'omar' }, w.user);
  assert.equal(w.customer.accountManagerId, 'omar');
  assert.deepEqual(owners(w), { origin: 'omar', open: 'omar', lost: 'sara', sold: 'sara', alone: 'sara' });
  assert.deepEqual(w.notices, [['omar', 'CUSTOMER']]);
});

test('A lead without a customer, or a closed one, changes owner alone', async () => {
  const w = world();
  await w.leadService.updateLead('alone', { assignedToId: 'omar' }, w.user);
  await w.leadService.updateLead('lost', { assignedToId: 'omar' }, w.user);
  assert.equal(w.customer.accountManagerId, 'sara');
  assert.deepEqual(owners(w), { origin: 'sara', open: 'sara', lost: 'omar', sold: 'sara', alone: 'omar' });
});

test('A reopened lead goes to the current account manager', async () => {
  const w = world({ manager: 'omar' });
  await w.leadService.updateLead('lost', { status: 'CONTACTED' }, w.user);
  assert.equal(w.leads.lost.assignedToId, 'omar');
});

test('A new lead goes to the account manager; without an active one its owner becomes the manager', async () => {
  const input = { company: 'Al Noor', phone: '0501112222', linkedCustomerId: 'c1' };
  const w = world();
  assert.equal((await w.leadService.createLead({ ...input }, w.user)).assignedToId, 'sara');
  assert.equal(w.customer.accountManagerId, 'sara');
  for (const setup of [{ manager: null }, { inactive: ['sara'] }]) {
    const x = world(setup);
    assert.equal((await x.leadService.createLead({ ...input, assignedToId: 'omar' }, x.user)).assignedToId, 'omar');
    assert.equal(x.customer.accountManagerId, 'omar');
    assert.equal(x.leads.open.assignedToId, 'omar');
  }
});

test('Only people allowed to assign leads can change the account manager, and only to staff of the branch', async () => {
  for (const setup of [{ role: 'AGENT' }, { assign: false }]) {
    const w = world(setup);
    await assert.rejects(w.customerService.updateCustomer('c1', { accountManagerId: 'omar' }, w.user), { statusCode: 403 });
    assert.equal(w.customer.accountManagerId, 'sara');
  }
  const w = world({ inactive: ['omar'] });
  for (const id of ['omar', 'ext', 'away', 'nobody']) {
    await assert.rejects(w.customerService.updateCustomer('c1', { accountManagerId: id }, w.user), { statusCode: 400 });
  }
  // Other customer details stay editable without the assign permission.
  const x = world({ assign: false });
  await x.customerService.updateCustomer('c1', { accountManagerId: 'sara', name: 'Al Noor 2' }, x.user);
  assert.equal(x.customer.name, 'Al Noor 2');
});

test('A customer lead can be left unassigned or given to someone else when it is created', async () => {
  const input = { company: 'Al Noor', phone: '0501112222', linkedCustomerId: 'c1' };
  const w = world();
  assert.equal((await w.leadService.createLead({ ...input, assignedToId: null }, w.user)).assignedToId, null);
  assert.equal(w.customer.accountManagerId, 'sara'); assert.equal(w.leads.open.assignedToId, 'sara'); assert.equal(w.notices.length, 0);
  await w.leadService.createLead({ ...input, assignedToId: 'omar' }, w.user);
  assert.equal(w.customer.accountManagerId, 'omar'); assert.equal(w.leads.open.assignedToId, 'omar');
  const agent = world({ role: 'AGENT' });
  await assert.rejects(agent.leadService.createLead({ company: 'X', phone: '0501112223', assignedToId: null }, agent.user), { statusCode: 403 });
});

test('Unassigning one lead keeps the account manager, and giving it back moves nothing else', async () => {
  const w = world();
  await w.leadService.updateLead('open', { assignedToId: null }, w.user);
  assert.equal(w.customer.accountManagerId, 'sara'); assert.equal(w.leads.origin.assignedToId, 'sara'); assert.equal(w.leads.open.assignedToId, null);
  w.leads.origin.assignedToId = null;
  await w.leadService.updateLead('open', { assignedToId: 'sara' }, w.user);
  assert.equal(w.leads.open.assignedToId, 'sara'); assert.equal(w.leads.origin.assignedToId, null);
});
