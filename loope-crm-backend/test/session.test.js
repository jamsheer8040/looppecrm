const { test } = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const loadModule = require('./helpers/load-module');
const secret = 'isolated-test-signing-secret';

function sessionFixture(findUnique) {
  return loadModule('src/services/session.service.js', {
    '@prisma/client': { PrismaClient: class { user = { findUnique }; } },
  });
}

test('Existing token uses current role, branch, and allocations after demotion/reassignment', async () => {
  const current = { id: 'u', email: 'u@test.local', role: 'AGENT', branchId: 'new', isActive: true, allowedBranches: [{ branchId: 'extra' }] };
  const token = jwt.sign({ id: 'u', role: 'SUPER', branchId: 'old' }, secret, { expiresIn: '1h' });
  let query;
  const session = sessionFixture(async args => { query = args; return current; });
  assert.deepEqual((await session.authenticateToken(token, secret)).user, current);
  assert.deepEqual(query.where, { id: 'u' });
  assert.equal(query.select.allowedBranches.select.branchId, true);
});

for (const current of [null, { id: 'u', isActive: false }]) {
  test(`Signed token rejected for ${current ? 'disabled' : 'deleted'} account`, async () => {
    const session = sessionFixture(async () => current);
    await assert.rejects(session.authenticateToken(jwt.sign({ id: 'u' }, secret), secret), { statusCode: 401 });
  });
}

test('Expired, invalid, and malformed identity tokens fail before database lookup', async () => {
  const session = sessionFixture(() => { throw new Error('Database must not be called'); });
  for (const token of ['invalid', jwt.sign({ id: 'u' }, 'other'), jwt.sign({ id: 'u', exp: 1 }, secret), jwt.sign({ id: { not: null } }, secret), jwt.sign({}, secret)]) {
    await assert.rejects(session.authenticateToken(token, secret), { statusCode: 401 });
  }
});

test('Database failures propagate as infrastructure errors', async () => {
  const unavailable = new Error('Database unavailable');
  const session = sessionFixture(async () => { throw unavailable; });
  await assert.rejects(session.authenticateToken(jwt.sign({ id: 'u' }, secret), secret), err => err === unavailable);
});
