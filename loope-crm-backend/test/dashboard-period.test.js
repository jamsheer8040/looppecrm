const { test } = require('node:test');
const assert = require('node:assert/strict');
const loadModule = require('./helpers/load-module');

test('resolvePeriodWindow calculates Dubai-aligned monthly, quarterly, yearly, and all-time bounds', () => {
  const { resolvePeriodWindow } = require('../src/services/dashboard.service');
  // 2026-12-05T12:00:00+04:00
  const now = new Date('2026-12-05T08:00:00.000Z');

  const month = resolvePeriodWindow('MONTHLY', undefined, now);
  assert.equal(month.type, 'MONTHLY');
  assert.equal(month.anchor, '2026-12');
  assert.equal(month.label, 'Dec 2026');
  assert.equal(month.start.toISOString(), '2026-11-30T20:00:00.000Z');
  assert.equal(month.end.toISOString(), '2026-12-31T20:00:00.000Z');

  const quarter = resolvePeriodWindow('QUARTERLY', '2026-Q2', now);
  assert.equal(quarter.anchor, '2026-Q2');
  assert.equal(quarter.label, 'Q2 2026');
  assert.equal(quarter.start.toISOString(), '2026-03-31T20:00:00.000Z');
  assert.equal(quarter.end.toISOString(), '2026-06-30T20:00:00.000Z');

  const year = resolvePeriodWindow('YEARLY', '2026', now);
  assert.equal(year.anchor, '2026');
  assert.equal(year.label, '2026');
  assert.equal(year.start.toISOString(), '2025-12-31T20:00:00.000Z');
  assert.equal(year.end.toISOString(), '2026-12-31T20:00:00.000Z');

  const all = resolvePeriodWindow('ALL', undefined, now);
  assert.equal(all.type, 'ALL');
  assert.equal(all.start, null);
  assert.equal(all.end, null);

  assert.throws(() => resolvePeriodWindow('WEEKLY', undefined, now), { statusCode: 400 });
});

test('getSummary passes period createdAt range to leads, deals, orders, pipeline, and activities', async () => {
  const captured = {};
  const db = {
    lead: { groupBy: async args => { captured.lead = args.where; return []; } },
    deal: {
      aggregate: async args => { captured.dealAggr = args.where; return { _count: { id: 0 }, _sum: { value: 0 } }; },
      groupBy: async args => { captured.dealStatus = args.where; return []; },
      findMany: async args => { captured.dealWeighted = args.where; return []; }
    },
    salesorder: {
      aggregate: async args => { captured.orderAggr = args.where; return { _count: { id: 0 }, _sum: { totalAmount: 0 } }; },
      groupBy: async () => [],
      findMany: async () => []
    },
    orderitem: { findMany: async () => [] },
    task: { count: async () => 0, findMany: async () => [] },
    activity: { findMany: async args => { captured.activity = args.where; return []; } },
    pipelinestage: { findMany: async args => { captured.pipelineDealWhere = args.include.deal.where; return []; } }
  };
  const service = loadModule('src/services/dashboard.service.js', {
    '@prisma/client': { PrismaClient: class { constructor() { return db; } } }
  });

  const user = { id: 'u1', role: 'ADMIN', branchId: 'branch_default' };
  const summary = await service.getSummary(user, { query: { period: 'QUARTERLY', anchor: '2026-Q4' } });

  assert.equal(summary.period.label, 'Q4 2026');
  assert.equal(summary.salesPerformance.target, 300000);
  for (const w of [captured.lead, captured.dealAggr, captured.dealStatus, captured.dealWeighted, captured.orderAggr, captured.activity, captured.pipelineDealWhere]) {
    assert.ok(w.createdAt?.gte instanceof Date);
    assert.ok(w.createdAt?.lt instanceof Date);
    assert.equal(w.createdAt.gte.toISOString(), '2026-09-30T20:00:00.000Z');
    assert.equal(w.createdAt.lt.toISOString(), '2026-12-31T20:00:00.000Z');
  }
});
