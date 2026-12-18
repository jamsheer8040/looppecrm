const { test } = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const jwt = require('jsonwebtoken');
const { once } = require('node:events');
const loadModule = require('./helpers/load-module');
const secret = 'http-access-test-secret';

async function fixture(t, { user, permissions = {} }) {
  const calls = { conversion: 0, directDeal: 0, branchQueries: [] };
  const session = loadModule('src/services/session.service.js', {
    '@prisma/client': { PrismaClient: class { user = { findUnique: async () => user && structuredClone(user) }; } },
  });
  const middleware = loadModule('src/middleware/auth.middleware.js', {
    '../config': { jwtSecret: secret },
    '../services/session.service': session,
    '../services/privilege.service': { getUserPermissions: async () => ({ effectivePermissions: permissions }) },
  });
  const branchService = loadModule('src/services/branch.service.js', {
    '@prisma/client': { PrismaClient: class { branch = { findMany: async query => {
      calls.branchQueries.push(query);
      return [{ id: 'extra', name: 'Extra', code: 'EX', color: '#fff', isActive: true }];
    } }; } },
  });
  const controller = loadModule('src/controllers/branch.controller.js', { '../services/branch.service': branchService });
  const app = express();
  app.use(express.json());
  app.use('/auth', loadModule('src/routes/auth.routes.js', {
    '../middleware/auth.middleware': middleware,
    '../controllers/auth.controller': {
      register: (req, res) => res.json({}), login: (req, res) => res.json({}),
      getProfile: (req, res) => res.json({ user: req.user }),
      changePassword: (req, res) => res.json({}),
    },
  }));
  app.use('/branches', loadModule('src/routes/branch.routes.js', {
    '../controllers/branch.controller': controller, '../middleware/auth.middleware': middleware,
  }));
  app.use('/convert', loadModule('src/routes/conversion.routes.js', {
    '../middleware/auth.middleware': middleware,
    '../services/conversion.service': { convertLead: async () => { calls.conversion += 1; return { id: 'deal' }; } },
  }));
  app.use('/deals', loadModule('src/routes/deal.routes.js', {
    '../middleware/auth.middleware': middleware,
    '../controllers/deal.controller': new Proxy({}, { get: (_, key) => (req, res) => {
      if (key === 'createDeal') calls.directDeal += 1;
      res.json({ success: true });
    } }),
  }));
  app.use((err, req, res, next) => res.status(err.statusCode || 500).json({ message: err.message }));
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve, reject) => {
    server.close(err => err ? reject(err) : resolve());
    server.closeAllConnections();
  }));
  const token = jwt.sign({ id: 'u', role: 'SUPER', branchId: 'old' }, secret, { expiresIn: '1h' });
  const request = (path, options = {}) => fetch(`http://127.0.0.1:${server.address().port}${path}`, {
    ...options, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', ...options.headers },
  });
  return { calls, request };
}

const user = { id: 'u', role: 'AGENT', branchId: 'home', allowedBranches: [{ branchId: 'extra' }], isActive: true };
test('HTTP branch list exposes allocated metadata, while management rejects stale SUPER claims', async t => {
  const { request, calls } = await fixture(t, { user });
  assert.equal((await request('/branches', { headers: { 'x-branch-id': 'extra' } })).status, 200);
  assert.deepEqual(calls.branchQueries[0].where, { id: { in: ['home', 'extra'] } });
  assert.equal(calls.branchQueries[0].include, undefined);
  assert.equal((await request('/branches', { method: 'POST', body: JSON.stringify({ name: 'Bad' }) })).status, 403);
  assert.equal((await request('/branches/stats')).status, 403);
});

test('HTTP rejects foreign branch header and hidden foreign query override', async t => {
  const { request, calls } = await fixture(t, { user, permissions: { leads: { convert_deal: true }, deals: { create: true } } });
  const options = { method: 'POST', body: JSON.stringify({ title: 'Deal', value: 100 }) };
  assert.equal((await request('/convert/lead/lead', { ...options, headers: { 'x-branch-id': 'foreign' } })).status, 403);
  assert.equal((await request('/convert/lead/lead?branchId=foreign', { ...options, headers: { 'x-branch-id': 'home' } })).status, 403);
  assert.equal(calls.conversion, 0);
});

test('Profile refresh and assigned branch list recover from stale saved branch selection', async t => {
  const { request } = await fixture(t, { user });
  const options = { headers: { 'x-branch-id': 'old' } };
  const response = await request('/auth/me', options);
  assert.equal(response.status, 200);
  assert.equal((await response.json()).user.branchId, 'home');
  assert.equal((await request('/branches', options)).status, 200);
});

test('HTTP rejects disabled user with an otherwise valid token', async t => {
  const { request } = await fixture(t, { user: { ...user, isActive: false } });
  assert.equal((await request('/branches')).status, 401);
});

for (const [name, permissions, status] of [
  ['no conversion permission', { deals: { create: true } }, 403],
  ['no deal creation permission', { leads: { convert_deal: true } }, 403],
  ['both permissions', { leads: { convert_deal: true }, deals: { create: true } }, 200],
]) {
  test(`HTTP conversion: ${name}`, async t => {
    const { request, calls } = await fixture(t, { user, permissions });
    const response = await request('/convert/lead/lead', { method: 'POST', body: JSON.stringify({ title: 'Deal', value: 100 }) });
    assert.equal(response.status, status);
    assert.equal(calls.conversion, status === 200 ? 1 : 0);
    const direct = await request('/deals', { method: 'POST', body: JSON.stringify({ title: 'Deal', value: 100, leadId: 'lead', stageId: 'stage' }) });
    assert.equal(direct.status, status);
    assert.equal(calls.directDeal, status === 200 ? 1 : 0);
  });
}
