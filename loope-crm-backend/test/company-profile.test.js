const { test } = require('node:test');
const assert = require('node:assert/strict');
const loadModule = require('./helpers/load-module');
const { quotePdf } = require('../src/utils/quotePdf');

function service(stored = null) {
  let row = stored ? { key: 'COMPANY_PROFILE', value: JSON.stringify(stored) } : null;
  const db = { settings: {
    findUnique: async () => row,
    upsert: async ({ create, update }) => { row = row ? { ...row, ...update } : create; return row; }
  } };
  return loadModule('src/services/companyProfile.service.js', { '@prisma/client': { PrismaClient: class { constructor() { return db; } } } });
}

test('Company profile falls back to the built-in Looppe details and saves trimmed fields', async () => {
  const company = service();
  const initial = await company.getProfile();
  assert.equal(initial.name, 'Looppe Design and Technology'); assert.equal(initial.vatRate, 5);
  const saved = await company.updateProfile({ name: '  Looppe LLC ', bankIban: ' AE070331234567890123456 ', vatRate: '7.5' });
  assert.equal(saved.name, 'Looppe LLC'); assert.equal(saved.bankIban, 'AE070331234567890123456'); assert.equal(saved.vatRate, 7.5);
  assert.equal(saved.trn, initial.trn, 'untouched fields keep their value');
});

test('Company profile rejects invalid input', async () => {
  const company = service();
  for (const input of [{ name: '' }, { vatRate: 150 }, { vatRate: 'x' }, { email: 'not-an-email' }, { trn: 123 }, { quoteTerms: 'x'.repeat(4001) }, []]) {
    await assert.rejects(company.updateProfile(input), { statusCode: 400 }, JSON.stringify(input).slice(0, 40));
  }
});

test('Logo uploads accept only PNG or JPEG within 2 MB', async () => {
  const company = service();
  await assert.rejects(company.setLogo({ buffer: Buffer.from('GIF89a....') }), { statusCode: 400 });
  await assert.rejects(company.setLogo({ buffer: Buffer.alloc(2 * 1024 * 1024 + 1) }), { statusCode: 413 });
});

test('Quotation PDF renders with bank details and custom terms', async () => {
  const issuer = { name: 'Looppe', address: 'Dubai', trn: '1', vatRate: 5, bankName: 'Emirates NBD', bankIban: 'AE07', quoteTerms: 'Delivery in 2 weeks\nPrices valid 15 days' };
  const buffer = await quotePdf({ quoteNumber: 'QT-1', mode: 'SIMPLE', createdAt: new Date(), items: [{ productName: 'Item', quantity: 1, totalPrice: 10 }], deal: { title: 'D' } }, { customer: { name: 'C' }, issuer });
  assert.equal(buffer.subarray(0, 5).toString(), '%PDF-');
});
