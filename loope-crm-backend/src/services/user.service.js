const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');
const prisma = new PrismaClient();
const { disconnectUser } = require('../socket');
const { allowedBranchIds, branchFilter } = require('../utils/branchScope');
const { loadMoney } = require('../utils/branchCurrency');
const { assertUserRead, canReadPrivateProfile, assertUserManagement, assertRoleAssignment, assertBranchAssignments, roles } = require('../utils/userAccess');
const { validateUserFields, selfFields } = require('../utils/userFields');
const { normalizePermissions } = require('../utils/permissionMap');

const detailSelect = {
  id: true, email: true, name: true, role: true, avatar: true, phone: true,
  target: true, homeAddress: true, homeEmail: true, companyName: true, documents: true,
  customPermissions: true, isActive: true, branchId: true, branch: true,
  allowedBranches: { include: { branch: { select: { id: true, name: true, code: true, color: true } } } },
  createdAt: true, updatedAt: true,
};

function sanitizeProfile(target, actor) {
  if (canReadPrivateProfile(target, actor)) {
    if (actor.role === 'MANAGER' && target.id !== actor.id) {
      const { customPermissions, ...profile } = target;
      return profile;
    }
    return target;
  }
  const visible = allowedBranchIds(actor);
  const profile = Object.fromEntries(['id', 'email', 'name', 'role', 'avatar', 'phone', 'isActive'].map(key => [key, target[key]]));
  profile.branchId = visible.includes(target.branchId) ? target.branchId : null;
  profile.branch = profile.branchId ? target.branch : null;
  profile.allowedBranches = (target.allowedBranches || []).filter(entry => visible.includes(entry.branchId));
  return profile;
}

async function requireUser(id, db = prisma) {
  const user = await db.user.findUnique({ where: { id }, select: detailSelect });
  if (!user) throw { message: 'User not found', statusCode: 404 };
  return user;
}

async function requireUserPermission(actor, action) {
  if (actor.role === 'SUPER') return;
  const { effectivePermissions } = await require('./privilege.service').getUserPermissions(actor.id);
  if (!effectivePermissions.users?.[action]) throw { message: `Missing user ${action} privilege`, statusCode: 403 };
}

const getAllUsers = async (params = {}, actor, req = null) => {
  if (!actor || !['SUPER', 'ADMIN', 'MANAGER'].includes(actor.role)) throw { message: 'User directory access denied', statusCode: 403 };
  await requireUserPermission(actor, 'view');
  const { branchId } = branchFilter(actor, req);
  const where = { AND: [] };
  if (branchId) where.AND.push({ OR: [{ branchId }, { allowedBranches: { some: { branchId } } }] });
  if (actor.role !== 'SUPER') where.AND.push({ role: { not: 'SUPER' } });
  if (params.role && params.role !== 'ALL') {
    if (!roles.includes(params.role)) throw { message: 'Invalid role', statusCode: 400 };
    where.AND.push({ role: params.role });
  }
  if (params.status && params.status !== 'ALL') {
    if (!['ACTIVE', 'INACTIVE'].includes(params.status)) throw { message: 'Invalid user status', statusCode: 400 };
    where.AND.push({ isActive: params.status === 'ACTIVE' });
  }
  if (params.search) {
    if (typeof params.search !== 'string') throw { message: 'Invalid search', statusCode: 400 };
    where.AND.push({ OR: [{ name: { contains: params.search } }, { email: { contains: params.search } }] });
  }
  const page = Math.max(1, Number(params.page) || 1);
  const take = Math.min(200, Math.max(1, Number(params.limit) || 20));
  const [users, total] = await Promise.all([
    prisma.user.findMany({ where, skip: (page - 1) * take, take, select: { ...detailSelect, documents: false }, orderBy: { createdAt: 'desc' } }),
    prisma.user.count({ where }),
  ]);
  return { users: users.map(user => sanitizeProfile(user, actor)), total };
};

const getUserById = async (id, actor) => {
  const target = await requireUser(id);
  assertUserRead(target, actor);
  if (actor.id !== id) await requireUserPermission(actor, 'view');
  return sanitizeProfile(target, actor);
};

function assertMutationScope(target, data, actor) {
  assertUserRead(target, actor);
  if (target.id === actor.id && Object.keys(data).every(key => selfFields.has(key))) return true;
  assertUserManagement(target, actor);
  return false;
}

async function authorizeMutation(target, data, actor) {
  if (!assertMutationScope(target, data, actor)) await requireUserPermission(actor, 'edit');
}

const assertCanUpdateAvatar = async (id, actor) => {
  const target = await requireUser(id);
  await authorizeMutation(target, { avatar: null }, actor);
};

const updateUser = async (id, input, actor) => {
  const data = validateUserFields(input);
  if (data.role !== undefined) assertRoleAssignment(data.role, actor);
  const target = await requireUser(id);
  await authorizeMutation(target, data, actor);
  if (data.password !== undefined || data.email !== undefined) {
    await require('./privilege.service').validateCredentialControl(id, actor);
  }
  const administrative = Object.keys(data).some(key => !selfFields.has(key));
  if (administrative) assertRoleAssignment(data.role ?? target.role, actor);
  const { password, allowedBranchIds: requestedIds, ...userData } = data;
  const role = data.role ?? target.role;
  const allocationChange = requestedIds !== undefined || data.branchId !== undefined || data.role !== undefined;
  let branchId = target.branchId;
  let allocations = (target.allowedBranches || []).map(entry => entry.branchId);
  if (allocationChange) {
    branchId = data.branchId !== undefined ? data.branchId : requestedIds?.[0] ?? target.branchId;
    allocations = requestedIds !== undefined ? requestedIds : allocations;
    if (role === 'SUPER') {
      if ((data.branchId !== undefined && data.branchId !== null) || (requestedIds !== undefined && (!Array.isArray(requestedIds) || requestedIds.length))) {
        throw { message: 'SUPER accounts do not have branch allocations', statusCode: 400 };
      }
      branchId = null;
      allocations = [];
    }
    assertBranchAssignments(branchId, allocations, role, actor);
    userData.branchId = branchId;
  }
  if (data.customPermissions !== undefined || (data.role !== undefined && data.role !== target.role)) {
    const overrides = data.customPermissions !== undefined ? data.customPermissions : normalizePermissions(target.customPermissions);
    await require('./privilege.service').validateUserPermissionGrant(role, overrides, actor, id, data.customPermissions !== undefined);
  }
  if (data.customPermissions !== undefined) userData.customPermissions = data.customPermissions === null ? null : JSON.stringify(data.customPermissions);
  if (password !== undefined) userData.passwordHash = await bcrypt.hash(password, 12);

  const user = await prisma.$transaction(async tx => {
    const current = await requireUser(id, tx);
    // The target is rechecked in the transaction; actor privileges were checked before it.
    assertMutationScope(current, data, actor);
    if (allocationChange) {
      const ids = [...new Set([branchId, ...allocations].filter(Boolean))];
      const branches = await tx.branch.findMany({ where: { id: { in: ids } }, select: { id: true } });
      if (branches.length !== ids.length) throw { message: 'Assigned branch not found', statusCode: 400 };
      await tx.userbranch.deleteMany({ where: { userId: id } });
      if (allocations.length) await tx.userbranch.createMany({ data: allocations.map(branchId => ({ userId: id, branchId })) });
    }
    return tx.user.update({ where: { id }, data: userData, select: detailSelect });
  });
  if (allocationChange || password !== undefined || data.isActive !== undefined || data.customPermissions !== undefined) disconnectUser(id);
  return user;
};

const softDeleteUser = async (id, actor) => {
  const target = await requireUser(id);
  assertUserManagement(target, actor);
  await requireUserPermission(actor, 'delete');
  const user = await prisma.user.update({ where: { id }, data: { isActive: false }, select: { id: true, isActive: true } });
  disconnectUser(id);
  return user;
};

const getUserComprehensive = async (id, actor) => {
  const user = await getUserById(id, actor);
  if (actor.id !== id && !['SUPER', 'ADMIN', 'MANAGER'].includes(actor.role)) return user;
  const scope = actor.role === 'SUPER' ? {} : { branchId: { in: allowedBranchIds(actor) } };
  const view = (await loadMoney(prisma)).view(user.branchId); // in the currency of the person's own branch
  const [leads, deals, wonDeals, quotes] = await Promise.all([
    prisma.lead.count({ where: { assignedToId: id, ...scope } }),
    prisma.deal.count({ where: { ownerId: id, ...scope } }),
    prisma.deal.findMany({ where: { ownerId: id, status: 'WON', ...scope }, select: { value: true, id: true, branchId: true } }),
    prisma.quote.count({ where: { createdById: id, ...scope } }),
  ]);
  return { ...user, kpis: { leads, deals, quotes, salesOrders: wonDeals.length, invoices: 0, pocs: 0, totalSalesValue: view.sum(wonDeals, deal => deal.value), currency: view.code } };
};

module.exports = { getAllUsers, getUserById, updateUser, softDeleteUser, getUserComprehensive, assertCanUpdateAvatar };
