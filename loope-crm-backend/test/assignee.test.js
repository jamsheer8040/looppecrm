const { test } = require('node:test');
const assert = require('node:assert/strict');
const { newAssignee, changeAssignee } = require('../src/utils/assignee');
const loadModule = require('./helpers/load-module');

const people = { rep: { id: 'rep', role: 'AGENT' }, off: { id: 'off', role: 'AGENT', isActive: false }, far: { id: 'far', role: 'AGENT', branchId: 'other' }, ext: { id: 'ext', role: 'EXTERNAL_ENGINEER' } };
const db = { user: { findUnique: async ({ where }) => people[where.id] ? { isActive: true, branchId: 'home', allowedBranches: [], ...people[where.id] } : null } };
const boss = { id: 'boss', role: 'MANAGER', branchId: 'home' }; const rep = { id: 'rep', role: 'AGENT', branchId: 'home' };

test('A new record starts with the signed-in user; managers may choose another person or nobody', async () => {
  for (const v of [undefined, '', 'boss']) assert.equal(await newAssignee(db, v, boss, 'home'), 'boss');
  assert.equal(await newAssignee(db, null, boss, 'home'), null);
  assert.equal(await newAssignee(db, 'rep', boss, 'home'), 'rep');
  for (const v of ['off', 'far', 'ext', 'nobody', 5]) await assert.rejects(newAssignee(db, v, boss, 'home'), { statusCode: 400 });
  assert.equal(await newAssignee(db, undefined, rep, 'home'), 'rep');
  for (const v of [null, 'boss']) await assert.rejects(newAssignee(db, v, rep, 'home'), { statusCode: 403 });
});

test('Handing over needs a manager and a person of the branch', async () => {
  await changeAssignee(db, 'rep', 'boss', boss, 'home');
  await changeAssignee(db, null, 'rep', boss, 'home');
  await changeAssignee(db, 'rep', 'rep', rep, 'home'); // no change
  await assert.rejects(changeAssignee(db, null, 'rep', rep, 'home'), { statusCode: 403 });
  await assert.rejects(changeAssignee(db, undefined, 'rep', boss, 'home'), { statusCode: 400 });
  await assert.rejects(changeAssignee(db, 'far', 'rep', boss, 'home'), { statusCode: 400 });
});

test('An order can be reassigned or left unassigned, and an agent sees the orders assigned to them', async () => {
  const order = { id: 'o', orderNumber: 'SO-1', branchId: 'home', assignedToId: 'boss', deal: null }; const where = [];
  const store = { ...db, salesorder: { findUnique: async () => ({ ...order }), findMany: async a => { where.push(a.where); return []; }, count: async () => 0, update: async ({ data }) => { Object.assign(order, data); return { id: 'o', assignedTo: null }; } } };
  const notices = [];
  const service = loadModule('src/services/order.service.js', { '@prisma/client': { PrismaClient: class { constructor() { return store; } } }, '../socket': { getIo: () => null },
    '../utils/assignee': { changeAssignee, notifyAssigned: async id => { if (id) notices.push(id); } } });
  await assert.rejects(service.getOrderById('o', rep), /Unauthorized/);
  await service.assignOrder('o', 'rep', boss);
  assert.equal((await service.getOrderById('o', rep)).id, 'o'); assert.deepEqual(notices, ['rep']);
  await service.assignOrder('o', null, boss); assert.equal(order.assignedToId, null);
  await service.getOrders({}, rep);
  assert.ok(where[0].AND.some(c => c.OR?.[0].assignedToId === 'rep'));
});
