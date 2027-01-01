const { test } = require('node:test');
const assert = require('node:assert/strict');
const loadModule = require('./helpers/load-module');
const withMoney = require('./helpers/with-money');

function fixture({ branchId = 'home', assignedToId = 'u', stageBranch = branchId, discovery = true } = {}) {
  const writes = [];
  const searches = [];
  const lead = { id: 'lead', branchId, assignedToId, company: 'Example', status: 'NEW', revision: 0 };
  const stage = { id: 'stage', branchId: stageBranch };
  const tx = {
    customer: { findUnique: async () => null }, user: { findUnique: async () => null },
    lead: { findUnique: async () => lead, updateMany: async args => { writes.push(['lead', args]); return { count: 1 }; } },
    leadstatushistory: { create: async args => { writes.push(['history', args]); } },
    deal: { findFirst: async () => null, create: async args => { writes.push(['deal', args]); return { id: 'deal', ...args.data }; } },
    pipelinestage: {
      findUnique: async () => stage,
      findFirst: async args => { searches.push(args); return args.where.name && !discovery ? null : stage; },
    },
    activity: { create: async args => { writes.push(['activity', args]); } },
  };
  const service = loadModule('src/services/conversion.service.js', {
    '@prisma/client': { PrismaClient: class { $transaction = callback => callback(withMoney(tx)); } },
    './lead.service': { calculateLeadScoreAsync: async () => 70 },
  });
  return { service, writes, searches };
}

const user = { id: 'u', role: 'AGENT', branchId: 'home', allowedBranches: [{ branchId: 'extra' }] };
test('Foreign lead conversion rejects before any writes', async () => {
  const { service, writes } = fixture({ branchId: 'foreign' });
  await assert.rejects(service.convertLead('lead', { title: 'Deal', value: 100 }, user), { statusCode: 403 });
  assert.equal(writes.length, 0);
});

test('Agent cannot convert another agent’s lead in the same branch', async () => {
  const { service, writes } = fixture({ assignedToId: 'another' });
  await assert.rejects(service.convertLead('lead', {}, user), { statusCode: 403 });
  assert.equal(writes.length, 0);
});

for (const branchId of ['home', 'extra', 'foreign']) {
  test(`Legitimate conversion keeps ${branchId} branch on deal and scopes both stage fallbacks`, async () => {
    const { service, writes, searches } = fixture({ branchId, discovery: false });
    const actor = branchId === 'foreign' ? { ...user, role: 'SUPER' } : user;
    const result = await service.convertLead('lead', { title: 'Deal', value: 100 }, actor);
    assert.equal(result.branchId, branchId);
    assert.equal(result.stageId, 'stage');
    assert.deepEqual(writes.map(([model]) => model), ['deal', 'lead', 'history', 'activity']);
    assert.equal(searches.length, 2);
    assert.ok(searches.every(query => query.where.branchId === branchId));
  });
}

for (const role of ['AGENT', 'SUPER']) {
  test(`${role}: explicitly supplied stage cannot cross lead branch`, async () => {
    const { service, writes } = fixture({ stageBranch: 'foreign' });
    await assert.rejects(service.convertLead('lead', { stageId: 'stage' }, { ...user, role }), { statusCode: 400 });
    assert.equal(writes.length, 0);
  });
}
