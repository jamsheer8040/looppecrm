const { test } = require('node:test');
const assert = require('node:assert/strict');
const loadModule = require('./helpers/load-module');

function fixture(authenticateToken) {
  const handlers = {};
  const disconnectedRooms = [];
  const fakeIo = {
    use: handler => { handlers.authenticate = handler; },
    on: (event, handler) => { handlers[event] = handler; },
    in: room => ({ disconnectSockets: force => { disconnectedRooms.push([room, force]); } }),
  };
  const service = loadModule('src/socket.js', {
    'socket.io': () => fakeIo,
    './services/session.service': { authenticateToken },
  });
  service.init({}, { jwtSecret: 'test-secret' });
  return { handlers, service, disconnectedRooms };
}

test('Socket handshake rejects inactive accounts and missing tokens', async () => {
  const { handlers } = fixture(async () => { throw { statusCode: 401 }; });
  for (const auth of [{}, { token: 'valid-but-disabled' }]) {
    let error;
    await handlers.authenticate({ handshake: { auth }, data: {} }, err => { error = err; });
    assert.ok(error instanceof Error);
  }
});

test('Socket handshake and role-room subscription use current account state', async () => {
  const user = { id: 'u', role: 'AGENT', email: 'u@test.local', branchId: 'new' };
  const { handlers, service, disconnectedRooms } = fixture(async (token, secret) => {
    assert.equal(token, 'stale-super-token');
    assert.equal(secret, 'test-secret');
    return { user };
  });
  const rooms = [];
  const socket = { handshake: { auth: { token: 'stale-super-token' } }, data: {}, join: room => rooms.push(room), on: () => {} };
  let calls = 0;
  await handlers.authenticate(socket, err => { assert.equal(err, undefined); calls += 1; });
  assert.equal(calls, 1);
  handlers.connection(socket);
  assert.deepEqual(rooms, ['user_u', 'role_AGENT']);
  service.disconnectUser('u');
  assert.deepEqual(disconnectedRooms, [['user_u', true]]);
});

test('Deactivation disconnects existing sockets after the database update', async () => {
  const sequence = [];
  const service = loadModule('src/services/user.service.js', {
    '@prisma/client': { PrismaClient: class { user = { findUnique: async () => ({ id: 'u', role: 'AGENT', branchId: 'home', allowedBranches: [] }), update: async args => {
      assert.deepEqual(args.data, { isActive: false });
      sequence.push('database');
      return { id: 'u', isActive: false };
    } }; } },
    '../socket': { disconnectUser: id => { sequence.push(`disconnect:${id}`); } },
  });
  await service.softDeleteUser('u', { id: 'super', role: 'SUPER' });
  assert.deepEqual(sequence, ['database', 'disconnect:u']);
});

for (const data of [{ role: 'AGENT' }, { branchId: 'new' }, { isActive: false }, { allowedBranchIds: [] }]) {
  test(`Account access update ${Object.keys(data)[0]} disconnects existing sockets`, async () => {
    const disconnected = [];
    const service = loadModule('src/services/user.service.js', {
      '@prisma/client': { PrismaClient: class {
        user = { findUnique: async () => ({ id: 'u', role: 'AGENT', branchId: 'home', allowedBranches: [] }), update: async () => ({ id: 'u' }) };
        userbranch = { deleteMany: async () => {} };
        branch = { findMany: async args => args.where.id.in.map(id => ({ id })) };
        $transaction = callback => callback(this);
      } },
      '../socket': { disconnectUser: id => disconnected.push(id) },
    });
    await service.updateUser('u', data, { id: 'super', role: 'SUPER' });
    assert.deepEqual(disconnected, ['u']);
  });
}
