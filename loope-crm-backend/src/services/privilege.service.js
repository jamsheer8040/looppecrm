const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const { MODULE_DEFINITIONS, DEFAULT_ROLE_PERMISSIONS } = require('../constants/permissions.constants');
const { normalizePermissions, mergePermissions, assertPermissionGrant } = require('../utils/permissionMap');
const { roles, assertUserRead, assertUserManagement } = require('../utils/userAccess');
const { disconnectUser } = require('../socket');

const inheritedPocPermissions = (task, role) => ({ view: !!task?.view, create: !!task?.create, edit: !!task?.edit,
  assign: ['ADMIN', 'MANAGER'].includes(role) && !!task?.assign_tasks,
  scope: ['ADMIN', 'MANAGER'].includes(role) ? 'ALL' : 'OWN' });

const withPurchases = (matrix, role) => ({ purchases: {
  view: ['ADMIN', 'MANAGER'].includes(role), create: ['ADMIN', 'MANAGER'].includes(role),
  edit: ['ADMIN', 'MANAGER'].includes(role), approve: ['ADMIN', 'MANAGER'].includes(role),
  receive: ['ADMIN', 'MANAGER'].includes(role), suppliers: ['ADMIN', 'MANAGER'].includes(role), scope: 'ALL'
}, ...matrix });

// Service tickets: defaults until a role is explicitly configured.
// Own scope = tickets on accounts the user owns, created, or is assigned to.
const ticketDefaults = role => ({
  view: true, create: true, edit: true,
  assign: ['ADMIN', 'MANAGER'].includes(role), close: ['ADMIN', 'MANAGER'].includes(role), configure: role === 'ADMIN',
  scope: ['ADMIN', 'MANAGER'].includes(role) ? 'ALL' : 'OWN'
});
// AMC contracts: sales see their own accounts; managers run their branch.
const contractDefaults = role => {
  const lead = ['ADMIN', 'MANAGER'].includes(role);
  return { view: true, create: role !== 'ENGINEER', edit: lead, manage: lead, override: lead, scope: lead ? 'ALL' : 'OWN' };
};
// External engineers can only ever view and work the tickets of contracts they are attached to.
const EXTERNAL_ONLY = { tickets: { view: true, create: false, edit: true, assign: false, close: false, configure: false, scope: 'OWN' } };
// Sending transfer requests is off for agents until an administrator turns it on.
const withDefaults = (matrix, role) => withPurchases({ transfers: { request: ['ADMIN', 'MANAGER'].includes(role) }, tickets: ticketDefaults(role), contracts: contractDefaults(role), ...matrix }, role);

/**
 * Get preloaded default or stored matrix for a specific role
 */
const getRolePermissions = async (role) => {
  if (!roles.includes(role)) throw { message: 'Invalid role', statusCode: 400 };
  if (role === 'SUPER') {
    return buildFullAccessMatrix();
  }

  const stored = await prisma.roleprivilege.findUnique({
    where: { role }
  });

  if (stored && stored.permissions) {
    try {
      return withDefaults(normalizePermissions(stored.permissions), role);
    } catch (e) {
      throw { message: 'Stored role permissions are invalid', statusCode: 500 };
    }
  }

  return withDefaults(DEFAULT_ROLE_PERMISSIONS[role] || {}, role);
};

/**
 * Get privilege matrices for all roles
 */
const getAllRolePermissions = async () => {
  const roles = ['ADMIN', 'MANAGER', 'AGENT', 'ENGINEER', 'EXTERNAL_ENGINEER'];
  const result = {
    MODULE_DEFINITIONS,
    SUPER: buildFullAccessMatrix()
  };

  for (const role of roles) {
    result[role] = { ...(await getRolePermissions(role)) };
    if (!result[role].pocs && result[role].tasks) result[role].pocs = inheritedPocPermissions(result[role].tasks, role);
  }

  return result;
};

/**
 * Update default privilege matrix for a role
 */
const updateRolePermissions = async (role, permissions, actor) => {
  if (!actor || !['SUPER', 'ADMIN'].includes(actor.role)) throw { message: 'Administrator required', statusCode: 403 };
  if (!roles.includes(role)) throw { message: 'Invalid role', statusCode: 400 };
  if (permissions == null) throw { message: 'Permission matrix is required', statusCode: 400 };
  if (role === 'SUPER') {
    throw { message: 'SUPER role permissions cannot be restricted', statusCode: 400 };
  }

  const normalized = normalizePermissions(permissions);
  if (actor.role !== 'SUPER') {
    const { effectivePermissions } = await getUserPermissions(actor.id);
    if (!effectivePermissions.settings?.manage_roles) throw { message: 'Role administration privilege required', statusCode: 403 };
    assertPermissionGrant(normalized, effectivePermissions, await getRolePermissions(role));
  }
  const jsonStr = JSON.stringify(normalized);

  const updated = await prisma.roleprivilege.upsert({
    where: { role },
    update: { permissions: jsonStr },
    create: { role, permissions: jsonStr }
  });

  return JSON.parse(updated.permissions);
};

/**
 * Calculate effective permissions for a user (Role Defaults + User Overrides)
 */
const getUserPermissions = async (userId) => {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, email: true, name: true, role: true, customPermissions: true }
  });

  if (!user) throw new Error('User not found');

  if (user.role === 'SUPER') {
    return {
      userId: user.id,
      role: 'SUPER',
      effectivePermissions: buildFullAccessMatrix(),
      customPermissions: null
    };
  }

  const roleBase = await getRolePermissions(user.role);
  let customOverrides = {};

  if (user.customPermissions) {
    try {
      customOverrides = normalizePermissions(user.customPermissions);
    } catch (e) {
      throw { message: 'Stored user permissions are invalid', statusCode: 500 };
    }
  }

  // Merge customOverrides over roleBase
  let effectivePermissions = mergePermissions(roleBase, customOverrides);
  // Hard limit: role defaults or custom overrides cannot widen an external engineer's access.
  if (user.role === 'EXTERNAL_ENGINEER') effectivePermissions = JSON.parse(JSON.stringify(EXTERNAL_ONLY));
  // A newly introduced POC module inherits existing task access until explicitly configured.
  // Derive after custom task overrides, so existing task denials are respected.
  if (!effectivePermissions.pocs && effectivePermissions.tasks) {
    effectivePermissions.pocs = inheritedPocPermissions(effectivePermissions.tasks, user.role);
  }

  return {
    userId: user.id,
    role: user.role,
    customPermissions: customOverrides,
    effectivePermissions
  };
};

/**
 * Update custom permission overrides for a specific user
 */
const updateUserPermissions = async (userId, customPermissions, actor) => {
  if (customPermissions === undefined) throw { message: 'Custom permissions are required', statusCode: 400 };
  const target = await prisma.user.findUnique({ where: { id: userId }, include: { allowedBranches: true } });
  if (!target) throw { message: 'User not found', statusCode: 404 };
  assertUserManagement(target, actor);
  const normalized = normalizePermissions(customPermissions);
  await validateUserPermissionGrant(target.role, normalized, actor, target.id);
  const jsonStr = customPermissions === null ? null : JSON.stringify(normalized);

  const updated = await prisma.user.update({
    where: { id: userId },
    data: { customPermissions: jsonStr },
    select: { id: true, name: true, role: true, customPermissions: true }
  });
  disconnectUser(userId);

  return await getUserPermissions(updated.id);
};

/**
 * Helper to build full true access matrix for SUPER role
 */
function buildFullAccessMatrix() {
  const full = {};
  MODULE_DEFINITIONS.forEach(group => {
    group.modules.forEach(mod => {
      full[mod.key] = {};
      mod.actions.forEach(act => {
        full[mod.key][act.key] = true;
      });
      if (mod.hasScope) {
        full[mod.key].scope = 'ALL';
      }
    });
  });
  return full;
}

const getUserPermissionsForActor = async (userId, actor) => {
  const target = await prisma.user.findUnique({ where: { id: userId }, include: { allowedBranches: true } });
  if (!target) throw { message: 'User not found', statusCode: 404 };
  assertUserRead(target, actor);
  if (actor.role !== 'SUPER' && target.id !== actor.id) {
    assertUserManagement(target, actor);
    const { effectivePermissions } = await getUserPermissions(actor.id);
    if (!effectivePermissions.users?.view) throw { message: 'User view privilege required', statusCode: 403 };
  }
  return getUserPermissions(userId);
};

async function validateCredentialControl(targetId, actor) {
  if (actor.role === 'SUPER' || actor.id === targetId) return;
  const own = (await getUserPermissions(actor.id)).effectivePermissions;
  const target = (await getUserPermissions(targetId)).effectivePermissions;
  assertPermissionGrant(target, own);
}

async function validateUserPermissionGrant(role, overrides, actor, targetId = null, customize = true) {
  if (actor.role === 'SUPER') return;
  const { effectivePermissions } = await getUserPermissions(actor.id);
  const base = await getRolePermissions(role);
  const next = mergePermissions(base, overrides);
  const current = targetId ? (await getUserPermissions(targetId)).effectivePermissions : base;
  const changed = [...new Set([...Object.keys(current), ...Object.keys(next)])].some(moduleKey =>
    [...new Set([...Object.keys(current[moduleKey] || {}), ...Object.keys(next[moduleKey] || {})])].some(key =>
      key === 'scope' ? (current[moduleKey]?.[key] === 'ALL') !== (next[moduleKey]?.[key] === 'ALL') :
        (current[moduleKey]?.[key] === true) !== (next[moduleKey]?.[key] === true)
    )
  );
  if (customize && changed && !effectivePermissions.users?.customize_user_privileges) throw { message: 'User privilege administration required', statusCode: 403 };
  const previous = targetId ? current : {};
  assertPermissionGrant(next, effectivePermissions, previous);
}

module.exports = {
  MODULE_DEFINITIONS,
  getRolePermissions,
  getAllRolePermissions,
  updateRolePermissions,
  getUserPermissions,
  getUserPermissionsForActor,
  validateUserPermissionGrant,
  validateCredentialControl,
  updateUserPermissions
};
