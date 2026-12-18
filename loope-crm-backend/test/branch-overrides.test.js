const { test } = require('node:test');
const assert = require('node:assert/strict');
const loadModule = require('./helpers/load-module');

for (const role of ['ADMIN', 'AGENT']) {
  const user = { role, branchId: 'home', allowedBranches: [{ branchId: 'extra' }] };
  test(`${role}: pipeline and template query overrides enforce allocated branches`, async () => {
    const queries = [];
    const deps = { '@prisma/client': { PrismaClient: class {
      pipelinestage = { findMany: async args => { queries.push(args); return []; } };
      executionstagetemplate = { findMany: async args => { queries.push(args); return []; } };
    } } };
    const pipeline = loadModule('src/services/pipeline.service.js', deps);
    const templates = loadModule('src/services/executionTemplate.service.js', deps);
    await assert.rejects(pipeline.getStages(null, user, null, 'foreign'), { statusCode: 403 });
    await assert.rejects(templates.getTemplates(user, 'foreign'), { statusCode: 403 });
    assert.equal(queries.length, 0);
    await pipeline.getStages(null, user, null, 'extra');
    await templates.getTemplates(user, 'extra');
    assert.ok(queries.every(query => query.where.branchId === 'extra'));
  });
}

test('SUPER all-branches stage query omits branch filter', async () => {
  let query;
  const pipeline = loadModule('src/services/pipeline.service.js', {
    '@prisma/client': { PrismaClient: class {
      pipelinestage = { findMany: async args => { query = args; return []; } };
    } },
  });
  await pipeline.getStages(null, { role: 'SUPER' }, null, 'all');
  assert.equal(query.where.branchId, undefined);
});
