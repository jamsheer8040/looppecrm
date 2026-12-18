const { allowedBranchIds } = require('./branchScope');

const roles = ['SUPER', 'ADMIN', 'MANAGER', 'AGENT', 'ENGINEER', 'EXTERNAL_ENGINEER'];
const forbidden = message => { throw { message, statusCode: 403 }; };

function assertUserRead(target, actor) {
  if (!actor) forbidden('Authentication required');
  if (actor.role === 'SUPER' || target.id === actor.id) return;
  if (target.role === 'SUPER' || !allowedBranchIds(target).some(id => allowedBranchIds(actor).includes(id))) {
    forbidden('User is outside your assigned branches');
  }
}

function canReadPrivateProfile(target, actor) {
  return actor.role === 'SUPER' || target.id === actor.id || (
    ['ADMIN', 'MANAGER'].includes(actor.role) && target.role !== 'SUPER' &&
    allowedBranchIds(target).length > 0 && allowedBranchIds(target).every(id => allowedBranchIds(actor).includes(id))
  );
}

function assertUserManagement(target, actor) {
  if (!actor || !['SUPER', 'ADMIN'].includes(actor.role)) forbidden('User administration requires an administrator');
  if (actor.role === 'SUPER') return;
  if (target.role === 'SUPER') forbidden('Only SUPER may manage SUPER accounts');
  const branches = allowedBranchIds(target);
  if (!branches.length || !branches.every(id => allowedBranchIds(actor).includes(id))) {
    forbidden('User is outside your assigned branches');
  }
}

function assertRoleAssignment(role, actor) {
  if (!roles.includes(role)) throw { message: 'Invalid role', statusCode: 400 };
  if (role === 'SUPER' && actor?.role !== 'SUPER') forbidden('Only SUPER may assign the SUPER role');
}

function assertBranchAssignments(branchId, branchIds, role, actor) {
  assertRoleAssignment(role, actor);
  if (!Array.isArray(branchIds) || branchIds.some(id => typeof id !== 'string' || !id.trim() || id === 'all') || new Set(branchIds).size !== branchIds.length) {
    throw { message: 'Allowed branches must be unique concrete branch IDs', statusCode: 400 };
  }
  if (role === 'SUPER') {
    if (branchId !== null || branchIds.length) throw { message: 'SUPER accounts do not have branch allocations', statusCode: 400 };
    return;
  }
  if (typeof branchId !== 'string' || !branchId.trim() || branchId === 'all') {
    throw { message: 'A primary branch is required', statusCode: 400 };
  }
  if (actor.role !== 'SUPER' && [branchId, ...branchIds].some(id => !allowedBranchIds(actor).includes(id))) {
    forbidden('Cannot assign a branch outside your allocations');
  }
}

module.exports = { roles, assertUserRead, canReadPrivateProfile, assertUserManagement, assertRoleAssignment, assertBranchAssignments };
