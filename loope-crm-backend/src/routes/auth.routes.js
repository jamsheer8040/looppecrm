const express = require('express');
const { body } = require('express-validator');
const authController = require('../controllers/auth.controller');
const { authenticate, authenticateAccount, authorize } = require('../middleware/auth.middleware');
const validate = require('../middleware/validate.middleware');

const router = express.Router();

/**
 * @route POST /api/auth/register
 * @desc Register new user (Admin only)
 * @access Private/Admin
 */
router.post(
  '/register',
  authenticate,
  authorize('ADMIN', 'SUPER'),
  [
    body('name').notEmpty().withMessage('Name is required'),
    body('email').isEmail().withMessage('Valid email is required'),
    body('password').isLength({ min: 8 }).withMessage('Password must be at least 8 characters'),
    body('role').optional().isIn(['SUPER', 'ADMIN', 'MANAGER', 'AGENT', 'ENGINEER', 'EXTERNAL_ENGINEER']).withMessage('Invalid role'),
    body('branchId').optional({ values: 'null' }).isString().notEmpty().withMessage('branchId must be a non-empty string')
  ],
  validate,
  authController.register
);

/**
 * @route POST /api/auth/login
 * @desc Login user & return token
 * @access Public
 */
router.post(
  '/login',
  [
    body('email').isEmail().withMessage('Valid email is required'),
    body('password').notEmpty().withMessage('Password is required')
  ],
  validate,
  authController.login
);

/**
 * @route GET /api/auth/me
 * @desc Get current user profile
 * @access Private
 */
router.get('/me', authenticateAccount, authController.getProfile);

/**
 * @route PUT /api/auth/change-password
 * @desc Change current user password
 * @access Private
 */
router.put(
  '/change-password',
  authenticateAccount,
  [
    body('currentPassword').notEmpty().withMessage('Current password is required'),
    body('newPassword').isLength({ min: 8 }).withMessage('New password must be at least 8 characters')
  ],
  validate,
  authController.changePassword
);

module.exports = router;
