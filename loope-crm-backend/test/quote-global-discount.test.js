const { test } = require('node:test');
const assert = require('node:assert/strict');
const loadModule = require('./helpers/load-module');
const withMoney = require('./helpers/with-money');
const { readGlobalDiscount, quoteTotals, sectionNets } = require('../src/utils/quoteDiscount');
const { quoteDocument } = require('../src/utils/quotePdf');

test('The global discount is checked, and keeps its value when it is not sent', () => {
  assert.equal(readGlobalDiscount(undefined, 7.5), 7.5);
  assert.equal(readGlobalDiscount('', 7.5), 0);
  assert.equal(readGlobalDiscount('12.5'), 12.5);
  for (const bad of [-1, 101, 'abc']) assert.throws(() => readGlobalDiscount(bad), { statusCode: 400 });
});

test('Totals take the global discount on top of item discounts', () => {
  assert.deepEqual(quoteTotals([1000], 0, 10), { totalAmount: 900, discountPercent: 10 });
  assert.deepEqual(quoteTotals([900], 10, 10), { totalAmount: 810, discountPercent: 19 });
  assert.deepEqual(quoteTotals([500], 0, 0), { totalAmount: 500, discountPercent: 0 });
});

test('The saved total equals the quotation document, including group-priced sections and uneven amounts', () => {
  const sections = [
    { title: 'A', pricingMode: 'GROUP_PRICE', groupPrice: 2000.55, items: [{ productName: 'x', quantity: 1 }, { productName: 'y', quantity: 2 }] },
    { title: 'B', pricingMode: 'PER_ITEM', items: [{ productName: 'z', quantity: 3, totalPrice: 33.33 }, { productName: 'w', quantity: 1, totalPrice: 0.99 }] }
  ];
  const doc = quoteDocument({ mode: 'SECTIONED', quoteNumber: 'Q', createdAt: new Date(), validUntil: new Date(), globalDiscount: '7.50', sections }, { customer: { name: 'C' } });
  assert.equal(doc.subtotal, quoteTotals(sectionNets(sections), 0, 7.5).totalAmount);
});

test('The customer statement adds VAT, and a cancelled order is listed but not owed', async () => {
  const db = {
    customer: { findUnique: async () => ({ id: 'c', name: 'C', branchId: 'home' }) },
    salesorder: { findMany: async () => [
      { id: '1', orderNumber: 'SO-1', totalAmount: '9600', status: 'COMPLETED' },
      { id: '2', orderNumber: 'SO-2', totalAmount: '100.10', status: 'NEW' },
      { id: '3', orderNumber: 'SO-3', totalAmount: '500', status: 'CANCELLED' }
    ] }
  };
  const service = loadModule('src/services/customer.service.js', {
    '@prisma/client': { PrismaClient: class { constructor() { return withMoney(db); } } },
    './companyProfile.service': { getProfile: async () => ({ vatRate: 5 }) }
  });
  const out = await service.getCustomerStatement('c', {}, { id: 'a', role: 'SUPER_ADMIN', branchId: 'home' });
  assert.deepEqual(out.transactions.map(t => [t.net, t.vat, t.amount, t.balance]), [[9600, 480, 10080, 0], [100.1, 5.01, 105.11, 105.11], [500, 25, 525, 0]]);
  assert.equal(out.summary.totalInvoiced, 10185.11);
  assert.equal(out.summary.totalPaid, 10080);
  assert.equal(out.summary.outstandingBalance, 105.11);
});
