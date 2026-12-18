const test = require('node:test');
const assert = require('node:assert/strict');
const { lines, totals, date } = require('../src/utils/purchase');
test('purchase totals use decimal arithmetic and round tax per line', () => {
  const items = lines([{ name: 'Item', quantity: 3, unitCost: '0.10', taxRate: '5' }, { name: 'Other', quantity: 2, unitCost: '19.99', taxRate: '5' }]);
  assert.equal(totals(items).subtotal.toFixed(2), '40.28');
  assert.equal(totals(items).taxTotal.toFixed(2), '2.02');
  assert.equal(totals(items).total.toFixed(2), '42.30');
});
test('purchases reject malformed quantities, amounts and calendar dates', () => {
  for (const quantity of [0, -1, 1.5, '3', Infinity]) assert.throws(() => lines([{ name: 'Item', quantity, unitCost: '10' }]));
  for (const unitCost of ['-1', '1.001', '1e4', NaN]) assert.throws(() => lines([{ name: 'Item', quantity: 1, unitCost }]));
  assert.throws(() => date('2026-02-30')); assert.throws(() => lines([]));
  assert.throws(() => lines([{ name: 'Item', quantity: 1, unitCost: '10', taxRate: '101' }]));
});
