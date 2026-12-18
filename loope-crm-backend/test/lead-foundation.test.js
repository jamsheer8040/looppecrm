const { test } = require('node:test');
const assert = require('node:assert/strict');
const loadModule = require('./helpers/load-module');
const { normalizeLeadPhone } = require('../src/utils/leadPhone');
const { leadFields } = require('../src/utils/leadFields');
const { checkLeadPhones } = require('../scripts/lead-foundation-preflight');

for (const value of ['0502029780', '502029780', '+971502029780', '00971502029780', '971502029780', '+971 50 202 9780']) {
  test(`Phone normalization: ${value}`, () => assert.equal(normalizeLeadPhone(value), '+971502029780'));
}
for (const value of ['', null, '0000', '123', '020 7946 0958', 'call +971502029780', '+971+502029780', '+012345678901', '+971502029780'.repeat(2)]) {
  test(`Reject invalid phone: ${String(value)}`, () => assert.throws(() => normalizeLeadPhone(value), { statusCode: 400 }));
}
test('International country codes are preserved without inventing UAE numbers', () => {
  assert.equal(normalizeLeadPhone('+44 20 7946 0958'), '+442079460958');
  assert.equal(normalizeLeadPhone('00442079460958'), '+442079460958');
  assert.equal(normalizeLeadPhone('+682 20000'), '+68220000');
});
test('Creation requires identity and phone, has no B2B classification, and ignores client score', () => {
  const data = leadFields({ company: ' Example ', phone: '0502029780', score: 100 }, true);
  assert.deepEqual(data, { company: 'Example', phone: '+971502029780', normalizedPhone: '+971502029780' });
  assert.throws(() => leadFields({ company: 'Example' }, true), { statusCode: 400 });
  for (const status of ['LOST', 'ARCHIVED']) {
    assert.throws(() => leadFields({ company: 'Example', phone: '0502029780', status }, true), { statusCode: 400 });
  }
});
test('Lead edits reject protected fields, relation payloads, invalid type and malformed email', () => {
  for (const data of [{ createdById: 'spoof' }, { normalizedPhone: 'spoof' }, { assignedTo: { connect: { id: 'other' } } }, { leadType: 'OTHER' }, { email: 'invalid' }, { company: ' ' }]) {
    assert.throws(() => leadFields(data), { statusCode: 400 });
  }
  for (const leadType of ['COMPANY', 'PERSON', null]) assert.throws(() => leadFields({ leadType }), { statusCode: 400 });
});
test('Preflight identifies invalid/duplicate phones per branch without writing or exposing numbers', async () => {
  const result = await checkLeadPhones({ lead: { findMany: async () => [
    { id: 'a', branchId: 'hq', phone: '0502029780' }, { id: 'b', branchId: 'hq', phone: '+971502029780' },
    { id: 'c', branchId: 'other', phone: '0502029780' }, { id: 'd', branchId: 'hq', phone: null },
  ] } });
  assert.equal(result.total, 4);
  assert.deepEqual(result.issues.map(x => x.reason), ['DUPLICATE_PHONE_IN_BRANCH', 'INVALID_PHONE']);
  assert.equal(JSON.stringify(result).includes('502029780'), false);
});

function fixture({ role = 'ADMIN', permission = true, targetBranch = 'home', targetActive = true, owner = 'actor', scope = 'ALL', duplicate = false } = {}) {
  let record = { id: 'lead', company: 'Example', phone: '+971502029780', normalizedPhone: '+971502029780', leadType: 'COMPANY', createdById: 'creator', assignedToId: owner, branchId: 'home', status: 'NEW', score: 10 };
  const writes = [];
  const db = {
    user: { findUnique: async ({ where }) => ({ id: where.id, branchId: targetBranch, isActive: targetActive }) },
    lead: {
      findUnique: async () => ({ ...record }),
      create: async ({ data }) => { if (duplicate) throw { code: 'P2002', meta: { target: 'lead_branchId_normalizedPhone_key' } }; writes.push(data); return { ...record, ...data }; },
      update: async ({ data }) => { writes.push(data); record = { ...record, ...data }; return record; },
    },
    customer: { create: () => assert.fail('Lead capture must not create a customer') },
  };
  db.$transaction = callback => callback(db);
  db.lead.updateMany = async args => { await db.lead.update(args); return { count: 1 }; };
  db.leadstatushistory = { create: async args => args.data };
  db.activity = { create: async args => args.data };
  const service = loadModule('src/services/lead.service.js', {
    '@prisma/client': { PrismaClient: class { constructor() { return db; } } },
    './settings.service': { getLeadConfig: async () => null },
    './privilege.service': { getUserPermissions: async () => ({ effectivePermissions: { leads: { create: permission, view: permission, edit: permission, assign: permission, scope } } }) },
    '../utils/eventBus': { emit() {} },
  });
  return { service, writes, user: { id: 'actor', role, branchId: 'home' } };
}

test('Capture stamps creator, defaults assignment and creates its audit atomically without a customer', async () => {
  const { service, user } = fixture();
  const result = await service.createLead({ company: 'Example', phone: '0502029780' }, user);
  assert.equal(result.createdById, 'actor'); assert.equal(result.assignedToId, 'actor');
  assert.equal(result.activities.create.userId, 'actor'); assert.equal(result.normalizedPhone, '+971502029780');
});
test('Database unique-phone races become a controlled conflict', async () => {
  const { service, user } = fixture({ duplicate: true });
  await assert.rejects(service.createLead({ company: 'Example', phone: '0502029780' }, user), { statusCode: 409 });
});
test('Permission denial prevents capture before all writes', async () => {
  const { service, user, writes } = fixture({ permission: false });
  await assert.rejects(service.createLead({ company: 'Example', phone: '0502029780' }, user), { statusCode: 403 });
  assert.equal(writes.length, 0);
});
for (const options of [{ targetBranch: 'foreign' }, { targetActive: false }]) {
  test(`Invalid reassignment rejected: ${JSON.stringify(options)}`, async () => {
    const { service, user, writes } = fixture(options);
    await assert.rejects(service.createLead({ company: 'Example', phone: '0502029780', assignedToId: 'another' }, user), { statusCode: 400 });
    assert.equal(writes.length, 0);
  });
}
test('An OWN-scoped supervisor cannot edit another assignee’s lead', async () => {
  const { service, user, writes } = fixture({ scope: 'OWN', owner: 'another' });
  await assert.rejects(service.updateLead('lead', { notes: 'Changed' }, user), /Unauthorized/);
  assert.equal(writes.length, 0);
});
test('Editing cannot transfer branch, rewrite creator, or bypass stage requirements', async () => {
  const { service, user, writes } = fixture();
  for (const data of [{ branchId: 'foreign' }, { createdById: 'actor' }, { status: 'FOLLOW_UP' }, { status: 'LOST' }]) await assert.rejects(service.updateLead('lead', data, user), { statusCode: 400 });
  assert.equal(writes.length, 0);
});
test('Permanent deletion is denied even for SUPER without touching the database', async () => {
  const { service } = fixture();
  await assert.rejects(service.deleteLead('lead', { id: 'actor', role: 'SUPER' }), { statusCode: 403 });
});
