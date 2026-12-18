const denied = () => { throw { message: 'Access denied — branch is not assigned to this user', statusCode: 403 }; };

function allowedBranchIds(user) {
  return [...new Set([
    user.branchId,
    ...(user.allowedBranches || []).map(branch => typeof branch === 'string' ? branch : branch.branchId || branch.id),
  ].filter(id => typeof id === 'string' && id && id !== 'all'))];
}

function validateBranchId(user, branchId) {
  if (typeof branchId !== 'string' || !branchId.trim()) {
    throw { message: 'branchId must be a non-empty string', statusCode: 400 };
  }
  if (user.role !== 'SUPER' && !allowedBranchIds(user).includes(branchId)) denied();
  return branchId;
}

// Validate both representations so an override cannot bypass the shared policy.
function resolveActiveBranchId(user, req = null) {
  const header = req?.headers?.['x-branch-id'];
  const query = req?.query?.branchId;
  if (header !== undefined) validateBranchId(user, header);
  if (query !== undefined) validateBranchId(user, query);
  const selected = header ?? query ?? user.activeBranchId ?? user.branchId ?? allowedBranchIds(user)[0];
  if (selected !== undefined && selected !== null) return validateBranchId(user, selected);
  if (user.role === 'SUPER') return 'branch_default';
  denied();
}

function branchFilter(user, req = null) {
  const branchId = resolveActiveBranchId(user, req);
  return branchId === 'all' ? {} : { branchId };
}

// Preserve existing string-second-argument callers as well as request callers.
function getBranchId(user, req = null, overrideBranchId = null) {
  if (typeof req === 'string') {
    overrideBranchId = req;
    req = null;
  }
  const resolved = resolveActiveBranchId(user, req);
  if (overrideBranchId !== null && overrideBranchId !== undefined) {
    validateBranchId(user, overrideBranchId);
    if (overrideBranchId === 'all') throw { message: 'A record must belong to one branch', statusCode: 400 };
    return overrideBranchId;
  }
  return resolved === 'all' ? user.branchId || 'branch_default' : resolved;
}

function assertBranchAccess(record, user, req = null) {
  if (!record?.branchId || record.branchId === 'all') denied();
  if (req) resolveActiveBranchId(user, req);
  validateBranchId(user, record.branchId);
}

module.exports = { allowedBranchIds, resolveActiveBranchId, branchFilter, getBranchId, assertBranchAccess };
