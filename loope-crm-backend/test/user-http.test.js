const { test } = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const { once } = require('node:events');
const loadModule = require('./helpers/load-module');
const userFixture = require('./helpers/user-fixture');

async function fixture(t, options = {}) {
  const instance = userFixture(options);
  const middleware = loadModule('src/middleware/auth.middleware.js', {
    '../services/session.service': { authenticateToken: async () => ({ user: structuredClone(instance.records.get(instance.actor.id)) }) },
    '../services/privilege.service': instance.privileges,
    '../config': { jwtSecret: 'unused-in-session-stub' },
  });
  const app = express();
  app.use(express.json());
  for (const [prefix, name, service] of [['users', 'user', instance.users], ['auth', 'auth', instance.auth], ['privileges', 'privilege', instance.privileges]]) {
    const controller = loadModule(`src/controllers/${name}.controller.js`, { [`../services/${name}.service`]: service });
    app.use(`/${prefix}`, loadModule(`src/routes/${name}.routes.js`, {
      '../middleware/auth.middleware': middleware,
      [`../controllers/${name}.controller`]: controller,
    }));
  }
  app.use((err, req, res, next) => res.status(err.statusCode || 500).json({ message: err.message }));
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve, reject) => {
    server.close(err => err ? reject(err) : resolve()); server.closeAllConnections();
  }));
  return {
    ...instance,
    request: (method, path, body) => fetch(`http://127.0.0.1:${server.address().port}${path}`, {
      method, headers: { Authorization: 'Bearer session-stub', 'Content-Type': 'application/json' },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    }),
  };
}

test('HTTP ADMIN cannot create or promote SUPER accounts', async t => {
  const { request, writes } = await fixture(t);
  assert.equal((await request('POST', '/auth/register', { name: 'New', email: 'new@example.test', password: 'Password1', role: 'SUPER' })).status, 403);
  assert.equal((await request('PUT', '/users/target', { role: 'SUPER' })).status, 403);
  assert.equal(writes.length, 0);
});

test('HTTP foreign-user reads, mutations, permission changes, and upload guard all deny access', async t => {
  const { request, writes } = await fixture(t, { target: { id: 'target', role: 'AGENT', branchId: 'foreign', allowedBranches: [] } });
  for (const [method, path, body] of [
    ['GET', '/users/target'], ['GET', '/users/target/comprehensive'],
    ['PUT', '/users/target', { name: 'Changed' }], ['DELETE', '/users/target'],
    ['GET', '/privileges/users/target'], ['PUT', '/privileges/users/target', { customPermissions: {} }],
    ['PUT', '/users/target/avatar', {}],
  ]) {
    const response = await request(method, path, body);
    assert.equal(response.status, 403, `${method} ${path}: ${await response.text()}`);
    assert.equal(writes.length, 0);
  }
});

test('HTTP raw Prisma relation and passwordHash payloads cannot reach user writes', async t => {
  const { request, writes } = await fixture(t);
  for (const body of [{ passwordHash: 'bad' }, { branch: { connect: { id: 'foreign' } } }, { allowedBranches: { create: { branchId: 'foreign' } } }]) {
    assert.equal((await request('PUT', '/users/target', body)).status, 400);
  }
  assert.equal(writes.length, 0);
});

test('HTTP self profile updates work for AGENT; account administration remains denied', async t => {
  const actor = { id: 'target', role: 'AGENT', branchId: 'home', allowedBranches: [] };
  const { request } = await fixture(t, { actor });
  assert.equal((await request('PUT', '/users/target', { name: 'Self', avatar: 'https://example.test/avatar.png' })).status, 200);
  assert.equal((await request('PUT', '/users/target', { role: 'ADMIN' })).status, 403);
  assert.equal((await request('PUT', '/users/target', { isActive: false })).status, 403);
});

test('HTTP valid ENGINEER creation and password reset use the existing editor contract', async t => {
  const { request, records } = await fixture(t);
  const response = await request('POST', '/auth/register', { name: 'Engineer', email: 'engineer@example.test', password: 'Password1', role: 'ENGINEER', branchId: 'extra', allowedBranchIds: ['extra'], customPermissions: {} });
  assert.equal(response.status, 201, await response.text());
  assert.equal(records.get('created').role, 'ENGINEER');
  assert.equal((await request('PUT', '/users/target', { password: 'NewPassword1' })).status, 200);
  assert.equal(records.get('target').passwordHash, 'hashed:NewPassword1');
});

test('HTTP ADMIN retains global role-default writes, while privilege escalation is denied', async t => {
  const { request, matrices } = await fixture(t);
  assert.equal((await request('PUT', '/privileges/roles/AGENT', { permissions: { leads: { view: true } } })).status, 200);
  assert.deepEqual(JSON.parse(matrices.get('AGENT')), { leads: { view: true } });
  assert.equal((await request('PUT', '/privileges/roles/AGENT', { permissions: { branches: { edit: true } } })).status, 403);
});

test('HTTP password-only and email-only edits cannot impersonate a stronger ADMIN', async t => {
  const { request, records, writes } = await fixture(t, { target: { id: 'target', role: 'ADMIN', branchId: 'home', allowedBranches: [{ branchId: 'home' }] } });
  records.get('admin').customPermissions = JSON.stringify({ settings: { manage_roles: false } });
  assert.equal((await request('PUT', '/users/target', { password: 'NewPassword1' })).status, 403);
  assert.equal((await request('PUT', '/users/target', { email: 'other@example.test' })).status, 403);
  assert.equal(writes.length, 0);
});

test('HTTP SUPER creation accepts the editor’s null primary branch and empty allocations', async t => {
  const actor = { id: 'super', role: 'SUPER', branchId: null, allowedBranches: [], isActive: true };
  const { request, records } = await fixture(t, { actor });
  const response = await request('POST', '/auth/register', { name: 'Super', email: 'super-new@example.test', password: 'Password1', role: 'SUPER', branchId: null, allowedBranchIds: [], customPermissions: {} });
  assert.equal(response.status, 201, await response.text());
  assert.equal(records.get('created').role, 'SUPER');
  assert.equal(records.get('created').branchId, null);
  assert.deepEqual(records.get('created').allowedBranches, []);
});
