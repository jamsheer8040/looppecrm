const { test } = require('node:test');
const assert = require('node:assert/strict');
const loadModule = require('./helpers/load-module');
const withMoney = require('./helpers/with-money');

function fixture({ leadBranch = 'home', stageBranch = leadBranch, assignedToId = 'u', dealBranch = 'home' } = {}) {
  const writes = [];
  const lead = { id: 'lead', branchId: leadBranch, assignedToId };
  const stage = { id: 'stage', name: 'Discovery', branchId: stageBranch, probability: 10 };
  const db = {
    customer: { findUnique: async () => null }, user: { findUnique: async () => null }, $transaction: async fn => fn(db),
    lead: { findUnique: async () => lead },
    pipelinestage: { findUnique: async () => stage, findFirst: async () => stage },
    deal: {
      findUnique: async () => ({ id: 'deal', branchId: dealBranch, value: 100, probability: 10 }),
      create: async args => { writes.push(args); return args.data; },
      update: async args => { writes.push(args); return args.data; },
    },
  };
  const service = loadModule('src/services/deal.service.js', {
    '@prisma/client': { PrismaClient: class { constructor() { return withMoney(db); } } },
    '../socket': { getIo: () => ({ emit() {} }) },
    '../utils/eventBus': { emit() {} },
  });
  return { service, writes };
}

const user = { id: 'u', role: 'AGENT', branchId: 'home', allowedBranches: [{ branchId: 'extra' }] };
const payload = { leadId: 'lead', stageId: 'stage', title: 'Deal', value: 100 };
for (const [name, options, status] of [
  ['foreign lead', { leadBranch: 'foreign' }, 403],
  ['another agent’s lead', { assignedToId: 'another' }, 403],
  ['foreign stage', { stageBranch: 'foreign' }, 400],
]) {
  test(`Direct deal creation rejects ${name} before writing`, async () => {
    const { service, writes } = fixture(options);
    await assert.rejects(service.createDeal(payload, user), { statusCode: status });
    assert.equal(writes.length, 0);
  });
}

test('Direct deal creation works in an allocated secondary branch', async () => {
  const { service } = fixture({ leadBranch: 'extra' });
  const deal = await service.createDeal(payload, user);
  assert.equal(deal.branchId, 'extra');
  assert.equal(deal.stageId, 'stage');
});

for (const data of [{ branchId: 'foreign' }, { branch: { connect: { id: 'foreign' } } }, { lead: { connect: { id: 'foreign' } } }, { stageId: { set: 'foreign' } }]) {
  test(`Deal update rejects branch/relationship override ${JSON.stringify(data)}`, async () => {
    const { service, writes } = fixture();
    await assert.rejects(service.updateDeal('deal', data, user), { statusCode: 400 });
    assert.equal(writes.length, 0);
  });
}

test('Deal update and stage movement reject a stage from a different branch', async () => {
  const { service, writes } = fixture({ stageBranch: 'foreign' });
  await assert.rejects(service.updateDeal('deal', { stageId: 'stage' }, user), { statusCode: 400 });
  await assert.rejects(service.moveDealStage('deal', 'stage', user), { statusCode: 400 });
  assert.equal(writes.length, 0);
});

test('Deal update cannot relink to a foreign lead', async () => {
  const { service, writes } = fixture({ leadBranch: 'foreign' });
  await assert.rejects(service.updateDeal('deal', { leadId: 'lead' }, user), { statusCode: 403 });
  assert.equal(writes.length, 0);
});

test('Legitimate title edit and same-branch stage movement remain available', async () => {
  const { service, writes } = fixture();
  assert.equal((await service.updateDeal('deal', { title: 'Updated' }, user)).title, 'Updated');
  await service.moveDealStage('deal', 'stage', user);
  assert.equal(writes.length, 2);
});
