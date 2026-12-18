const { test } = require('node:test');
const assert = require('node:assert/strict');
const { quoteLines, quoteDocument, quotePdf, classicQuotePdf, regularQuotePdf } = require('../src/utils/quotePdf');

test('Quotation PDF lines add VAT to the discounted line value, matching the reference example', () => {
  const lines = quoteLines({ mode: 'SIMPLE', items: [
    { productName: 'Avanan Advanced Security - Green', quantity: 11, totalPrice: 506 },
    { productName: 'Acronis Cyber Protect Backup - Green Metal', quantity: 13, totalPrice: 429 }
  ] }, 5);
  assert.deepEqual(lines.map(l => [l.unitPrice, l.vat, l.total]), [[46, 25.3, 531.3], [33, 21.45, 450.45]]);
});

test('Group-priced sections keep each item on its own line with a merged section total', () => {
  const quote = { mode: 'SECTIONED', quoteNumber: 'QT-TEST-2', createdAt: new Date(), validUntil: new Date(), deal: { title: 'Deal' }, sections: [
    { title: 'Install', pricingMode: 'GROUP_PRICE', groupPrice: 2000, items: [{ productName: '02-ssc-6844', quantity: 1 }, { productName: 'tz270', quantity: 2 }] },
    { title: 'Licences', pricingMode: 'PER_ITEM', items: [{ productName: 'Seat', quantity: 2, totalPrice: 90 }] }
  ] };
  const doc = quoteDocument(quote, { customer: { name: 'Customer' }, currency: 'AED' });
  const lines = doc.lines;
  assert.equal(lines.length, 3);
  assert.equal(lines[0].name, '02-ssc-6844'); assert.equal(lines[0].quantity, 1); assert.equal(lines[0].groupSpan, 2); assert.equal(lines[0].unitPrice, 2000); assert.equal(lines[0].total, 2100);
  assert.equal(lines[1].name, 'tz270'); assert.equal(lines[1].quantity, 2); assert.equal(lines[1].groupSpan, 0); assert.equal(lines[1].total, 0);
  assert.equal(lines[2].name, 'Seat'); assert.equal(lines[2].groupSpan, 1); assert.equal(lines[2].unitPrice, 45); assert.equal(lines[2].vat, 4.5);
  assert.equal(doc.subtotal, 2090); assert.equal(doc.vatTotal, 104.5); assert.equal(doc.total, 2194.5);
});

test('All quotation PDF templates render with group-priced and non-Latin items', async () => {
  const quote = { quoteNumber: 'QT-TEST-1', mode: 'SECTIONED', createdAt: new Date(), validUntil: new Date(), deal: { title: 'Deal' },
    sections: [
      { title: 'Arabic Group', pricingMode: 'GROUP_PRICE', groupPrice: 500, items: [
        { productName: 'خدمة الأمن', description: 'Arabic name', quantity: 1 },
        { productName: 'Backup unit', description: 'Rack mount', quantity: 2 }
      ] }
    ] };
  const ctx = { customer: { name: 'Customer' }, currency: 'AED' };
  for (const fn of [quotePdf, classicQuotePdf, regularQuotePdf]) {
    const buffer = await fn(quote, ctx);
    assert.equal(buffer.subarray(0, 5).toString(), '%PDF-');
  }
});
