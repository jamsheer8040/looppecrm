const privilegeService = require('../services/privilege.service');
const { success, error } = require('../utils/response');

const getAllRolePermissions = async (req, res, next) => {
  try {
    const data = await privilegeService.getAllRolePermissions();
    return success(res, data, 'Role privileges retrieved');
  } catch (err) {
    next(err);
  }
};

const getRolePermissions = async (req, res, next) => {
  try {
    const data = await privilegeService.getRolePermissions(req.params.role);
    return success(res, data, `Privileges for role ${req.params.role} retrieved`);
  } catch (err) {
    next(err);
  }
};

const updateRolePermissions = async (req, res, next) => {
  try {
    const data = await privilegeService.updateRolePermissions(req.params.role, req.body.permissions, req.user);
    return success(res, data, `Role permissions for ${req.params.role} updated successfully`);
  } catch (err) {
    next(err);
  }
};

const getUserPermissions = async (req, res, next) => {
  try {
    const data = await privilegeService.getUserPermissionsForActor(req.params.id, req.user);
    return success(res, data, 'User permissions retrieved');
  } catch (err) {
    next(err);
  }
};

const updateUserPermissions = async (req, res, next) => {
  try {
    const data = await privilegeService.updateUserPermissions(req.params.id, req.body.customPermissions, req.user);
    return success(res, data, 'User custom permissions updated successfully');
  } catch (err) {
    next(err);
  }
};

module.exports = {
  getAllRolePermissions,
  getRolePermissions,
  updateRolePermissions,
  getUserPermissions,
  updateUserPermissions
};
