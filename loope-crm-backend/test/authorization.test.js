const { test } = require('node:test');
const assert = require('node:assert/strict');
const { authorize } = require('../src/middleware/auth.middleware');

const roles = ['SUPER', 'ADMIN', 'MANAGER', 'AGENT', 'ENGINEER'];
const policies = [
  ['SUPER'],
  ['ADMIN', 'SUPER'],
  ['SUPER', 'ADMIN'],
  ['SUPER', 'ADMIN', 'MANAGER'],
  ['ADMIN', 'MANAGER'],
  ['ADMIN'],
  [],
];

function invoke(user, allowed) {
  const result = { calls: 0, status: null, body: null };
  const response = {
    status(code) { result.status = code; return this; },
    json(body) { result.body = body; return this; },
  };
  authorize(...allowed)({ user }, response, () => { result.calls += 1; });
  return result;
}

for (const allowed of policies) {
  for (const role of [...roles, 'UNKNOWN', undefined]) {
    test(`${role}: policy [${allowed.join(', ')}]`, () => {
      const result = invoke({ role }, allowed);
      const permitted = role === 'SUPER' || allowed.includes(role);
      assert.equal(result.calls, permitted ? 1 : 0);
      assert.equal(result.status, permitted ? null : 403);
      if (!permitted) {
        assert.equal(result.body.success, false);
        assert.equal(result.body.message, 'You do not have permission to perform this action');
      }
    });
  }
  test(`Unauthenticated: policy [${allowed.join(', ')}]`, () => {
    const result = invoke(undefined, allowed);
    assert.equal(result.calls, 0);
    assert.equal(result.status, 401);
    assert.equal(result.body.message, 'Authentication required');
  });
}
