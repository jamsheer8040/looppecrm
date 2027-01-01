const { test } = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const { once } = require('node:events');
const loadModule = require('./helpers/load-module');
const withMoney = require('./helpers/with-money');
const { readQuoteCurrency, lineToBase, currencyFields } = require('../src/utils/quoteCurrency');
const { quoteTotals } = require('../src/utils/quoteDiscount');
const { quoteDocument, quotePdf, classicQuotePdf, regularQuotePdf } = require('../src/utils/quotePdf');

const RATES = [{ code: 'AED', isDefault: true }, { code: 'USD', rate: 3.6725 }, { code: 'OMR', rate: 9.55 }, { code: 'EUR' }];
const usd = readQuoteCurrency('USD', RATES);

test('The rate comes from Settings; the company currency needs none, and one without a rate is refused', () => {
  for (const own of [undefined, null, '', 'AED', 'aed']) assert.equal(readQuoteCurrency(own, RATES), null);
  assert.deepEqual(usd, { code: 'USD', rate: 3.6725, decimals: 2, baseDecimals: 2 });
  assert.equal(readQuoteCurrency('OMR', RATES).decimals, 3);
  for (const bad of ['EUR', 'GBP', 'U$D', 5, { code: 'USD' }]) assert.throws(() => readQuoteCurrency(bad, RATES), { statusCode: 400 });
  // A draft made before its currency was removed keeps its own rate; a listed one takes the current rate.
  assert.equal(readQuoteCurrency('GBP', RATES, { currency: 'GBP', exchangeRate: '4.6' }).rate, 4.6);
  assert.equal(readQuoteCurrency('USD', RATES, { currency: 'USD', exchangeRate: '3' }).rate, 3.6725);
});

test('A line is converted from its exact total, so small unit prices do not lose money', () => {
  const line = lineToBase({ productName: 'Clip', quantity: 1000, unitPrice: 0.35, unitCost: 1, discountPercent: 0, totalPrice: 350 }, usd);
  assert.equal(line.currencyTotalPrice, 350);
  assert.equal(line.totalPrice, 1285.38); // 350 x 3.6725, not 1000 x 1.29
  assert.equal(line.unitPrice, 1.29);
  assert.equal(line.margin, 22.2); // cost is in AED: (1.285375 - 1) / 1.285375
  const same = { quantity: 1, unitPrice: 5, totalPrice: 5 };
  assert.equal(lineToBase(same, null), same);
});

// An in-memory quotation service that records what is saved.
function fixture({ existing = null } = {}) {
  const saved = {}, deleted = [];
  const db = {
    deal: { findUnique: async () => ({ id: 'd', leadId: 'l', branchId: 'home', ownerId: 'agent', stageId: 's' }) },
    lead: { findUnique: async () => ({ id: 'l', branchId: 'home', assignedToId: 'agent' }) },
    user: { findUnique: async ({ where }) => ({ id: where.id, isActive: true, role: 'AGENT', branchId: 'home', allowedBranches: [] }) },
    pipelinestage: { findFirst: async () => null },
    supplierpricequote: { deleteMany: async () => {} },
    quoteitem: { deleteMany: async () => { deleted.push('items'); } },
    quotesection: { deleteMany: async () => { deleted.push('sections'); } },
    quote: {
      findFirst: async () => null, count: async () => 1, findUnique: async () => existing,
      create: async ({ data }) => { saved.quote = data; return { id: 'q', ...data, items: [], sections: [] }; },
      update: async ({ data }) => { saved.quote = data; return { id: 'q', ...data, items: [], sections: [] }; }
    }
  };
  const prisma = { PrismaClient: class { constructor() { return withMoney(db, { currencies: RATES }); } } };
  const service = loadModule('src/services/quote.service.js', {
    '@prisma/client': prisma,
    './supplierPriceQuote.service': loadModule('src/services/supplierPriceQuote.service.js', { '@prisma/client': prisma }),
    '../socket': { getIo: () => null }, '../utils/eventBus': { emit() {} },
    '../utils/accountOwner': { usualOwner: async () => 'agent', setFirstOwner: async () => {} },
    '../utils/assignee': { newAssignee: async () => 'agent', notifyAssigned: async () => {} },
    './incentiveStars.service': { awardSafe: async () => {}, reverseSafe: async () => {} }
  });
  return { service, saved, deleted };
}
const agent = { id: 'agent', role: 'AGENT', branchId: 'home' };
const items = [{ productName: 'Laptop', quantity: 3, unitPrice: 333.33, unitCost: 900, discountPercent: 5 }, { productName: 'Bag', quantity: 7, unitPrice: 9.99, unitCost: 20 }];

test('A sales agent can quote in dollars: the customer prices are kept, everything else is saved in AED', async () => {
  const { service, saved } = fixture();
  await service.createQuoteFor({ dealId: 'd' }, agent, { mode: 'SIMPLE', currency: 'USD', globalDiscount: 10, items, exchangeRate: 99, currencyTotal: 1 });
  const q = saved.quote, lines = q.items.create;
  assert.equal(q.currency, 'USD'); assert.equal(q.exchangeRate, 3.6725); // a rate sent by the browser is ignored
  assert.deepEqual(lines.map(l => [l.currencyUnitPrice, l.currencyTotalPrice]), [[333.33, 949.99], [9.99, 69.93]]);
  assert.deepEqual(lines.map(l => [l.unitPrice, l.totalPrice, l.unitCost]), [[1224.15, 3488.84, 900], [36.69, 256.82, 20]]);
  assert.equal(q.currencyTotal, 917.93);
  assert.equal(q.totalAmount, quoteTotals([3488.84, 256.82], 0, 10).totalAmount);
  // The customer's document adds up in dollars and matches the saved dollar total.
  const doc = quoteDocument({ ...q, items: lines, createdAt: new Date() }, { customer: { name: 'C' }, currency: q.currency });
  assert.equal(doc.subtotal, 917.93); assert.equal(doc.currency, 'USD');
  assert.ok(doc.terms.some(t => t.includes('All prices are in USD')));
});

test('A sectioned quotation in Omani rials keeps three decimals, with group and item prices', async () => {
  const { service, saved } = fixture();
  await service.createQuoteFor({ dealId: 'd' }, agent, { mode: 'SECTIONED', currency: 'OMR', sections: [
    { title: 'Install', pricingMode: 'GROUP_PRICE', groupPrice: 125.505, items: [{ productName: 'Work', quantity: 1 }] },
    { title: 'Parts', pricingMode: 'PER_ITEM', items: [{ productName: 'Cable', quantity: 3, unitPrice: 1.125, unitCost: 5 }] }
  ] });
  const q = saved.quote, sections = q.sections.create.map(s => ({ ...s, items: s.items.create }));
  assert.equal(sections[0].currencyGroupPrice, 125.505); assert.equal(sections[0].groupPrice, 1198.57);
  assert.equal(sections[1].items[0].currencyTotalPrice, 3.375); assert.equal(sections[1].items[0].totalPrice, 32.23);
  assert.equal(q.currencyTotal, 128.88); assert.equal(q.totalAmount, 1230.8);
  const quote = { ...q, sections, createdAt: new Date(), validUntil: new Date() }, ctx = { customer: { name: 'C' }, currency: 'OMR' };
  const doc = quoteDocument(quote, ctx);
  assert.deepEqual([doc.decimals, doc.subtotal, doc.vatTotal, doc.total], [3, 128.88, 6.444, 135.324]);
  assert.match(doc.amountInWords, /OMR and 324\/1000 only/);
  for (const render of [quotePdf, classicQuotePdf, regularQuotePdf]) assert.equal((await render(quote, ctx)).subarray(0, 5).toString(), '%PDF-');
});

test('An AED quotation is saved exactly as before', async () => {
  const { service, saved } = fixture();
  await service.createQuoteFor({ dealId: 'd' }, agent, { mode: 'SIMPLE', items });
  assert.deepEqual([saved.quote.currency, saved.quote.exchangeRate, saved.quote.currencyTotal], [null, null, null]);
  assert.equal(saved.quote.items.create[0].unitPrice, 333.33);
  assert.equal(saved.quote.items.create[0].currencyUnitPrice, undefined);
});

test('Editing: a currency that cannot be used is refused before the saved lines are touched; going back to AED clears it', async () => {
  const existing = { id: 'q', branchId: 'home', status: 'DRAFT', mode: 'SIMPLE', globalDiscount: 0, currency: 'USD', exchangeRate: '3.5', items: [], sections: [] };
  const refused = fixture({ existing });
  await assert.rejects(refused.service.updateQuote('q', { currency: 'EUR', items }, agent), { statusCode: 400 });
  assert.deepEqual(refused.deleted, []);
  const kept = fixture({ existing });
  await kept.service.updateQuote('q', { currency: 'USD', items }, agent);
  assert.equal(kept.saved.quote.exchangeRate, 3.6725);
  assert.equal(kept.saved.quote.items.create[0].currencyUnitPrice, 333.33);
  const back = fixture({ existing });
  await back.service.updateQuote('q', { currency: 'AED', items }, agent);
  assert.deepEqual([back.saved.quote.currency, back.saved.quote.exchangeRate, back.saved.quote.currencyTotal], [null, null, null]);
});

test('Recalling a quotation to Draft finishes without an error', async () => {
  const { service, saved } = fixture({ existing: { id: 'q', quoteNumber: 'QT', branchId: 'home', status: 'APPROVED', salesorder: [], dealId: 'd' } });
  await service.recallQuote('q', { ...agent, role: 'MANAGER' });
  assert.equal(saved.quote.status, 'DRAFT');
});

test('The order total is the sum of its AED lines', () => {
  const lines = [lineToBase({ quantity: 3, unitPrice: 0.99, discountPercent: 0 }, usd), lineToBase({ quantity: 11, unitPrice: 7.77, discountPercent: 3 }, usd)];
  assert.equal(quoteTotals(lines.map(l => l.totalPrice), 0, 0).totalAmount, Math.round(lines.reduce((s, l) => s + l.totalPrice, 0) * 100) / 100);
  assert.equal(currencyFields(usd, { items: lines }, 0).currencyTotal, 85.88);
});

function settings({ quotes = 0, stored = [{ code: 'AED', name: 'Dirham', symbol: 'AED', isDefault: true }] } = {}) {
  const out = { saved: null };
  const db = { settings: { findUnique: async () => ({ value: JSON.stringify(stored) }), upsert: async ({ update }) => { out.saved = JSON.parse(update.value); } }, quote: { count: async () => quotes }, salesorder: { count: async () => 0 } };
  out.service = loadModule('src/services/settings.service.js', { '@prisma/client': { PrismaClient: class { constructor() { return withMoney(db); } } } });
  return out;
}
const AED = { code: 'AED', name: 'Dirham', symbol: 'AED', isDefault: true };

test('Currencies are checked when an admin saves them', async () => {
  const s = settings({ quotes: 3 });
  await s.service.saveCurrencies([AED, { code: 'usd ', name: 'US Dollar', symbol: '$', rate: '3.6725', extra: 1 }, { code: 'EUR', name: 'Euro', symbol: '€', rate: '' }]);
  assert.deepEqual(s.saved, [AED, { code: 'USD', name: 'US Dollar', symbol: '$', isDefault: false, rate: 3.6725 }, { code: 'EUR', name: 'Euro', symbol: '€', isDefault: false }]);
  const usdRow = { code: 'USD', name: 'US Dollar', symbol: '$' };
  for (const bad of [undefined, [], [{ ...usdRow, rate: 3 }], [AED, { ...usdRow, rate: 0 }], [AED, { ...usdRow, rate: -1 }], [AED, { ...usdRow, rate: 'x' }], [AED, usdRow, usdRow], [AED, { ...usdRow, code: 'DOLLAR' }], [AED, { ...usdRow, isDefault: true }]]) {
    await assert.rejects(s.service.saveCurrencies(bad), { statusCode: 400 });
  }
});

test('The default currency cannot change once quotes or orders exist', async () => {
  const switched = [{ ...AED, isDefault: false, rate: 0.27 }, { code: 'USD', name: 'US Dollar', symbol: '$', isDefault: true }];
  await assert.rejects(settings({ quotes: 1 }).service.saveCurrencies(switched), { statusCode: 409, message: /in AED/ });
  const empty = settings(); await empty.service.saveCurrencies(switched);
  assert.equal(empty.saved[1].isDefault, true);
});

test('Any signed-in user reads the currency list; only an admin saves it or reads other settings', async t => {
  let role = 'AGENT';
  const router = loadModule('src/routes/settings.routes.js', {
    '../middleware/auth.middleware': {
      authenticate: (req, res, next) => (role ? ((req.user = { id: 'u', role }), next()) : res.status(401).end()),
      authorize: (...roles) => (req, res, next) => (roles.includes(req.user.role) ? next() : res.status(403).end())
    },
    '../controllers/settings.controller': new Proxy({}, { get: () => (req, res) => res.json({ success: true }) })
  });
  const app = express().use('/settings', router);
  const server = app.listen(0, '127.0.0.1'); await once(server, 'listening'); t.after(() => server.close());
  const call = async (path, method = 'GET') => (await fetch(`http://127.0.0.1:${server.address().port}/settings${path}`, { method })).status;
  for (role of ['AGENT', 'MANAGER', 'ENGINEER']) {
    assert.equal(await call('/currencies'), 200);
    assert.equal(await call('/currencies', 'POST'), 403);
    assert.equal(await call('/lead-config'), 403);
  }
  role = null; assert.equal(await call('/currencies'), 401);
  role = 'ADMIN'; assert.equal(await call('/currencies', 'POST'), 200);
});
