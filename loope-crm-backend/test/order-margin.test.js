const { test } = require('node:test');
const assert = require('node:assert/strict');
const loadModule = require('./helpers/load-module');
const withMoney = require('./helpers/with-money');
const { orderCost, marginSummary } = require('../src/utils/orderMargin');

const item = (id, quantity, unitCost, totalPrice) => ({ id, quantity, unitCost, totalPrice });
const order = (totalAmount, items, sections = []) => ({ totalAmount, quote: { items, sections } });

test('margin uses real quote costs, with the discounted order total', () => {
  // 5 x 2,200 cost, sold for 18,500 less 10%
  assert.deepEqual(marginSummary([order('16650', [item('a', 5, '2200', '18500')])]),
    { marginEarned: 5650, marginPercent: 33.9, costedOrders: 1, marginOrders: 1 });
  assert.equal(marginSummary([order(100, [item('a', 1, 150, 100)])]).marginEarned, -50);
});

test('orders with a missing cost are left out, not guessed', () => {
  const good = order(1000, [item('a', 1, 600, 1000)]);
  assert.equal(orderCost({ totalAmount: 5, quote: null }), null);
  assert.equal(orderCost(order(5, [])), null);
  assert.equal(orderCost(order(300, [item('a', 1, 50, 100), item('b', 1, 0, 200)])), null);
  assert.equal(orderCost(order(300, [], [{ pricingMode: 'GROUP_PRICE', groupPrice: 300, items: [item('a', 1, 0, 0)] }])), null);
  assert.equal(orderCost(order(300, [], [{ pricingMode: 'GROUP_PRICE', groupPrice: 300, items: [] }])), null);
  assert.deepEqual(marginSummary([good, order(9000, [item('b', 1, 0, 9000)])]),
    { marginEarned: 400, marginPercent: 40, costedOrders: 1, marginOrders: 2 });
  assert.deepEqual(marginSummary([order(9000, [item('b', 1, 0, 9000)])]),
    { marginEarned: null, marginPercent: null, costedOrders: 0, marginOrders: 1 });
});

test('free lines need no cost, and a section item listed twice is counted once', () => {
  assert.equal(orderCost(order(100, [item('a', 2, 30, 100), item('free', 1, 0, 0)])), 60);
  assert.equal(orderCost(order(100, [item('a', 2, 30, 100)], [{ pricingMode: 'PER_ITEM', items: [item('a', 2, 30, 100)] }])), 60);
});

function dashboard(allowed) {
  const rows = [
    { status: 'NEW', ...order(1000, [item('a', 1, 700, 1000)]) },
    { status: 'COMPLETED', ...order(500, [item('b', 1, 300, 500)]) },
    { status: 'CANCELLED', ...order(9000, [item('c', 1, 1, 9000)]) }
  ];
  const match = where => rows.filter(r => !where.status || r.status !== where.status.not);
  const calls = [];
  const db = {
    lead: { groupBy: async () => [] },
    deal: { groupBy: async () => [], findMany: async () => [] },
    salesorder: {
      count: async () => rows.length,
      groupBy: async ({ by, where }) => by[0] === 'branchId'
        ? [{ branchId: 'b', _sum: { totalAmount: match(where).reduce((s, r) => s + r.totalAmount, 0) } }]
        : rows.map(r => ({ status: r.status, _count: { id: 1 } })),
      findMany: async a => { if (a.select?.quote) { calls.push(a); return match(a.where); } return []; }
    },
    task: { count: async () => 0, findMany: async () => [] }, activity: { findMany: async () => [] }, pipelinestage: { findMany: async () => [] }
  };
  const prisma = { '@prisma/client': { PrismaClient: class { constructor() { return withMoney(db); } } } };
  return { calls, prisma, service: loadModule('src/services/dashboard.service.js', { ...prisma,
    './privilege.service': { getUserPermissions: async () => ({ effectivePermissions: { orders: { view_financials: allowed } } }) } }) };
}

test('dashboard revenue and margin leave cancelled orders out but still count them', async () => {
  const { service } = dashboard();
  const s = await service.getSummary({ id: 'u', role: 'ADMIN', branchId: 'b' }, { query: {}, headers: {} });
  assert.deepEqual(s.orders, { total: 3, active: 1, completed: 1, totalRevenue: 1500 });
  assert.equal(s.salesPerformance.achieved, 1500);
  assert.equal(s.salesPerformance.marginEarned, 500);
  assert.equal(s.salesPerformance.marginPercent, 33.3);
  assert.equal(s.salesPerformance.marginOrders, 2);
});

test('margin is only sent to people allowed to see financials', async () => {
  for (const [role, allowed, visible] of [['AGENT', true, true], ['AGENT', false, false], ['ENGINEER', true, false]]) {
    const { service, calls } = dashboard(allowed);
    const { salesPerformance: p } = await service.getSummary({ id: 'u', role, branchId: 'b' }, { query: {}, headers: {} });
    assert.equal(p.marginVisible, visible);
    assert.equal('marginEarned' in p, visible);
    assert.equal(calls.length, visible ? 1 : 0);
  }
});

test('orders page revenue leaves cancelled orders out', async () => {
  const { prisma } = dashboard();
  const s = await loadModule('src/services/order.service.js', prisma).getOrderSummary({ id: 'u', role: 'ADMIN', branchId: 'b' });
  assert.equal(s.totalOrders, 3);
  assert.equal(s.totalRevenue, 1500);
});

test('healthy-margin stars need every cost on the accepted quote', async () => {
  const accept = async (totalAmount, items, sections = []) => {
    const awards = [];
    const quote = { id: 'q', quoteNumber: 'QT-1', branchId: 'b', createdById: 'agent', totalAmount, items, sections, deal: null };
    const db = { quote: { findUnique: async () => quote, update: async ({ data }) => ({ ...quote, ...data }) } };
    const { acceptQuote } = loadModule('src/services/quote.service.js', {
      '@prisma/client': { PrismaClient: class { constructor() { return withMoney(db); } } },
      './incentiveStars.service': { awardSafe: async a => { awards.push(a); } }
    });
    assert.equal((await acceptQuote('q', { id: 'agent', role: 'ADMIN', branchId: 'b' })).status, 'ACCEPTED');
    return awards.map(a => a.metricValue);
  };
  assert.deepEqual(await accept(100, [item('a', 1, 60, 100)]), [40]);
  assert.deepEqual(await accept(100, [item('a', 1, 0, 100)]), []);
  assert.deepEqual(await accept(300, [item('a', 1, 60, 100), item('b', 1, 0, 200)]), []);
  assert.deepEqual(await accept(300, [], [{ pricingMode: 'GROUP_PRICE', groupPrice: 300, items: [item('a', 1, 0, 0)] }]), []);
  assert.deepEqual(await accept(0, [item('a', 1, 0, 0)]), []);
});
