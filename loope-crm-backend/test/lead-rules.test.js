const { test } = require('node:test');
const assert = require('node:assert/strict');
const loadModule = require('./helpers/load-module');
const withMoney = require('./helpers/with-money');
const { leadSearchConditions, phoneDigits } = require('../src/utils/leadSearch');

test('Phone search ignores the local 0, country prefix style and spacing', () => {
  for (const typed of ['0501234567', '050 123 4567', '050-123-4567']) assert.equal(phoneDigits(typed), '501234567');
  for (const typed of ['+971 50 123 4567', '00971501234567', '971501234567']) assert.equal(phoneDigits(typed), '971501234567');
  assert.equal(phoneDigits('05'), null);
  assert.equal(phoneDigits('Unit 42'), null);
});

test('Full-name search needs every word; a single word searches as before', () => {
  assert.equal(leadSearchConditions('  '), null);
  assert.equal(leadSearchConditions('Faisal').length, 6);
  const full = leadSearchConditions('Faisal Al-Maktoum').at(-1);
  assert.deepEqual(full.AND.map(w => w.OR[0].firstName.contains), ['Faisal', 'Al-Maktoum']);
});

function leads({ notifyFails = false } = {}) {
  const record = { id: 'lead', company: 'Acme', subject: 'CCTV', phone: '+971501234567', assignedToId: 'old', branchId: 'home', status: 'NEW', revision: 0, scheduleRevision: 0 };
  const queries = [], notices = [];
  const none = { updateMany: async () => ({ count: 0 }) };
  const db = {
    deal: none, quote: none, salesorder: none,
    user: { findUnique: async ({ where }) => ({ id: where.id, branchId: 'home', isActive: true }) },
    lead: { findUnique: async () => ({ ...record }), findMany: async a => { queries.push(a.where); return []; }, count: async () => 0 }
  };
  db.$transaction = run => run(db);
  const service = loadModule('src/services/lead.service.js', {
    '@prisma/client': { PrismaClient: class { constructor() { return withMoney(db); } } },
    './settings.service': { getLeadConfig: async () => null },
    './privilege.service': { getUserPermissions: async () => ({ effectivePermissions: { leads: { view: true, create: true, edit: true, assign: true, scope: 'ALL' } } }) },
    './notification.service': { createNotification: async (userId, n) => { if (notifyFails) throw new Error('down'); notices.push({ userId, ...n }); } },
    '../utils/persistLead': { persistLead: async (tx, lead, data) => ({ ...lead, assignedToId: data.assignedToId }) },
    '../utils/eventBus': { emit() {} }
  });
  return { service, db, queries, notices };
}
const manager = { id: 'boss', role: 'MANAGER', branchId: 'home' };
const hidesClosed = where => where.AND.some(c => c.status?.notIn?.includes('LOST') && c.status.notIn.includes('ARCHIVED'));

test('Active hides lost and archived leads, but choosing a status still shows them', async () => {
  const { service, queries } = leads();
  await service.getLeads({ active: 'true' }, manager);
  await service.getLeads({ active: 'true', status: 'LOST' }, manager);
  await service.getLeads({}, manager);
  assert.deepEqual(queries.map(hidesClosed), [true, false, false]);
  assert.ok(queries[1].AND.some(c => c.status === 'LOST'));
});

test('Follow Up keeps the Qualified score', () => {
  const { service } = leads();
  const score = status => service.calculateLeadScore({ company: 'A', status });
  assert.equal(score('FOLLOW_UP'), score('QUALIFIED'));
  assert.ok(score('FOLLOW_UP') > score('CONTACTED'));
});

test('The new assignee is notified once; taking a lead yourself is silent; a failed notice keeps the change', async () => {
  const a = leads();
  await a.service.updateLead('lead', { assignedToId: 'new' }, manager);
  assert.deepEqual(a.notices.map(n => [n.userId, n.referenceType, n.referenceId]), [['new', 'LEAD', 'lead']]);
  await a.service.updateLead('lead', { assignedToId: 'boss' }, manager);
  await a.service.updateLead('lead', { assignedToId: 'old' }, manager);
  assert.equal(a.notices.length, 1);
  const saved = await leads({ notifyFails: true }).service.updateLead('lead', { assignedToId: 'new' }, manager);
  assert.equal(saved.assignedToId, 'new');
});

function deals({ status = 'QUALIFIED', assignedToId = 'agent', active = true } = {}) {
  const db = {
    customer: { findUnique: async () => null }, $transaction: async fn => fn(db),
    lead: { findUnique: async () => ({ id: 'lead', branchId: 'home', assignedToId, status }) },
    user: { findUnique: async ({ where }) => ({ id: where.id, isActive: active, role: 'AGENT', branchId: 'home', allowedBranches: [] }) },
    pipelinestage: { findUnique: async () => ({ id: 's', branchId: 'home', probability: 10 }) },
    deal: { create: async ({ data }) => data }
  };
  return loadModule('src/services/deal.service.js', {
    '@prisma/client': { PrismaClient: class { constructor() { return withMoney(db); } } },
    '../socket': { getIo: () => null }, '../utils/eventBus': { emit() {} },
    './incentiveStars.service': { awardSafe: async () => {} }
  });
}
const deal = { leadId: 'lead', stageId: 's', title: 'Deal', value: 100 };

test('A new deal starts with the owner, and can be given to someone else or left unassigned', async () => {
  assert.equal((await deals().createDeal(deal, manager)).ownerId, 'agent');
  assert.equal((await deals({ assignedToId: null }).createDeal(deal, manager)).ownerId, 'boss');
  assert.equal((await deals().createDeal({ ...deal, ownerId: null }, manager)).ownerId, null);
  assert.equal((await deals().createDeal({ ...deal, ownerId: 'agent' }, manager)).ownerId, 'agent');
  await assert.rejects(deals({ active: false }).createDeal({ ...deal, ownerId: 'agent' }, manager), { statusCode: 400 });
  await assert.rejects(deals({ assignedToId: 'rep' }).createDeal({ ...deal, ownerId: null }, { id: 'rep', role: 'AGENT', branchId: 'home' }), { statusCode: 403 });
});

test('Lost and archived leads cannot become deals', async () => {
  for (const status of ['LOST', 'ARCHIVED']) await assert.rejects(deals({ status }).createDeal(deal, manager), { statusCode: 400, message: /Reopen/ });
});

test('Lead capture accepts sources from Settings and rejects unknown ones', async () => {
  const router = loadModule('src/routes/lead.routes.js', {
    '../services/leadSources.service': { list: async () => [{ value: 'MANUAL' }, { value: 'Referral' }] }
  });
  const { validationResult } = require('express-validator');
  const steps = router.stack.find(l => l.route?.path === '/' && l.route.methods.post).route.stack.map(s => s.handle).filter(h => typeof h.run === 'function');
  const errors = async source => {
    const req = { body: { company: 'x', phone: '0501234567', ...(source ? { source } : {}) } };
    for (const step of steps) await step.run(req);
    return validationResult(req).array().length;
  };
  assert.deepEqual([await errors(), await errors('MANUAL'), await errors('Referral'), await errors('Nope')], [0, 0, 0, 1]);
});

// ─── Sorting, unassigned filter and assigning on capture ─────────────────────
function list(rows = []) {
  const calls = [];
  const matches = (row, where) => where.AND.every(c => !('nextFollowUpDate' in c) || (c.nextFollowUpDate === null ? !row.due : !!row.due));
  const db = { lead: {
    findMany: async a => { calls.push(a); return rows.filter(r => matches(r, a.where)).slice(a.skip, a.skip + a.take); },
    count: async a => rows.filter(r => matches(r, a.where)).length
  } };
  const service = loadModule('src/services/lead.service.js', {
    '@prisma/client': { PrismaClient: class { constructor() { return withMoney(db); } } },
    './settings.service': {}, '../utils/eventBus': { emit() {} },
    './privilege.service': { getUserPermissions: async () => ({ effectivePermissions: { leads: { view: true, scope: 'ALL' } } }) }
  });
  return { service, calls };
}

test('Sorting accepts only known columns and keeps a stable order', async () => {
  const { service, calls } = list();
  await service.getLeads({ sort: 'assignedTo', dir: 'desc' }, manager);
  assert.deepEqual(calls[0].orderBy, [{ assignedTo: { name: 'desc' } }, { id: 'asc' }]);
  await service.getLeads({}, manager);
  assert.deepEqual(calls[1].orderBy, { updatedAt: 'desc' });
  for (const bad of [{ sort: 'passwordHash' }, { sort: 'constructor' }, { sort: 'score', dir: 'up' }]) await assert.rejects(service.getLeads(bad, manager), { statusCode: 400 });
});

test('Follow-up sorting puts unscheduled leads last, with no gaps or repeats between pages', async () => {
  const rows = [{ id: 'a', due: 1 }, { id: 'x' }, { id: 'b', due: 2 }, { id: 'y' }, { id: 'c', due: 3 }, { id: 'z' }, { id: 'w' }];
  const { service } = list(rows);
  const pages = [];
  for (const page of [1, 2, 3, 4]) pages.push((await service.getLeads({ sort: 'nextFollowUpDate', dir: 'asc', page, limit: 2 }, manager)).leads.map(l => l.id).join(''));
  assert.deepEqual(pages, ['ab', 'cx', 'yz', 'w']);
});

test('The Unassigned filter finds leads with nobody on them', async () => {
  const { service, calls } = list();
  await service.getLeads({ assignedToId: 'unassigned' }, manager);
  assert.ok(calls[0].where.AND.some(c => c.assignedToId === null));
});

test('A lead created for someone else is assigned to them and they are told', async () => {
  const a = leads();
  a.db.lead.create = async ({ data }) => ({ id: 'new-lead', ...data });
  const mine = await a.service.createLead({ company: 'Acme', phone: '0501234567' }, manager);
  assert.equal(mine.assignedToId, 'boss'); assert.equal(a.notices.length, 0);
  const theirs = await a.service.createLead({ company: 'Acme', phone: '0501234567', assignedToId: 'rep' }, manager);
  assert.equal(theirs.assignedToId, 'rep'); assert.deepEqual(a.notices.map(n => [n.userId, n.referenceId]), [['rep', 'new-lead']]);
});
