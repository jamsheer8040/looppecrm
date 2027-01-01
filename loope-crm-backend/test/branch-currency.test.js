const { test } = require('node:test');
const assert = require('node:assert/strict');
const loadModule = require('./helpers/load-module');
const withMoney = require('./helpers/with-money');
const { branchMoney } = require('../src/utils/branchCurrency');
const { readQuoteCurrency } = require('../src/utils/quoteCurrency');
const { lines, totals } = require('../src/utils/purchase');
const { quoteDocument } = require('../src/utils/quotePdf');

const RATES = [{ code: 'AED', isDefault: true }, { code: 'USD', rate: 3.6725 }, { code: 'OMR', rate: 9.55 }, { code: 'EUR' }];
const BRANCHES = [{ id: 'dubai', currency: null }, { id: 'oman', currency: 'OMR' }];
const money = branchMoney(RATES, BRANCHES);
const prismaOf = (db, options) => ({ PrismaClient: class { constructor() { return withMoney(db, { branches: BRANCHES, currencies: RATES, ...options }); } } });
const boss = { id: 'boss', role: 'SUPER', branchId: null };

test('Amounts are shown as they are in their own branch, and converted only for all branches', () => {
  const rows = [{ branchId: 'dubai', v: 1000 }, { branchId: 'oman', v: '100.125' }];
  assert.equal(money.view('oman').sum(rows.slice(1), r => r.v), 100.125);
  assert.equal(money.view('dubai').sum(rows.slice(0, 1), r => r.v), 1000);
  assert.equal(money.view('all').code, 'AED');
  assert.equal(money.view('all').sum(rows, r => r.v), 1956.19); // 1,000 + 100.125 x 9.55
  assert.equal(money.decimalsFor('oman'), 3);
  assert.equal(money.codeFor('unknown'), 'AED');
  assert.throws(() => branchMoney(RATES, [{ id: 'x', currency: 'EUR' }]).toCompany(1, 'x'), { statusCode: 409 }); // never a silent wrong total
});

test('In an OMR branch the quote rate is against the rial', () => {
  assert.equal(readQuoteCurrency('OMR', RATES, null, 'OMR'), null);
  assert.deepEqual(readQuoteCurrency('AED', RATES, null, 'OMR'), { code: 'AED', rate: 0.10471204, decimals: 2, baseDecimals: 3 });
  assert.equal(readQuoteCurrency('USD', RATES, null, 'OMR').rate, 0.38455497); // 3.6725 / 9.55
  assert.throws(() => readQuoteCurrency('EUR', RATES, null, 'OMR'), { statusCode: 400 });
});

function quotes(existing) {
  const saved = {}, awards = [];
  const db = {
    deal: { findUnique: async () => ({ id: 'd', leadId: 'l', branchId: 'oman' }), update: async () => {} },
    lead: { findUnique: async () => ({ id: 'l', branchId: 'oman', status: 'QUALIFIED', convertedAt: new Date(), customer: null }) },
    customer: { findUnique: async () => ({ id: 'c', branchId: 'oman', status: 'APPROVED', accountManagerId: 'agent' }) },
    pipelinestage: { findFirst: async () => null }, executionstagetemplate: { findMany: async () => [] },
    supplierpricequote: { deleteMany: async () => {}, createMany: async ({ data }) => { saved.costs = data; } },
    supplier: { findMany: async () => [] }, salesorder: { findFirst: async () => null, create: async ({ data }) => { saved.order = data; return { id: 'o', ...data }; } },
    quote: { findFirst: async () => null, count: async () => 1, findUnique: async () => existing, updateMany: async () => ({ count: 1 }),
      create: async ({ data }) => { saved.quote = data; return { id: 'q', ...data, items: data.items.create, sections: [] }; } }
  };
  db.$transaction = fn => fn(db);
  const prisma = prismaOf(db);
  const service = loadModule('src/services/quote.service.js', {
    '@prisma/client': prisma, '../socket': { getIo: () => null }, '../utils/eventBus': { emit() {} },
    './supplierPriceQuote.service': loadModule('src/services/supplierPriceQuote.service.js', { '@prisma/client': prisma }),
    '../utils/accountOwner': { usualOwner: async () => 'agent', setFirstOwner: async () => {}, currentManager: async () => ({ id: 'agent' }) },
    '../utils/assignee': { newAssignee: async () => 'agent', notifyAssigned: async () => {} },
    './incentiveStars.service': { awardSafe: async a => { awards.push(a); } }
  });
  return { service, saved, awards };
}

test('An Oman quotation is saved in rials with three decimals, and its supplier costs are labelled OMR', async () => {
  const { service, saved } = quotes();
  await service.createQuoteFor({ dealId: 'd' }, boss, { mode: 'SIMPLE', globalDiscount: 5, items: [{ productName: 'Router', quantity: 3, unitPrice: 12.345, unitCost: 9.125, costSource: 'MANAGER' }] });
  const [line] = saved.quote.items.create;
  assert.equal(saved.quote.branchId, 'oman'); assert.equal(saved.quote.currency, null);
  assert.deepEqual([line.unitPrice, line.totalPrice, line.unitCost], [12.345, 37.035, 9.125]);
  assert.equal(saved.quote.totalAmount, 35.183); // 37.035 less 5%
  assert.equal(saved.costs[0].currency, 'OMR');
  const doc = quoteDocument({ ...saved.quote, items: [line], createdAt: new Date() }, { customer: { name: 'C' }, currency: 'OMR' });
  assert.deepEqual([doc.subtotal, doc.vatTotal, doc.total], [35.183, 1.759, 36.942]);
});

test('An Oman quotation in AED keeps the AED prices for the customer and is saved in rials', async () => {
  const { service, saved } = quotes();
  await service.createQuoteFor({ dealId: 'd' }, boss, { mode: 'SIMPLE', currency: 'AED', items: [{ productName: 'Router', quantity: 2, unitPrice: 955, unitCost: 80 }] });
  assert.equal(saved.quote.currency, 'AED'); assert.equal(saved.quote.currencyTotal, 1910);
  assert.equal(saved.quote.totalAmount, 200);
});

test('Its order stays in rials, and the high-value bonus compares the AED value', async () => {
  const items = [{ id: 'i', productName: 'Server', quantity: 1, unitPrice: 1500.555, totalPrice: 1500.555, unitCost: 0 }];
  const { service, saved, awards } = quotes({ id: 'q', leadId: 'l', branchId: 'oman', status: 'ACCEPTED', mode: 'SIMPLE', totalAmount: 1425.527, globalDiscount: 5, items, sections: [], createdById: 'agent' });
  await service.convertToOrder('q', boss);
  assert.equal(saved.order.totalAmount, 1425.527);
  assert.equal(saved.order.items.create[0].totalPrice, 1425.527); // three decimals, equal to the order total
  assert.equal(awards.find(a => a.ruleKey === 'ORDER_HIGH_VALUE').metricValue.toFixed(2), '13613.78');
});

test('Dashboard: a branch sees its own currency, all branches are added up in AED', async () => {
  const deals = [{ branchId: 'dubai', value: 1000, probability: 50 }, { branchId: 'oman', value: 200, probability: 50 }];
  const seen = (where, list) => list.filter(r => !where.branchId || r.branchId === where.branchId);
  const orders = [{ branchId: 'dubai', totalAmount: 500 }, { branchId: 'oman', totalAmount: 100.5 }];
  const sums = (list, field) => list.map(r => ({ branchId: r.branchId, _count: { id: 1 }, _sum: { [field]: r[field] } }));
  const none = { groupBy: async () => [], count: async () => 0, findMany: async () => [] };
  const db = { lead: none, task: none, activity: none,
    deal: { groupBy: async ({ by, where }) => by[0] === 'branchId' ? sums(seen(where, deals), 'value') : [], findMany: async ({ where }) => seen(where, deals) },
    salesorder: { groupBy: async ({ by, where }) => by[0] === 'branchId' ? sums(seen(where, orders), 'totalAmount') : [], findMany: async () => [] },
    pipelinestage: { findMany: async ({ where }) => seen(where, deals).map(d => ({ name: 'Discovery', deal: [d] })) } };
  const { getSummary } = loadModule('src/services/dashboard.service.js', { '@prisma/client': prismaOf(db) });
  const look = async id => { const s = await getSummary(boss, { headers: { 'x-branch-id': id }, query: { period: 'MONTHLY' } });
    return [s.currency, s.deals.total, s.deals.totalValue, s.deals.weightedValue, s.orders.totalRevenue, s.pipeline.reduce((n, p) => n + p.stageValue, 0), s.salesPerformance.target]; };
  assert.deepEqual(await look('oman'), ['OMR', 1, 200, 100, 100.5, 200, 10471.204]);
  assert.deepEqual(await look('dubai'), ['AED', 1, 1000, 500, 500, 1000, 100000]);
  assert.deepEqual(await look('all'), ['AED', 2, 2910, 1455, 1459.78, 2910, 100000]);
});

test('Sales report over all branches includes the monthly chart, in AED', async () => {
  const orders = [{ branchId: 'dubai', totalAmount: 500 }, { branchId: 'oman', totalAmount: 100 }];
  const db = { salesorder: { findMany: async () => orders }, $queryRaw: async () => [{ branchId: 'dubai', month: 'Nov', amount: 300 }, { branchId: 'dubai', month: 'Dec', amount: 200 }, { branchId: 'oman', month: 'Dec', amount: 100 }] };
  const r = await loadModule('src/services/report.service.js', { '@prisma/client': prismaOf(db) }).getSalesReport({}, boss, { headers: { 'x-branch-id': 'all' }, query: {} });
  assert.equal(r.totalRevenue, 1455);
  assert.deepEqual(r.monthlyRevenue, [{ month: 'Nov', amount: 300 }, { month: 'Dec', amount: 1155 }]);
  assert.equal(r.salesByChannel[0].amount, 1455);
});

test('Purchase orders in rials take three decimals; in dirhams still two', () => {
  const item = { name: 'Cable', quantity: 3, unitCost: '1.125', taxRate: 5 };
  const [line] = lines([item], 3);
  assert.deepEqual([line.subtotal, line.taxTotal, line.total].map(String), ['3.375', '0.169', '3.544']);
  assert.equal(String(totals([line]).total), '3.544');
  assert.throws(() => lines([item]), { message: /two decimal/ });
  assert.throws(() => lines([{ ...item, unitCost: '1.1255' }], 3), { message: /three decimal/ });
});

function branches({ counts = {}, current = null } = {}) {
  const out = {};
  const table = name => ({ count: async () => counts[name] || 0 });
  const db = { product: table('product'), deal: table('deal'), quote: table('quote'), salesorder: table('salesorder'), amccontract: table('amccontract'), customer: table('customer'),
    branch: { findUnique: async ({ where }) => where.code ? null : { currency: current }, update: async ({ data }) => (out.saved = data), create: async ({ data }) => (out.saved = data) } };
  out.service = loadModule('src/services/branch.service.js', { '@prisma/client': prismaOf(db) });
  return out;
}

test('A branch currency needs a rate, and is fixed once the branch has priced records', async () => {
  let b = branches();
  await b.service.updateBranch('oman', { name: 'Oman', currency: 'omr' }); assert.deepEqual(b.saved, { name: 'Oman', currency: 'OMR' });
  await b.service.updateBranch('oman', { currency: 'AED' }); assert.equal(b.saved.currency, null); // the company currency
  await b.service.createBranch({ name: 'Muscat', code: 'mct', currency: 'OMR' }); assert.equal(b.saved.currency, 'OMR');
  await b.service.createBranch({ name: 'Sharjah', code: 'shj' }); assert.equal(b.saved.currency, null);
  for (const bad of ['EUR', 'GBP', 'RIAL', 5, { set: 'OMR' }]) await assert.rejects(b.service.updateBranch('oman', { currency: bad }), { statusCode: 400 });
  b = branches({ counts: { product: 2, quote: 1 } });
  await assert.rejects(b.service.updateBranch('oman', { currency: 'OMR' }), { statusCode: 409, message: /already has products, quotes/ });
  b = branches({ counts: { quote: 1 }, current: 'OMR' });
  await b.service.updateBranch('oman', { name: 'New name', currency: 'OMR' }); assert.equal(b.saved.name, 'New name'); // unchanged currency is fine
});

test('A currency used by a branch cannot be removed or lose its rate', async () => {
  const db = { settings: { findUnique: async () => ({ value: JSON.stringify(RATES) }), upsert: async () => {} }, branch: { findMany: async () => [{ name: 'Oman', currency: 'OMR' }] }, quote: { count: async () => 0 }, salesorder: { count: async () => 0 } };
  const { saveCurrencies } = loadModule('src/services/settings.service.js', { '@prisma/client': prismaOf(db) });
  await assert.rejects(saveCurrencies(RATES.filter(c => c.code !== 'OMR')), { statusCode: 409, message: /Oman works in OMR/ });
  await assert.rejects(saveCurrencies(RATES.map(c => ({ ...c, rate: undefined }))), { statusCode: 409 });
  await saveCurrencies(RATES.filter(c => c.code !== 'USD'));
});

test('Over all branches the same pipeline stage is shown once, and a new stage joins the default pipeline', async () => {
  const none = { groupBy: async () => [], count: async () => 0, findMany: async () => [] };
  const db = { lead: none, task: none, activity: none, deal: none, salesorder: none, pipeline: { findFirst: async ({ where }) => where.isDefault && { id: 'main' } },
    pipelinestage: { create: async ({ data }) => data, findMany: async () => [{ name: 'Discovery', deal: [{ branchId: 'dubai', value: 100 }] }, { name: 'Won', deal: [] }, { name: 'Discovery', deal: [{ branchId: 'oman', value: 10 }] }] } };
  const s = await loadModule('src/services/dashboard.service.js', { '@prisma/client': prismaOf(db) }).getSummary(boss, { headers: { 'x-branch-id': 'all' }, query: {} });
  assert.deepEqual(s.pipeline, [{ stageName: 'Discovery', dealCount: 2, stageValue: 195.5 }, { stageName: 'Won', dealCount: 0, stageValue: 0 }]);
  const { createStage } = loadModule('src/services/pipeline.service.js', { '@prisma/client': prismaOf(db) });
  const stage = await createStage({ name: 'Discovery', order: 1, probability: 10, branchId: 'oman' }, boss);
  assert.deepEqual([stage.pipelineId, stage.branchId], ['main', 'oman']);
});
