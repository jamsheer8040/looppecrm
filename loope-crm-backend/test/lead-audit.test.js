const { test } = require('node:test');
const assert = require('node:assert/strict');
const loadModule = require('./helpers/load-module');

function fixture(owner = 'actor') {
  let lead = { id: 'lead', branchId: 'home', assignedToId: owner, status: 'NEW', company: 'Example' };
  const writes = [];
  const db = {
    lead: {
      findUnique: async () => lead,
      create: async args => { writes.push(['lead', args.data]); if (args.data.activities?.create) writes.push(['activity', { ...args.data.activities.create, leadId: lead.id }]); lead = { ...lead, ...args.data }; return lead; },
      update: async args => { writes.push(['lead', args.data]); if (args.data.activities?.create) writes.push(['activity', { ...args.data.activities.create, leadId: lead.id }]); lead = { ...lead, ...args.data }; return lead; },
    },
    customer: { create: async args => { writes.push(['customer', args.data]); return { id: 'customer' }; } },
    activity: { create: async args => { writes.push(['activity', args.data]); return args.data; } },
    user: { findUnique: async ({ where }) => ({ id: where.id, isActive: true, branchId: 'home' }) },
  };
  const dependencies = { '@prisma/client': { PrismaClient: class { constructor() { return db; } } } };
  db.$transaction = callback => callback(db);
  db.lead.updateMany = async args => { await db.lead.update(args); return { count: 1 }; };
  db.leadstatushistory = { create: async args => args.data };
  const activity = loadModule('src/services/activity.service.js', dependencies);
  const service = loadModule('src/services/lead.service.js', {
    ...dependencies,
    './activity.service': activity,
    './settings.service': { getLeadConfig: async () => null },
    './privilege.service': { getUserPermissions: async () => ({ effectivePermissions: { leads: { create: true, view: true, edit: true, assign: true, scope: 'ALL' } } }) },
    '../utils/eventBus': { emit() {} },
  });
  return { service, writes };
}

for (const [role, assignedToId] of [['AGENT', 'actor'], ['ADMIN', 'another']]) {
  test(`${role}: lead creation and status change retain audit logging`, async () => {
    const { service, writes } = fixture();
    const actor = { id: 'actor', role, branchId: 'home' };
    await service.createLead({ company: 'Example', phone: '0500001001', assignedToId }, actor);
    assert.equal(writes.some(([model]) => model === 'customer'), false);
    await service.changeLeadStatus('lead', 'CONTACTED', actor);
    const logs = writes.filter(([model]) => model === 'activity').map(([, data]) => data);
    assert.deepEqual(logs.map(log => [log.userId, log.leadId, log.title]), [
      ['actor', 'lead', 'Lead Created'], ['actor', 'lead', 'Status Updated'],
    ]);
  });
}

test('Agent ownership violations reject before creating/updating a lead and its audit log', async () => {
  const { service, writes } = fixture('another');
  const actor = { id: 'actor', role: 'AGENT', branchId: 'home' };
  await assert.rejects(service.createLead({ company: 'Example', phone: '0500001001', assignedToId: 'another' }, actor), { statusCode: 403 });
  await assert.rejects(service.changeLeadStatus('lead', 'CONTACTED', actor), { statusCode: 403 });
  assert.equal(writes.length, 0);
});
