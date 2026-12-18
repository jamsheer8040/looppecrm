const { test } = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');
const { initializeEmptyDatabase, checkDatabase } = require('../scripts/database');
const { bootstrapAdmin } = require('../scripts/bootstrap-admin');

test('Initialization refuses any populated schema before invoking migrations', async () => {
  let called = false;
  await assert.rejects(initializeEmptyDatabase({ $queryRaw: async () => [{ TABLE_NAME: 'customer' }] }, () => { called = true; }), /contains tables/);
  assert.equal(called, false);
});

test('Empty initialization deploys migrations and propagates failure', async () => {
  const db = { $queryRaw: async () => [] };
  await initializeEmptyDatabase(db, args => { assert.deepEqual(args, ['migrate', 'deploy']); return 0; });
  await assert.rejects(initializeEmptyDatabase(db, () => 1), /Migration failed/);
});

test('Readiness fails on schema drift and checks migration history only after matching schema', async () => {
  const calls = [];
  await assert.rejects(checkDatabase({ $queryRaw: async () => [] }, args => { calls.push(args); return 2; }), /differs/);
  assert.equal(calls.length, 1);
  await assert.rejects(checkDatabase({ $queryRaw: async () => [] }, args => args[1] === 'status' ? 1 : 0), /history/);
});

test('Bootstrap creates a SUPER with hashed private credentials and no branch allocation', async () => {
  let saved;
  const db = { $transaction: async (run, options) => {
    assert.equal(options.isolationLevel, 'Serializable');
    return run({ user: { count: async () => 0, create: async args => { saved = args.data; return { id: 'new' }; } } });
  } };
  const password = 'temporary-test-secret-985';
  await bootstrapAdmin(db, { email: 'OWNER@example.com', name: ' Owner ', password });
  assert.equal(saved.role, 'SUPER');
  assert.equal(saved.branchId, null);
  assert.equal(saved.email, 'owner@example.com');
  assert.equal(saved.name, 'Owner');
  assert.notEqual(saved.passwordHash, password);
  assert.ok(await bcrypt.compare(password, saved.passwordHash));
});

test('Bootstrap refuses an existing account database without account writes', async () => {
  const db = { $transaction: async run => run({ user: { count: async () => 1, create: () => assert.fail('Must not create account') } }) };
  await assert.rejects(bootstrapAdmin(db, { email: 'owner@example.com', name: 'Owner', password: 'temporary-test-secret-985' }), /users already exist/);
});

test('Bootstrap rejects invalid identity and weak or bcrypt-truncated passwords before database access', async () => {
  const good = { email: 'owner@example.com', name: 'Owner', password: 'temporary-test-secret-985' };
  for (const overrides of [{ email: 'bad' }, { name: ' ' }, { password: 'weak' }, { password: 'a'.repeat(73) }, { password: '😀'.repeat(20) }]) {
    await assert.rejects(bootstrapAdmin({}, { ...good, ...overrides }), /BOOTSTRAP_ADMIN/);
  }
});
