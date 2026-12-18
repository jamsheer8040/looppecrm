const authService = require('../services/auth.service');
const { success, error } = require('../utils/response');

/**
 * Register Controller
 */
const register = async (req, res, next) => {
  try {
    const userData = { ...req.body };
    
    const user = await authService.register(userData, req.user);
    return success(res, user, 'User registered successfully', 201);
  } catch (err) {
    if (err.statusCode) return error(res, err.message, err.statusCode);
    if (err.code === 'P2002') {
      return error(res, 'Email already in use', 400);
    }
    next(err);
  }
};

/**
 * Login Controller
 */
const login = async (req, res, next) => {
  try {
    const result = await authService.login(req.body);
    return success(res, result, 'Login successful');
  } catch (err) {
    // Return generic error on login failure to prevent enumeration
    return error(res, 'Invalid credentials', 401);
  }
};

/**
 * Get Me (Profile) Controller
 */
const getProfile = async (req, res, next) => {
  try {
    const user = await authService.getProfile(req.user.id);
    return success(res, user);
  } catch (err) {
    next(err);
  }
};

/**
 * Change Password Controller
 */
const changePassword = async (req, res, next) => {
  try {
    const result = await authService.changePassword(req.user.id, req.body);
    return success(res, null, result.message);
  } catch (err) {
    if (err.message === 'Current password is incorrect') {
      return error(res, err.message, 400);
    }
    next(err);
  }
};

module.exports = {
  register,
  login,
  getProfile,
  changePassword
};
