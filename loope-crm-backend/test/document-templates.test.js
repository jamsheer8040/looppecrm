const { test } = require('node:test');
const assert = require('node:assert/strict');
const loadModule = require('./helpers/load-module');

function service() {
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
  return loadModule('src/services/documentTemplates.service.js', { '@prisma/client': { PrismaClient: class { constructor() { return db; } } } });
}

test('Quotation and purchase order are listed with Standard as the default template', async () => {
  const types = await service().listDocumentTypes();
  assert.deepEqual(types.map(t => [t.id, t.defaultTemplate]), [['quotation', 'standard'], ['purchase_order', 'standard'], ['amc_contract', 'standard'], ['amc_statement', 'standard'], ['service_report', 'standard']]);
});

test('Defaults can be saved only for known documents and templates', async () => {
  const s = service();
  const saved = await s.setDefaultTemplate('quotation', 'standard');
  assert.equal(saved.find(t => t.id === 'quotation').defaultTemplate, 'standard');
  await assert.rejects(s.setDefaultTemplate('quotation', 'fancy'), { statusCode: 400 });
  await assert.rejects(s.setDefaultTemplate('invoice', 'standard'), { statusCode: 404 });
});

test('Renderers resolve to the default, or to an explicitly chosen known template', async () => {
  const s = service();
  assert.equal((await s.resolveRenderer('quotation')).templateId, 'standard');
  assert.equal(typeof (await s.resolveRenderer('purchase_order')).render, 'function');
  await assert.rejects(s.resolveRenderer('quotation', 'fancy'), { statusCode: 400 });
});

test('Per-user template preferences isolate each user style until changed', async () => {
  const s = service();
  await s.setUserTemplate('user_a', 'quotation', 'classic');
  await s.setUserTemplate('user_b', 'quotation', 'regular');
  const typesA = await s.listDocumentTypes('user_a');
  const typesB = await s.listDocumentTypes('user_b');
  const typesDefault = await s.listDocumentTypes('user_c');
  assert.equal(typesA.find(t => t.id === 'quotation').userTemplate, 'classic');
  assert.equal(typesB.find(t => t.id === 'quotation').userTemplate, 'regular');
  assert.equal(typesDefault.find(t => t.id === 'quotation').userTemplate, 'standard');
  assert.equal((await s.resolveRenderer('quotation', undefined, 'user_a')).templateId, 'classic');
  assert.equal((await s.resolveRenderer('quotation', undefined, 'user_b')).templateId, 'regular');
  assert.equal((await s.resolveRenderer('quotation', 'standard', 'user_a')).templateId, 'standard');
});
