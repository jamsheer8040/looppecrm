const { test } = require('node:test');
const assert = require('node:assert/strict');
const loadModule = require('./helpers/load-module');

function createService() {
  const rows = new Map();
  const db = {
    settings: {
      findUnique: async ({ where }) => rows.get(where.key) || null,
      upsert: async ({ where, create, update }) => {
        const next = rows.has(where.key) ? { ...rows.get(where.key), ...update } : create;
        rows.set(where.key, next);
        return next;
      }
    }
  };
  return loadModule('src/services/quoteBuilderSettings.service.js', {
    '@prisma/client': { PrismaClient: class { constructor() { return db; } } }
  });
}

test('Default quote builder columns are returned when a user has no saved settings', async () => {
  const s = createService();
  const res = await s.getUserSettings('user_1');
  assert.deepEqual(
    res.columns.map(c => c.key),
    ['index', 'product', 'desc', 'qty', 'unitCost', 'unitPrice', 'disc', 'total', 'margin']
  );
  assert.ok(res.columns.every(c => c.visible === true));
});

test('Quote builder column structure saves per user and preserves order and visibility', async () => {
  const s = createService();

  await s.saveUserSettings('user_a', {
    columns: [
      { key: 'product', visible: false }, // required stays visible
      { key: 'unitPrice', visible: true },
      { key: 'qty', visible: true },
      { key: 'total', visible: true },
      { key: 'desc', visible: false },
      { key: 'unitCost', visible: false },
      { key: 'disc', visible: false },
      { key: 'margin', visible: false },
      { key: 'index', visible: false }
    ]
  });

  await s.saveUserSettings('user_b', {
    columns: [
      { key: 'index', visible: true },
      { key: 'product', visible: true },
      { key: 'qty', visible: true },
      { key: 'unitPrice', visible: true },
      { key: 'total', visible: true }
    ]
  });

  const savedA = await s.getUserSettings('user_a');
  const savedB = await s.getUserSettings('user_b');
  const defaultC = await s.getUserSettings('user_c');

  assert.deepEqual(
    savedA.columns.filter(c => c.visible).map(c => c.key),
    ['product', 'unitPrice', 'qty', 'total']
  );
  assert.equal(savedA.columns.find(c => c.key === 'product').visible, true);
  assert.equal(savedA.columns.find(c => c.key === 'unitCost').visible, false);

  // Omitted default columns are normalized at the end so structure never loses fields
  assert.deepEqual(
    savedB.columns.slice(0, 5).map(c => c.key),
    ['index', 'product', 'qty', 'unitPrice', 'total']
  );
  assert.equal(savedB.columns.length, s.DEFAULT_COLUMNS.length);

  assert.ok(defaultC.columns.every(c => c.visible === true));
});

test('Quote builder settings reject unauthenticated users or invalid payloads', async () => {
  const s = createService();
  await assert.rejects(s.getUserSettings(''), { statusCode: 401 });
  await assert.rejects(s.saveUserSettings('', { columns: [{ key: 'product', visible: true }] }), { statusCode: 401 });
  await assert.rejects(s.saveUserSettings('user_1', { columns: [] }), { statusCode: 400 });
  await assert.rejects(s.saveUserSettings('user_1', {}), { statusCode: 400 });
});
