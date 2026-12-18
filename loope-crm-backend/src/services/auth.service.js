const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const config = require('../config');
const { getBranchId } = require('../utils/branchScope');
const { assertUserManagement, assertRoleAssignment, assertBranchAssignments } = require('../utils/userAccess');
const { validateUserFields } = require('../utils/userFields');

const prisma = new PrismaClient();

/**
 * Register a new user
 */
const register = async (input, actor) => {
  const data = validateUserFields(input, true);
  const { name, email, password, role = 'AGENT' } = data;
  assertRoleAssignment(role, actor);
  const branchId = role === 'SUPER' ? null : getBranchId(actor, null, data.branchId);
  const branchIds = data.allowedBranchIds ?? (branchId ? [branchId] : []);
  if (role === 'SUPER' && data.branchId != null) throw { message: 'SUPER accounts do not have branch allocations', statusCode: 400 };
  assertBranchAssignments(branchId, branchIds, role, actor);
  assertUserManagement({ role, branchId, allowedBranches: branchIds.map(branchId => ({ branchId })) }, actor);
  const privilegeService = require('./privilege.service');
  if (actor.role !== 'SUPER') {
    const { effectivePermissions } = await privilegeService.getUserPermissions(actor.id);
    if (!effectivePermissions.users?.create) throw { message: 'User creation privilege required', statusCode: 403 };
  }
  await privilegeService.validateUserPermissionGrant(role, data.customPermissions || {}, actor, null, data.customPermissions !== undefined);
  const ids = [...new Set([branchId, ...branchIds].filter(Boolean))];
  const branches = await prisma.branch.findMany({ where: { id: { in: ids } }, select: { id: true } });
  if (branches.length !== ids.length) throw { message: 'Assigned branch not found', statusCode: 400 };
  const passwordHash = await bcrypt.hash(password, 12);

  const user = await prisma.user.create({
    data: {
      name,
      email,
      passwordHash,
      role,
      branchId,
      avatar: data.avatar,
      phone: data.phone,
      target: data.target,
      homeAddress: data.homeAddress,
      homeEmail: data.homeEmail,
      companyName: data.companyName,
      isActive: data.isActive,
      allowedBranches: { create: branchIds.map(branchId => ({ branchId })) },
      customPermissions: data.customPermissions ? JSON.stringify(data.customPermissions) : null,
    },
    include: { allowedBranches: { include: { branch: true } }, branch: true },
  });

  const { passwordHash: _, ...sanitizedUser } = user;
  return sanitizedUser;
};

/**
 * Login a user
 */
const login = async ({ email, password }) => {
  const user = await prisma.user.findUnique({
    where: { email },
    include: {
      branch: {
        select: { id: true, name: true, code: true, color: true }
      },
      allowedBranches: {
        include: {
          branch: { select: { id: true, name: true, code: true, color: true } }
        }
      }
    }
  });

  if (!user || !user.isActive) {
    throw new Error('Invalid credentials');
  }

  const isPasswordValid = await bcrypt.compare(password, user.passwordHash);
  if (!isPasswordValid) {
    throw new Error('Invalid credentials');
  }

  const token = generateToken(user);
  const privilegeService = require('./privilege.service');
  const { effectivePermissions } = await privilegeService.getUserPermissions(user.id);
  
  const { passwordHash: _, ...sanitizedUser } = user;
  sanitizedUser.permissions = effectivePermissions;
  
  return { 
    token, 
    user: sanitizedUser 
  };
};

/**
 * Generate JWT token
 */
const generateToken = (user) => {
  return jwt.sign(
    { 
      id: user.id, 
      email: user.email, 
      role: user.role,
      branchId: user.branchId || null 
    },
    config.jwtSecret,
    { expiresIn: config.jwtExpiresIn }
  );
};

/**
 * Get user profile
 */
const getProfile = async (userId) => {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: {
      branch: {
        select: { id: true, name: true, code: true, color: true }
      },
      allowedBranches: {
        include: {
          branch: { select: { id: true, name: true, code: true, color: true } }
        }
      }
    }
  });

  if (!user) {
    throw new Error('User not found');
  }

  const privilegeService = require('./privilege.service');
  const { effectivePermissions } = await privilegeService.getUserPermissions(userId);

  const { passwordHash: _, ...sanitizedUser } = user;
  sanitizedUser.permissions = effectivePermissions;
  return sanitizedUser;
};


/**
 * Change user password
 */
const changePassword = async (userId, { currentPassword, newPassword }) => {
  const user = await prisma.user.findUnique({
    where: { id: userId }
  });

  if (!user) {
    throw new Error('User not found');
  }

  const isPasswordValid = await bcrypt.compare(currentPassword, user.passwordHash);
  if (!isPasswordValid) {
    throw new Error('Current password is incorrect');
  }

  const passwordHash = await bcrypt.hash(newPassword, 12);
  
  await prisma.user.update({
    where: { id: userId },
    data: { passwordHash }
  });

  return { message: 'Password updated successfully' };
};

module.exports = {
  register,
  login,
  getProfile,
  changePassword,
  generateToken
};
