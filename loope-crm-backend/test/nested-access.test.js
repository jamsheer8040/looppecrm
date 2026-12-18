const { test } = require('node:test');
const assert = require('node:assert/strict');
const loadModule = require('./helpers/load-module');

const actor = { id: 'actor', role: 'ADMIN', branchId: 'home', allowedBranches: [{ branchId: 'extra' }] };

function fixture({ branchId = 'home', parentId = 'parent', ownerId = 'actor', assignedBranch = 'home', assigneeActive = true, autoSequence = false, extraStages = [] } = {}) {
  const writes = [];
  const order = { id: parentId, branchId, deal: { ownerId }, executionStages: [] };
  const lead = { id: parentId, branchId, assignedToId: ownerId };
  const stage = { id: 'child', salesOrderId: parentId, salesorder: order, order: 1, status: 'PENDING' };
  order.executionStages.push(stage);
  order.executionStages.push(...extraStages);
  const child = { id: 'child', leadId: parentId, lead };
  const write = model => async args => { writes.push({ model, ...args }); return { id: 'child', ...args.data }; };
  const db = {
    lead: { findUnique: async () => lead },
    salesorder: { findUnique: async () => order, update: write('salesorder') },
    activity: { findUnique: async () => child, findMany: async () => [child], create: write('activity'), update: write('activity'), delete: write('activity') },
    executionstage: {
      findUnique: async () => stage,
      findMany: async args => args.where?.id?.in?.includes('missing') ? [] : [stage],
      create: write('executionstage'), update: write('executionstage'),
    },
    settings: { findUnique: async () => ({ value: String(autoSequence) }) },
    user: { findUnique: async () => ({ id: 'assignee', isActive: assigneeActive, branchId: assignedBranch, allowedBranches: [] }) },
    $transaction: async callback => typeof callback === 'function' ? callback(db) : Promise.all(callback),
  };
  const dependencies = { '@prisma/client': { PrismaClient: class { constructor() { return db; } } }, '../socket': { getIo: () => ({ emit() {} }) } };
  return {
    activity: loadModule('src/services/activity.service.js', dependencies),
    execution: loadModule('src/services/execution.service.js', dependencies),
    writes,
  };
}

const activityOperations = [
  ['list', (service, user, parent = 'parent') => service.getActivitiesByLead(parent, user)],
  ['create', (service, user, parent = 'parent') => service.createActivity(parent, user, { type: 'NOTE', title: 'Note' })],
  ['update', (service, user, parent = 'parent') => service.updateActivity('child', { title: 'Updated' }, user, parent)],
  ['delete', (service, user, parent = 'parent') => service.deleteActivity('child', user, parent)],
];
for (const [name, operation] of activityOperations) {
  test(`Activity ${name}: foreign lead is denied before any write`, async () => {
    const { activity, writes } = fixture({ branchId: 'foreign' });
    await assert.rejects(operation(activity, actor), { statusCode: 403 });
    assert.equal(writes.length, 0);
  });
  test(`Activity ${name}: agents cannot bypass lead ownership`, async () => {
    const { activity, writes } = fixture({ ownerId: 'another' });
    await assert.rejects(operation(activity, { ...actor, role: 'AGENT' }), { statusCode: 403 });
    assert.equal(writes.length, 0);
  });
  test(`Activity ${name}: secondary allocated branch remains available`, async () => {
    const { activity } = fixture({ branchId: 'extra' });
    await operation(activity, actor);
    await operation(fixture({ branchId: 'foreign' }).activity, { ...actor, role: 'SUPER' });
  });
}
for (const [name, operation] of activityOperations.slice(2)) {
  test(`Activity ${name}: child cannot be addressed under a different lead, including SUPER`, async () => {
    const { activity, writes } = fixture();
    await assert.rejects(operation(activity, { ...actor, role: 'SUPER' }, 'another-parent'), { statusCode: 404 });
    assert.equal(writes.length, 0);
  });
}

const executionOperations = [
  ['list', (service, user, parent = 'parent') => service.getStagesByOrder(parent, user)],
  ['create', (service, user, parent = 'parent') => service.addCustomStage(parent, { name: 'Stage', order: 2 }, user)],
  ['status', (service, user, parent = 'parent') => service.updateStageStatus('child', 'IN_PROGRESS', user, parent)],
  ['assign', (service, user, parent = 'parent') => service.assignStage('child', 'assignee', user, parent)],
  ['notes', (service, user, parent = 'parent') => service.addStageNote('child', 'Note', user, parent)],
  ['reorder', (service, user, parent = 'parent') => service.reorderStages(parent, ['child'], user)],
];
for (const [name, operation] of executionOperations) {
  test(`Execution ${name}: foreign order is denied before any write`, async () => {
    const { execution, writes } = fixture({ branchId: 'foreign' });
    await assert.rejects(operation(execution, actor), { statusCode: 403 });
    assert.equal(writes.length, 0);
  });
  test(`Execution ${name}: agents cannot bypass order ownership`, async () => {
    const { execution, writes } = fixture({ ownerId: 'another' });
    await assert.rejects(operation(execution, { ...actor, role: 'AGENT' }), { statusCode: 403 });
    assert.equal(writes.length, 0);
  });
  test(`Execution ${name}: secondary allocated branch remains available`, async () => {
    const { execution } = fixture({ branchId: 'extra', assignedBranch: 'extra' });
    await operation(execution, actor);
    await operation(fixture({ branchId: 'foreign', assignedBranch: 'foreign' }).execution, { ...actor, role: 'SUPER' });
  });
}
for (const [name, operation] of executionOperations.slice(2, 5)) {
  test(`Execution ${name}: stage cannot be addressed under a different order, including SUPER`, async () => {
    const { execution, writes } = fixture();
    await assert.rejects(operation(execution, { ...actor, role: 'SUPER' }, 'another-parent'), { statusCode: 404 });
    assert.equal(writes.length, 0);
  });
}

test('Execution assignment rejects a user outside the order branch', async () => {
  const { execution, writes } = fixture({ assignedBranch: 'foreign' });
  await assert.rejects(execution.assignStage('child', 'assignee', actor, 'parent'), { statusCode: 400 });
  assert.equal(writes.length, 0);
});

test('Execution reorder rejects missing or foreign stage IDs before updates', async () => {
  const { execution, writes } = fixture();
  await assert.rejects(execution.reorderStages('parent', ['child', 'missing'], actor), { statusCode: 404 });
  assert.equal(writes.length, 0);
});

test('Execution assignment rejects inactive users', async () => {
  const { execution, writes } = fixture({ assigneeActive: false });
  await assert.rejects(execution.assignStage('child', 'assignee', actor, 'parent'), { statusCode: 400 });
  assert.equal(writes.length, 0);
});

test('Execution sequencing still blocks starting a stage before a pending predecessor', async () => {
  const { execution, writes } = fixture({ autoSequence: true, extraStages: [{ id: 'previous', order: 0, status: 'PENDING' }] });
  await assert.rejects(execution.updateStageStatus('child', 'IN_PROGRESS', actor, 'parent'), /complete previous stages first/);
  assert.equal(writes.length, 0);
});

test('Execution completion still starts the next pending stage', async () => {
  const { execution, writes } = fixture({ autoSequence: true, extraStages: [{ id: 'next', salesOrderId: 'parent', order: 2, status: 'PENDING' }] });
  await execution.updateStageStatus('child', 'COMPLETED', actor, 'parent');
  assert.deepEqual(writes.map(write => [write.where.id, write.data.status]), [['child', 'COMPLETED'], ['next', 'IN_PROGRESS']]);
});

test('Completing the final execution stage still completes the order', async () => {
  const { execution, writes } = fixture({ autoSequence: true });
  await execution.updateStageStatus('child', 'COMPLETED', actor, 'parent');
  assert.deepEqual(writes.map(write => [write.model, write.data.status]), [['executionstage', 'COMPLETED'], ['salesorder', 'COMPLETED']]);
});
