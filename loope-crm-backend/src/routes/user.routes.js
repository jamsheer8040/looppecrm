const express = require('express');
const { body } = require('express-validator');
const userController = require('../controllers/user.controller');
const { authenticate, authorize } = require('../middleware/auth.middleware');
const validate = require('../middleware/validate.middleware');
const { parseAvatar } = require('../middleware/avatar.middleware');

const router = express.Router();

/**
 * @route GET /api/users
 * @desc Get all users (Admin & Manager)
 * @access Private/Admin/Manager
 */
router.get('/', authenticate, authorize('ADMIN', 'MANAGER'), userController.getAllUsers);

/**
 * @route GET /api/users/:id
 * @desc Get user by ID (Authenticated)
 * @access Private
 */
router.get('/:id', authenticate, userController.getUserById);

/**
 * @route GET /api/users/:id/comprehensive
 * @desc Get comprehensive user profile with KPIs (Authenticated)
 * @access Private
 */
router.get('/:id/comprehensive', authenticate, userController.getUserComprehensive);

/**
 * @route PUT /api/users/:id
 * @desc Update own profile fields or administer an allocated account
 * @access Private (service enforces field and target permissions)
 */
router.put(
  '/:id',
  authenticate,
  [
    body('name').optional().notEmpty().withMessage('Name cannot be empty'),
    body('role').optional().isIn(['SUPER', 'ADMIN', 'MANAGER', 'AGENT', 'ENGINEER', 'EXTERNAL_ENGINEER']).withMessage('Invalid role'),
    body('isActive').optional().isBoolean().withMessage('isActive must be a boolean')
  ],
  validate,
  userController.updateUser
);

/**
 * @route DELETE /api/users/:id
 * @desc Soft delete user (Admin only)
 * @access Private/Admin
 */
router.delete('/:id', authenticate, authorize('ADMIN'), userController.softDeleteUser);

router.put(
  '/:id/avatar',
  authenticate,
  userController.authorizeAvatar,
  parseAvatar,
  userController.uploadAvatar
);

module.exports = router;


