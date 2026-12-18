const { test } = require('node:test');
const assert = require('node:assert/strict');
const loadModule = require('./helpers/load-module');
const { leadFields } = require('../src/utils/leadFields');

function makeDb(initial = {}) {
  const store = new Map(Object.entries(initial).map(([k, v]) => [k, JSON.stringify(v)]));
  const prisma = {
    settings: {
      findUnique: async ({ where }) => (store.has(where.key) ? { key: where.key, value: store.get(where.key) } : null),
      upsert: async ({ where, create, update }) => {
        const val = store.has(where.key) ? update.value : create.value;
        store.set(where.key, val);
        return { key: where.key, value: val };
      }
    }
  };
  return { '@prisma/client': { PrismaClient: class { constructor() { return prisma; } } } };
}

test('Industries master provides defaults and supports add, rename, remove', async () => {
  const deps = makeDb();
  const listMaster = loadModule('src/services/listMaster.service.js', deps);
  const industries = loadModule('src/services/industries.service.js', { './listMaster.service': listMaster });

  const initial = await industries.list();
  assert.ok(initial.includes('Technology'));

  const added = await industries.add('Aerospace');
  assert.ok(added.includes('Aerospace'));

  const renamed = await industries.rename('Aerospace', 'Aviation');
  assert.ok(renamed.includes('Aviation'));
  assert.equal(renamed.includes('Aerospace'), false);

  const removed = await industries.remove('Aviation');
  assert.equal(removed.includes('Aviation'), false);
});

test('Lead sources master preserves built-ins and supports custom add, rename, remove', async () => {
  const sources = loadModule('src/services/leadSources.service.js', makeDb());
  const initial = await sources.list();
  assert.ok(initial.some(s => s.value === 'MANUAL' && s.label === 'Manual Entry'));

  const added = await sources.add({ name: 'Referral' });
  assert.ok(added.some(s => s.value === 'Referral' && s.label === 'Referral'));

  const renamed = await sources.rename('Referral', 'Partner Referral');
  const partner = renamed.find(s => s.value === 'Referral');
  assert.equal(partner?.label, 'Partner Referral');

  const removed = await sources.remove('Referral');
  assert.equal(removed.some(s => s.value === 'Referral'), false);
});

test('Lead fields accept custom configured source strings and reject blank source', () => {
  const valid = leadFields({ company: 'Acme', phone: '0502029780', source: 'Partner Referral' }, true);
  assert.equal(valid.source, 'Partner Referral');
  assert.throws(() => leadFields({ source: '   ' }), { statusCode: 400 });
});
