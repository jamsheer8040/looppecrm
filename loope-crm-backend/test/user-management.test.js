const { test } = require('node:test');
const assert = require('node:assert/strict');
const loadModule = require('./helpers/load-module');
const admin = { id: 'admin', role: 'ADMIN', branchId: 'home', allowedBranches: [{ branchId: 'extra' }] };

function fixture(target = { id: 'target', role: 'AGENT', branchId: 'home', allowedBranches: [] }) {
  const writes = [];
  const db = {
    user: {
      findUnique: async () => target,
      create: async args => { writes.push(args); return { id: 'created', ...args.data }; },
      update: async args => { writes.push(args); return { ...target, ...args.data }; },
    },
    userbranch: { deleteMany: async args => { writes.push(args); }, createMany: async args => { writes.push(args); } },
    $transaction: async callback => callback(db),
  };
  const dependencies = {
    '@prisma/client': { PrismaClient: class { constructor() { return db; } } },
    bcryptjs: { hash: async () => 'test-hash' },
    '../socket': { disconnectUser() {} },
  };
  return {
    users: loadModule('src/services/user.service.js', dependencies),
    auth: loadModule('src/services/auth.service.js', dependencies),
    writes,
  };
}

test('ADMIN cannot register a SUPER account', async () => {
  const { auth, writes } = fixture();
  await assert.rejects(auth.register({ name: 'New', email: 'new@example.test', password: 'Password1', role: 'SUPER' }, admin), { statusCode: 403 });
  assert.equal(writes.length, 0);
});

test('ADMIN cannot promote an existing account to SUPER', async () => {
  const { users, writes } = fixture();
  await assert.rejects(users.updateUser('target', { role: 'SUPER' }, admin), { statusCode: 403 });
  assert.equal(writes.length, 0);
});

for (const operation of ['update', 'deactivate']) {
  test(`ADMIN cannot ${operation} a foreign account by ID`, async () => {
    const { users, writes } = fixture({ id: 'target', role: 'AGENT', branchId: 'foreign', allowedBranches: [] });
    const request = operation === 'update' ? users.updateUser('target', { name: 'Changed' }, admin) : users.softDeleteUser('target', admin);
    await assert.rejects(request, { statusCode: 403 });
    assert.equal(writes.length, 0);
  });
}

for (const data of [{ passwordHash: 'attacker-controlled' }, { branch: { connect: { id: 'foreign' } } }, { allowedBranches: { create: { branchId: 'foreign' } } }]) {
  test(`User mass-assignment representation is rejected: ${JSON.stringify(data)}`, async () => {
    const { users, writes } = fixture();
    await assert.rejects(users.updateUser('target', data, admin), { statusCode: 400 });
    assert.equal(writes.length, 0);
  });
}
