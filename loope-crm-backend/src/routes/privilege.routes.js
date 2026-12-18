const express = require('express');
const privilegeController = require('../controllers/privilege.controller');
const { authenticate, authorize } = require('../middleware/auth.middleware');

const router = express.Router();

router.use(authenticate);

// Manage Role Privilege Matrices (Admin/Super Admin only)
router.get('/roles', authorize('SUPER', 'ADMIN'), privilegeController.getAllRolePermissions);
router.get('/roles/:role', authorize('SUPER', 'ADMIN'), privilegeController.getRolePermissions);
router.put('/roles/:role', authorize('SUPER', 'ADMIN'), privilegeController.updateRolePermissions);

// Manage Specific User Custom Permission Overrides
router.get('/users/:id', privilegeController.getUserPermissions);
router.put('/users/:id', authorize('SUPER', 'ADMIN'), privilegeController.updateUserPermissions);

module.exports = router;
