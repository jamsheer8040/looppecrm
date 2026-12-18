const { test } = require('node:test');
const assert = require('node:assert/strict');
const fixture = require('./helpers/user-fixture');

test('ADMIN edits an allocated account; branch changes and profile update commit together', async () => {
  const instance = fixture();
  const result = await instance.users.updateUser('target', { name: 'Updated', branchId: 'extra', allowedBranchIds: ['extra'], role: 'ENGINEER' }, instance.actor);
  assert.equal(result.name, 'Updated');
  assert.equal(result.role, 'ENGINEER');
  assert.equal(result.branchId, 'extra');
  assert.deepEqual(result.allowedBranches, [{ branchId: 'extra' }]);
  assert.deepEqual(instance.disconnected, ['target']);
});

test('Membership changes roll back if the user update fails', async () => {
  const instance = fixture();
  instance.controls.failUpdate = true;
  await assert.rejects(instance.users.updateUser('target', { allowedBranchIds: ['extra'] }, instance.actor), /Simulated/);
  assert.deepEqual(instance.records.get('target').allowedBranches, [{ branchId: 'home' }]);
  assert.equal(instance.records.get('target').branchId, 'home');
  assert.deepEqual(instance.disconnected, []);
});

for (const data of [{ branchId: 'foreign' }, { allowedBranchIds: ['home', 'foreign'] }, { allowedBranchIds: ['home', 'home'] }, { allowedBranchIds: { create: { branchId: 'foreign' } } }]) {
  test(`Invalid allocation payload is rejected without writes: ${JSON.stringify(data)}`, async () => {
    const instance = fixture();
    await assert.rejects(instance.users.updateUser('target', data, instance.actor), err => [400, 403].includes(err.statusCode));
    assert.equal(instance.writes.length, 0);
  });
}

test('ADMIN cannot manage a user with an additional foreign allocation', async () => {
  const instance = fixture({ target: { id: 'target', role: 'AGENT', branchId: 'home', allowedBranches: [{ branchId: 'foreign' }] } });
  await assert.rejects(instance.users.updateUser('target', { name: 'Updated' }, instance.actor), { statusCode: 403 });
  await assert.rejects(instance.users.softDeleteUser('target', instance.actor), { statusCode: 403 });
  assert.equal(instance.writes.length, 0);
});

test('ADMIN cannot modify or deactivate SUPER accounts', async () => {
  const instance = fixture({ target: { id: 'target', role: 'SUPER', branchId: null, allowedBranches: [] } });
  await assert.rejects(instance.users.updateUser('target', { name: 'Updated' }, instance.actor), { statusCode: 403 });
  await assert.rejects(instance.users.softDeleteUser('target', instance.actor), { statusCode: 403 });
  assert.equal(instance.writes.length, 0);
});

test('SUPER can promote a user and removes branch allocations atomically', async () => {
  const instance = fixture({ actor: { id: 'super', role: 'SUPER', branchId: null, allowedBranches: [] } });
  const result = await instance.users.updateUser('target', { role: 'SUPER' }, instance.actor);
  assert.equal(result.role, 'SUPER');
  assert.equal(result.branchId, null);
  assert.deepEqual(result.allowedBranches, []);
});

test('Self profile edits work for AGENT without opening role or status administration', async () => {
  const actor = { id: 'target', role: 'AGENT', branchId: 'home', allowedBranches: [] };
  const instance = fixture({ actor });
  const result = await instance.users.updateUser('target', { name: 'Self', avatar: 'https://example.test/avatar.png' }, actor);
  assert.equal(result.name, 'Self');
  await assert.rejects(instance.users.updateUser('target', { role: 'ADMIN' }, actor), { statusCode: 403 });
  await assert.rejects(instance.users.updateUser('target', { isActive: true }, actor), { statusCode: 403 });
});

test('Administrative password reset hashes the existing editor password field', async () => {
  const instance = fixture();
  const result = await instance.users.updateUser('target', { password: 'NewPassword1' }, instance.actor);
  assert.equal(instance.records.get('target').passwordHash, 'hashed:NewPassword1');
  assert.equal(result.passwordHash, undefined);
  assert.equal(result.password, undefined);
  assert.deepEqual(instance.disconnected, ['target']);
});

test('Registration preserves ENGINEER role, allocations, and custom privileges', async () => {
  const instance = fixture();
  const result = await instance.auth.register({ name: 'Engineer', email: 'engineer@example.test', password: 'Password1', role: 'ENGINEER', branchId: 'extra', allowedBranchIds: ['extra'], customPermissions: { tasks: { create: true } } }, instance.actor);
  assert.equal(result.role, 'ENGINEER');
  assert.equal(result.passwordHash, undefined);
  assert.deepEqual(result.allowedBranches, [{ branchId: 'extra' }]);
  assert.deepEqual(JSON.parse(result.customPermissions), { tasks: { create: true } });
});

test('Profile reads reject foreign users and hide private peer fields', async () => {
  const instance = fixture();
  const agent = { id: 'agent', role: 'AGENT', branchId: 'home', allowedBranches: [] };
  instance.records.set(agent.id, { ...agent, customPermissions: JSON.stringify({ users: { view: true } }) });
  const peer = await instance.users.getUserById('target', agent);
  for (const key of ['documents', 'customPermissions', 'homeEmail', 'homeAddress', 'target']) assert.equal(peer[key], undefined);
  await assert.rejects(instance.users.getUserById('target', { ...agent, branchId: 'foreign' }), { statusCode: 403 });
});

test('Comprehensive KPIs are scoped to actor allocations', async () => {
  const instance = fixture();
  await instance.users.getUserComprehensive('target', instance.actor);
  const stats = instance.queries.filter(([kind]) => kind !== 'users');
  assert.equal(stats.length, 4);
  for (const [, query] of stats) assert.deepEqual(query.where.branchId, { in: ['home', 'extra'] });
});

test('Directory queries include secondary allocations and exclude SUPER for ADMIN', async () => {
  const instance = fixture();
  await instance.users.getAllUsers({}, instance.actor, { headers: { 'x-branch-id': 'extra' } });
  const query = instance.queries.find(([kind]) => kind === 'users')[1];
  assert.deepEqual(query.where.AND, [
    { OR: [{ branchId: 'extra' }, { allowedBranches: { some: { branchId: 'extra' } } }] },
    { role: { not: 'SUPER' } },
  ]);
});

test('Existing global user-edit denial cannot be bypassed through a scoped account', async () => {
  const instance = fixture();
  instance.records.get('admin').customPermissions = JSON.stringify({ users: { edit: false } });
  await assert.rejects(instance.users.updateUser('target', { name: 'Updated' }, instance.actor), { statusCode: 403 });
  assert.equal(instance.writes.length, 0);
});

test('Permission-neutral default creation remains available without customization rights', async () => {
  const instance = fixture();
  instance.records.get('admin').customPermissions = JSON.stringify({ users: { customize_user_privileges: false } });
  const { DEFAULT_ROLE_PERMISSIONS } = require('../src/constants/permissions.constants');
  await instance.auth.register({ name: 'New', email: 'new@example.test', password: 'Password1', role: 'AGENT', customPermissions: DEFAULT_ROLE_PERMISSIONS.AGENT }, instance.actor);
  assert.equal(instance.records.get('created').role, 'AGENT');
});

test('Manager peer profile does not reveal custom permission overrides', async () => {
  const instance = fixture();
  const manager = { id: 'manager', role: 'MANAGER', branchId: 'home', allowedBranches: [] };
  instance.records.set(manager.id, manager);
  const profile = await instance.users.getUserById('target', manager);
  assert.equal(profile.customPermissions, undefined);
});

for (const data of [{ password: 'NewPassword1' }, { email: 'other@example.test' }]) {
  test(`Credential control cannot impersonate a stronger scoped ADMIN: ${Object.keys(data)[0]}`, async () => {
    const instance = fixture({ target: { id: 'target', role: 'ADMIN', branchId: 'home', allowedBranches: [{ branchId: 'home' }] } });
    instance.records.get('admin').customPermissions = JSON.stringify({ settings: { manage_roles: false } });
    await assert.rejects(instance.users.updateUser('target', data, instance.actor), { statusCode: 403 });
    assert.equal(instance.writes.length, 0);
  });
}

test('User-view denial applies to the directory, profile, KPIs, and permission reads', async () => {
  const instance = fixture();
  instance.records.get('admin').customPermissions = JSON.stringify({ users: { view: false } });
  await assert.rejects(instance.users.getAllUsers({}, instance.actor), { statusCode: 403 });
  await assert.rejects(instance.users.getUserById('target', instance.actor), { statusCode: 403 });
  await assert.rejects(instance.users.getUserComprehensive('target', instance.actor), { statusCode: 403 });
  await assert.rejects(instance.privileges.getUserPermissionsForActor('target', instance.actor), { statusCode: 403 });
});
