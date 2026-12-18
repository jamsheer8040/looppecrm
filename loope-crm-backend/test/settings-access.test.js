const { test } = require('node:test');
const assert = require('node:assert/strict');
const loadModule = require('./helpers/load-module');
const actor = { id: 'actor', role: 'ADMIN', branchId: 'home', allowedBranches: [{ branchId: 'extra' }] };

function fixture(records = [{ id: 'a', branchId: 'extra', pipelineId: 'pipeline' }, { id: 'b', branchId: 'extra', pipelineId: 'pipeline' }]) {
  const writes = [];
  let transactions = 0;
  const model = {
    findUnique: async args => records.find(record => record.id === args.where.id) || null,
    findMany: async args => records.filter(record => args.where.id.in.includes(record.id)),
    create: async args => { writes.push(args); return args.data; },
    update: async args => { writes.push(args); return args.data; },
    delete: async args => { writes.push(args); return args.where; },
  };
  const db = {
    product: model, executionstagetemplate: model, pipelinestage: model,
    deal: { count: async () => 0 },
    $transaction: async operations => { transactions += 1; return Promise.all(operations); },
  };
  const dependencies = { '@prisma/client': { PrismaClient: class { constructor() { return db; } } } };
  return {
    products: loadModule('src/services/product.service.js', dependencies),
    templates: loadModule('src/services/executionTemplate.service.js', dependencies),
    pipeline: loadModule('src/services/pipeline.service.js', dependencies),
    writes, transactions: () => transactions,
  };
}

for (const [name, operation] of [
  ['read', (service, user) => service.getProductById('a', user)],
  ['update', (service, user) => service.updateProduct('a', { name: 'Updated' }, user)],
  ['delete', (service, user) => service.deleteProduct('a', user)],
]) {
  test(`Product ${name}: foreign branch denied before writes`, async () => {
    const { products, writes } = fixture([{ id: 'a', branchId: 'foreign' }]);
    await assert.rejects(operation(products, actor), { statusCode: 403 });
    assert.equal(writes.length, 0);
  });
  test(`Product ${name}: secondary assigned branch and SUPER access remain available`, async () => {
    await operation(fixture().products, actor);
    await operation(fixture([{ id: 'a', branchId: 'foreign' }]).products, { ...actor, role: 'SUPER' });
  });
}

for (const data of [{ branchId: 'foreign' }, { branch: { connect: { id: 'foreign' } } }, { branchId: { set: 'foreign' } }]) {
  test(`Product update rejects branch-transfer representation ${JSON.stringify(data)}`, async () => {
    const { products, writes } = fixture();
    await assert.rejects(products.updateProduct('a', data, actor), { statusCode: 400 });
    assert.equal(writes.length, 0);
  });
}

test('Product create/update preserve empty category and brand normalization', async () => {
  const { products, writes } = fixture();
  const payload = { name: 'Product', unitPrice: 100, categoryId: '', brandId: '' };
  await products.createProduct(payload, actor);
  await products.updateProduct('a', payload, actor);
  assert.ok(writes.every(write => write.data.categoryId === null && write.data.brandId === null));
});

for (const kind of ['templates', 'pipeline']) {
  const reorder = (service, ids, user) => kind === 'templates' ? service.reorderTemplates(ids, user) : service.reorderStages(ids, user);
  const update = (service, user) => kind === 'templates' ? service.updateTemplate('a', { name: 'Updated' }, user) : service.updateStage('a', { name: 'Updated' }, user);
  const remove = (service, user) => kind === 'templates' ? service.deleteTemplate('a', user) : service.deleteStage('a', user);
  for (const [name, operation] of [['update', update], ['delete', remove]]) {
    test(`${kind} ${name}: foreign record is denied and assigned record works`, async () => {
      const denied = fixture([{ id: 'a', branchId: 'foreign' }]);
      await assert.rejects(operation(denied[kind], actor), { statusCode: 403 });
      assert.equal(denied.writes.length, 0);
      await operation(fixture()[kind], actor);
    });
  }
  for (const [name, ids, records, status] of [
    ['foreign record', ['a', 'b'], [{ id: 'a', branchId: 'extra' }, { id: 'b', branchId: 'foreign' }], 403],
    ['missing record', ['a', 'missing'], undefined, 404],
    ['duplicate IDs', ['a', 'a'], undefined, 400],
    ['object ID', ['a', { id: 'b' }], undefined, 400],
    ['blank ID', ['a', ' '], undefined, 400],
    ['wrong payload type', 'a', undefined, 400],
    ['mixed assigned branches', ['a', 'b'], [{ id: 'a', branchId: 'home' }, { id: 'b', branchId: 'extra' }], 400],
  ]) {
    test(`${kind} reorder rejects ${name} before any updates/transaction`, async () => {
      const instance = fixture(records);
      await assert.rejects(reorder(instance[kind], ids, actor), { statusCode: status });
      assert.equal(instance.writes.length, 0);
      assert.equal(instance.transactions(), 0);
    });
  }
  test(`${kind} reorder retains requested order and concrete branch predicates`, async () => {
    const instance = fixture();
    await reorder(instance[kind], ['b', 'a'], actor);
    assert.deepEqual(instance.writes.map(write => [write.where.id, write.data.order, write.where.branchId]), [['b', 1, 'extra'], ['a', 2, 'extra']]);
    assert.equal(instance.transactions(), 1);
  });
}

test('Pipeline reorder rejects mixing pipelines in an otherwise authorized branch', async () => {
  const { pipeline, writes } = fixture([{ id: 'a', branchId: 'home', pipelineId: 'one' }, { id: 'b', branchId: 'home', pipelineId: 'two' }]);
  await assert.rejects(pipeline.reorderStages(['a', 'b'], actor), { statusCode: 400 });
  assert.equal(writes.length, 0);
});

test('Pipeline nested relation mutation cannot bypass branch checks', async () => {
  const { pipeline, writes } = fixture();
  await assert.rejects(pipeline.updateStage('a', { branch: { connect: { id: 'foreign' } } }, actor), { statusCode: 400 });
  assert.equal(writes.length, 0);
});
