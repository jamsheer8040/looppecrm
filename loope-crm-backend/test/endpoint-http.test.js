const { test } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const express = require('express');
const loadModule = require('./helpers/load-module');

async function fixture(t, { role = 'ADMIN', branchId = 'foreign', parentId = 'parent' } = {}) {
  const writes = [];
  const user = { id: 'actor', role, branchId: 'home', allowedBranches: [{ branchId: 'extra' }] };
  const order = { id: parentId, branchId, deal: { ownerId: 'actor' }, executionStages: [] };
  const stage = { id: 'child', salesOrderId: parentId, salesorder: order, order: 1, status: 'PENDING' };
  order.executionStages.push({ ...stage, salesorder: undefined });
  const record = { id: 'child', branchId, pipelineId: 'pipeline' };
  const write = async args => { writes.push(args); return args.data || args.where; };
  const branchModel = {
    findUnique: async () => record,
    findMany: async () => [record],
    create: write, update: write, delete: write,
  };
  const db = {
    lead: { findUnique: async () => ({ id: parentId, branchId, assignedToId: 'actor' }) },
    activity: { findUnique: async () => ({ id: 'child', leadId: parentId }), findMany: async () => [], create: write, update: write, delete: write },
    salesorder: { findUnique: async () => order, update: write },
    executionstage: { findUnique: async () => stage, findMany: async () => [{ ...stage, salesorder: undefined }], create: write, update: write },
    user: { findUnique: async () => ({ id: 'assignee', isActive: true, branchId }) },
    settings: { findUnique: async () => ({ value: 'false' }) },
    product: branchModel, executionstagetemplate: branchModel, pipelinestage: branchModel,
    deal: { count: async () => 0 },
    $transaction: async operations => Promise.all(operations),
  };
  const dependencies = { '@prisma/client': { PrismaClient: class { constructor() { return db; } } }, '../socket': { getIo: () => ({ emit() {} }) } };
  const middleware = loadModule('src/middleware/auth.middleware.js', {
    '../services/session.service': { authenticateToken: async () => ({ user: structuredClone(user) }) },
    '../config': { jwtSecret: 'unused-session-stub' },
  });
  const app = express();
  app.use(express.json());
  const activity = loadModule('src/services/activity.service.js', dependencies);
  const execution = loadModule('src/services/execution.service.js', dependencies);
  const services = {
    activity: loadModule('src/controllers/activity.controller.js', { '../services/activity.service': activity }),
    execution: loadModule('src/controllers/execution.controller.js', { '../services/execution.service': execution }),
  };
  const unusedController = new Proxy({}, { get: () => (req, res) => res.status(501).json({}) });
  app.use('/leads', loadModule('src/routes/lead.routes.js', {
    '../middleware/auth.middleware': middleware,
    '../controllers/activity.controller': services.activity,
    '../controllers/lead.controller': unusedController,
  }));
  app.use('/orders', loadModule('src/routes/order.routes.js', {
    '../middleware/auth.middleware': middleware,
    '../controllers/execution.controller': services.execution,
    '../controllers/order.controller': unusedController,
  }));
  for (const [prefix, name, serviceName] of [
    ['products', 'product', 'product'], ['execution-templates', 'executionTemplate', 'executionTemplate'], ['pipeline', 'pipeline', 'pipeline'],
  ]) {
    const service = loadModule(`src/services/${serviceName}.service.js`, dependencies);
    const controller = loadModule(`src/controllers/${name}.controller.js`, { [`../services/${serviceName}.service`]: service });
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
    writes,
    request: (method, path, body) => fetch(`http://127.0.0.1:${server.address().port}${path}`, {
      method, headers: { Authorization: 'Bearer session-stub', 'Content-Type': 'application/json' },
      ...(body ? { body: JSON.stringify(body) } : {}),
    }),
  };
}

const requests = [
  ['GET', '/leads/parent/activities'],
  ['POST', '/leads/parent/activities', { type: 'NOTE', title: 'Note' }],
  ['PUT', '/leads/parent/activities/child', { title: 'Updated' }],
  ['DELETE', '/leads/parent/activities/child'],
  ['GET', '/orders/parent/stages'],
  ['POST', '/orders/parent/stages', { name: 'Stage', order: 2 }],
  ['PATCH', '/orders/parent/stages/child/status', { status: 'IN_PROGRESS' }],
  ['PATCH', '/orders/parent/stages/child/assign', { userId: 'assignee' }],
  ['PATCH', '/orders/parent/stages/child/notes', { notes: 'Note' }],
  ['PATCH', '/orders/parent/stages/reorder', { orderedStageIds: ['child'] }],
  ['GET', '/products/child'],
  ['PUT', '/products/child', { name: 'Updated' }],
  ['DELETE', '/products/child'],
  ['PUT', '/execution-templates/child', { name: 'Updated' }],
  ['DELETE', '/execution-templates/child'],
  ['PATCH', '/execution-templates/reorder', { orderedIds: ['child'] }],
  ['PATCH', '/pipeline/stages/reorder', { orderedIds: ['child'] }],
];

test('Actual endpoint/controller/service paths deny foreign records before any write', async t => {
  const { request, writes } = await fixture(t);
  for (const [method, path, body] of requests) {
    const response = await request(method, path, body);
    assert.equal(response.status, 403, `${method} ${path}: ${await response.text()}`);
    assert.equal(writes.length, 0, `${method} ${path} must not write`);
  }
});

test('Actual endpoint/controller/service paths retain allocated secondary-branch operations', async t => {
  const { request } = await fixture(t, { branchId: 'extra' });
  for (const [method, path, body] of requests) {
    const response = await request(method, path, body);
    assert.ok([200, 201].includes(response.status), `${method} ${path}: ${response.status} ${await response.text()}`);
  }
});

test('Nested parent IDs reach service checks through actual controllers', async t => {
  const { request, writes } = await fixture(t, { role: 'SUPER', branchId: 'home' });
  for (const [method, path, body] of requests.filter(([, path]) => path.includes('/activities/child') || path.includes('/stages/child/'))) {
    const response = await request(method, path.replace('/parent/', '/wrong-parent/'), body);
    assert.equal(response.status, 404, `${method} ${path}`);
    assert.equal(writes.length, 0);
  }
});
