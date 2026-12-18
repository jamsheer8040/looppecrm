const { authenticateToken } = require('../services/session.service');
const { resolveActiveBranchId } = require('../utils/branchScope');
const config = require('../config');
const { error } = require('../utils/response');

/**
 * Middleware to authenticate requests via JWT
 */
// The only API areas an external engineer (subcontractor) can reach.
const EXTERNAL_PATHS = [/^\/api\/auth\//, /^\/api\/tickets(\/|$)/, /^\/api\/visits\//, /^\/api\/visit-(parts|photos)\//, /^\/api\/engineer\//, /^\/api\/notifications(\/|$)/];
const EXTERNAL_READ = [/^\/api\/settings\/currencies$/, /^\/api\/branches$/];
function externalAllowed(req) {
  const path = (req.originalUrl || '').split('?')[0];
  if (/^\/api\/tickets\/(settings|canned-replies)/.test(path) && req.method !== 'GET') return false;
  return EXTERNAL_PATHS.some(r => r.test(path)) || (req.method === 'GET' && EXTERNAL_READ.some(r => r.test(path)));
}

const createAuthenticate = (withBranch) => async (req, res, next) => {
  const authHeader = req.headers.authorization;
  
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return error(res, 'Authentication required', 401);
  }

  const token = authHeader.split(' ')[1];

  try {
    const { user } = await authenticateToken(token, config.jwtSecret);
    req.user = user;
    if (withBranch) req.user.activeBranchId = resolveActiveBranchId(user, req);
    // External engineers (subcontractors) may only reach their own jobs, whatever a route's own checks allow.
    if (user.role === 'EXTERNAL_ENGINEER' && !externalAllowed(req)) return error(res, 'Not available to external engineers', 403);
  } catch (err) {
    if (err.statusCode) return error(res, err.message, err.statusCode);
    return next(err);
  }
  next();
};

const authenticate = createAuthenticate(true);
// Identity endpoints must work even when a browser still has an old branch selected.
const authenticateAccount = createAuthenticate(false);

/**
 * Factory middleware to authorize requests based on user roles
 * @param {...string} allowedRoles 
 */
const authorize = (...allowedRoles) => {
  return (req, res, next) => {
    if (!req.user) {
      return error(res, 'Authentication required', 401);
    }

    // The authenticated SUPER user may access every role-protected route.
    if (req.user.role === 'SUPER') {
      return next();
    }

    if (!allowedRoles.includes(req.user.role)) {
      return error(res, 'You do not have permission to perform this action', 403);
    }

    next();
  };
};

/**
 * Middleware to ensure non-SUPER users have an assigned branch
 */
const requireBranch = (req, res, next) => {
  if (req.user.role !== 'SUPER' && !req.user.branchId) {
    return error(res, 'No branch assigned to this user', 403);
  }
  next();
};

/**
 * Middleware to enforce granular module action privileges
 * @param {string} moduleKey 
 * @param {string} actionKey 
 */
const checkPermission = (moduleKey, actionKey) => {
  const privilegeService = require('../services/privilege.service');
  return async (req, res, next) => {
    if (!req.user) {
      return error(res, 'Authentication required', 401);
    }

    if (req.user.role === 'SUPER') {
      return next();
    }

    try {
      const { effectivePermissions } = await privilegeService.getUserPermissions(req.user.id);
      const modulePerms = effectivePermissions[moduleKey];

      if (!modulePerms || !modulePerms[actionKey]) {
        return error(res, `Access denied: Missing '${actionKey}' privilege for '${moduleKey}' module`, 403);
      }

      req.userPermissions = effectivePermissions;
      next();
    } catch (err) {
      console.error('Permission evaluation error:', err);
      return error(res, 'Permission evaluation failed', 500);
    }
  };
};

module.exports = {
  authenticate,
  authenticateAccount,
  authorize,
  requireBranch,
  checkPermission,
  externalAllowed
};
