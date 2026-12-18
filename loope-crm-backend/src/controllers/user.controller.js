const userService = require('../services/user.service');
const { success, error } = require('../utils/response');
const { persistAvatar } = require('../utils/avatarStorage');

/**
 * Get All Users Controller
 */
const getAllUsers = async (req, res, next) => {
  try {
    const { users, total } = await userService.getAllUsers(req.query, req.user, req);
    return res.status(200).json({
      success: true,
      message: 'Users retrieved',
      data: users,
      pagination: { total }
    });
  } catch (err) {
    next(err);
  }
};

/**
 * Get User By ID Controller
 */
const getUserById = async (req, res, next) => {
  try {
    const user = await userService.getUserById(req.params.id, req.user);
    return success(res, user);
  } catch (err) {
    if (err.message === 'User not found') {
      return error(res, err.message, 404);
    }
    next(err);
  }
};

/**
 * Update User Controller
 */
const updateUser = async (req, res, next) => {
  try {
    const user = await userService.updateUser(req.params.id, req.body, req.user);
    return success(res, user, 'User updated successfully');
  } catch (err) {
    if (err.code === 'P2025') {
      return error(res, 'User not found', 404);
    }
    next(err);
  }
};

/**
 * Soft Delete User Controller
 */
const softDeleteUser = async (req, res, next) => {
  try {
    await userService.softDeleteUser(req.params.id, req.user);
    return success(res, null, 'User deactivated successfully');
  } catch (err) {
    if (err.code === 'P2025') {
      return error(res, 'User not found', 404);
    }
    next(err);
  }
};

/**
 * Get Comprehensive User Profile Controller
 */
const getUserComprehensive = async (req, res, next) => {
  try {
    const user = await userService.getUserComprehensive(req.params.id, req.user);
    return success(res, user);
  } catch (err) {
    if (err.message === 'User not found') {
      return error(res, err.message, 404);
    }
    next(err);
  }
};

const uploadAvatar = async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!req.file) {
      return error(res, 'No file uploaded', 400);
    }
    const updated = await persistAvatar(req.file, avatar => userService.updateUser(id, { avatar }, req.user));
    return success(res, { avatar: updated.avatar }, 'Avatar uploaded successfully');
  } catch (err) {
    next(err);
  }
};

const authorizeAvatar = async (req, res, next) => {
  try {
    await userService.assertCanUpdateAvatar(req.params.id, req.user);
    next();
  } catch (err) { next(err); }
};

module.exports = { getAllUsers, getUserById, updateUser, softDeleteUser, getUserComprehensive, uploadAvatar, authorizeAvatar };

