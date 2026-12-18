const { test } = require('node:test');
const assert = require('node:assert/strict');
const { branchFilter, getBranchId, assertBranchAccess, resolveActiveBranchId } = require('../src/utils/branchScope');

for (const role of ['ADMIN', 'MANAGER', 'AGENT', 'ENGINEER']) {
  const user = { role, branchId: 'home', allowedBranches: [{ branchId: 'extra' }] };
  test(`${role}: primary and allocated branch access survives every helper form`, () => {
    assert.deepEqual(branchFilter(user), { branchId: 'home' });
    assert.deepEqual(branchFilter(user, { headers: { 'x-branch-id': 'extra' } }), { branchId: 'extra' });
    assert.deepEqual(branchFilter(user, { query: { branchId: 'extra' } }), { branchId: 'extra' });
    assert.equal(getBranchId(user, 'extra'), 'extra');
    assert.equal(getBranchId(user, null, 'extra'), 'extra');
    assert.equal(getBranchId({ ...user, activeBranchId: 'extra' }), 'extra');
    assert.doesNotThrow(() => assertBranchAccess({ branchId: 'extra' }, user));
  });
  for (const branchId of ['foreign', 'all']) {
    test(`${role}: rejects ${branchId} from headers, queries, overrides, and records`, () => {
      for (const req of [{ headers: { 'x-branch-id': branchId } }, { query: { branchId } }]) {
        assert.throws(() => branchFilter(user, req), { statusCode: 403 });
      }
      assert.throws(() => getBranchId(user, branchId), { statusCode: 403 });
      assert.throws(() => getBranchId(user, null, branchId), { statusCode: 403 });
      assert.throws(() => assertBranchAccess({ branchId }, user), { statusCode: 403 });
      assert.throws(() => branchFilter(user, { headers: { 'x-branch-id': 'home' }, query: { branchId } }), { statusCode: 403 });
    });
  }
  test(`${role}: no assignment fails closed`, () => {
    assert.throws(() => branchFilter({ role }), { statusCode: 403 });
    assert.throws(() => assertBranchAccess({ branchId: 'branch_default' }, { role }), { statusCode: 403 });
  });
}

test('Malformed branch inputs cannot become Prisma filters', () => {
  for (const branchId of ['', ' ', ['home'], { not: null }, 1]) {
    for (const role of ['SUPER', 'ADMIN']) {
      assert.throws(() => branchFilter({ role, branchId: 'home' }, { query: { branchId } }), { statusCode: 400 });
      assert.throws(() => getBranchId({ role, branchId: 'home' }, null, branchId), { statusCode: 400 });
    }
  }
});

test('SUPER can filter all branches, select a foreign branch, and create in a selected branch', () => {
  const user = { role: 'SUPER' };
  assert.deepEqual(branchFilter(user, { query: { branchId: 'all' } }), {});
  assert.equal(getBranchId(user, 'foreign'), 'foreign');
  assert.equal(resolveActiveBranchId(user), 'branch_default');
  assert.doesNotThrow(() => assertBranchAccess({ branchId: 'foreign' }, user));
  assert.throws(() => getBranchId(user, 'all'), { statusCode: 400 });
});
