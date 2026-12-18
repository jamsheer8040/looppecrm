const { test } = require('node:test');
const assert = require('node:assert/strict');
const fixture = require('./helpers/user-fixture');
const { normalizePermissions } = require('../src/utils/permissionMap');

for (const data of [
  { tasks: { create: 'false' } }, { tasks: { unknown: true } }, { unknown: { view: true } },
  { leads: { scope: 'EVERYTHING' } }, { tasks: [] }, 'not-json', [],
  JSON.parse('{"__proto__":{"polluted":true}}'), JSON.parse('{"tasks":{"__proto__":{"polluted":true}}}'),
]) {
  test(`Malformed permission input is rejected: ${JSON.stringify(data)}`, () => {
    assert.throws(() => normalizePermissions(data), { statusCode: 400 });
    assert.equal({}.polluted, undefined);
  });
}

test('Valid legacy JSON and boolean false overrides retain their meaning', () => {
  assert.deepEqual(normalizePermissions('{"tasks":{"create":false}}'), { tasks: { create: false } });
});

test('User permission GET allows self and scoped ADMIN, rejects foreign and SUPER targets', async () => {
  const instance = fixture();
  assert.equal((await instance.privileges.getUserPermissionsForActor('target', instance.actor)).role, 'AGENT');
  const target = instance.records.get('target');
  assert.equal((await instance.privileges.getUserPermissionsForActor('target', target)).role, 'AGENT');
  target.branchId = 'foreign'; target.allowedBranches = [];
  await assert.rejects(instance.privileges.getUserPermissionsForActor('target', instance.actor), { statusCode: 403 });
  target.role = 'SUPER'; target.branchId = null;
  await assert.rejects(instance.privileges.getUserPermissionsForActor('target', instance.actor), { statusCode: 403 });
});

for (const path of ['permission-endpoint', 'user-update', 'registration']) {
  test(`${path}: ADMIN cannot delegate a privilege denied to their own account`, async () => {
    const instance = fixture();
    instance.records.get('admin').customPermissions = JSON.stringify({ tasks: { delete: false } });
    instance.records.get('target').customPermissions = JSON.stringify({ tasks: { delete: false } });
    const permissions = { tasks: { delete: true } };
    const request = path === 'permission-endpoint'
      ? instance.privileges.updateUserPermissions('target', permissions, instance.actor)
      : path === 'user-update'
        ? instance.users.updateUser('target', { customPermissions: permissions }, instance.actor)
        : instance.auth.register({ name: 'New', email: 'new@example.test', password: 'Password1', role: 'AGENT', customPermissions: permissions }, instance.actor);
    await assert.rejects(request, { statusCode: 403 });
    assert.equal(instance.writes.length, 0);
  });
}

test('ADMIN cannot grant themselves new privileges through the user override path', async () => {
  const instance = fixture();
  instance.records.get('admin').customPermissions = JSON.stringify({ settings: { manage_roles: false } });
  await assert.rejects(instance.privileges.updateUserPermissions('admin', { settings: { manage_roles: true } }, instance.actor), { statusCode: 403 });
  assert.equal(instance.writes.length, 0);
});

test('User permission updates reject foreign targets before writes and disconnect on valid update', async () => {
  const instance = fixture();
  await instance.privileges.updateUserPermissions('target', { tasks: { create: false } }, instance.actor);
  assert.deepEqual(instance.disconnected, ['target']);
  instance.records.get('target').allowedBranches.push({ branchId: 'foreign' });
  const before = instance.writes.length;
  await assert.rejects(instance.privileges.updateUserPermissions('target', {}, instance.actor), { statusCode: 403 });
  assert.equal(instance.writes.length, before);
});

test('Both SUPER and ADMIN retain global role-default editing', async () => {
  for (const role of ['SUPER', 'ADMIN']) {
    const instance = fixture();
    await instance.privileges.updateRolePermissions('AGENT', { leads: { view: true } }, { ...instance.actor, role });
    assert.deepEqual(JSON.parse(instance.matrices.get('AGENT')), { leads: { view: true } });
  }
});

test('Global role edits cannot restore a privilege the ADMIN actor does not hold', async () => {
  const instance = fixture();
  instance.records.get('admin').customPermissions = JSON.stringify({ branches: { edit: false } });
  await assert.rejects(instance.privileges.updateRolePermissions('AGENT', { branches: { edit: true } }, instance.actor), { statusCode: 403 });
  assert.equal(instance.writes.length, 0);
});

test('Internal permission evaluation remains available for login and authorization', async () => {
  const instance = fixture();
  const permissions = await instance.privileges.getUserPermissions('target');
  assert.equal(permissions.effectivePermissions.leads.view, true);
});
