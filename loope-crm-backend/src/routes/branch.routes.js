const express = require('express');
const branchController = require('../controllers/branch.controller');
const { authenticate, authenticateAccount, authorize } = require('../middleware/auth.middleware');

const router = express.Router();


/**
 * @route GET /api/branches
 * @desc Get allocated branch metadata (SUPER receives all branches)
 * @access Private
 */
router.get('/', authenticateAccount, branchController.getBranches);
// Branch metadata is limited to allocations; management remains SUPER-only.
router.use(authenticate);
router.use(authorize('SUPER'));

/**
 * @route POST /api/branches
 * @desc Create new branch
 * @access Private/SUPER
 */
router.post('/', branchController.createBranch);

/**
 * @route GET /api/branches/stats
 * @desc Get stats for all active branches
 * @access Private/SUPER
 */
router.get('/stats', branchController.getAllBranchesStats);

/**
 * @route GET /api/branches/:id
 * @desc Get branch by ID
 * @access Private/SUPER
 */
router.get('/:id', branchController.getBranchById);

/**
 * @route PUT /api/branches/:id
 * @desc Update branch
 * @access Private/SUPER
 */
router.put('/:id', branchController.updateBranch);

/**
 * @route DELETE /api/branches/:id
 * @desc Delete branch
 * @access Private/SUPER
 */
router.delete('/:id', branchController.deleteBranch);

/**
 * @route GET /api/branches/:id/stats
 * @desc Get statistics for a specific branch
 * @access Private/SUPER
 */
router.get('/:id/stats', branchController.getBranchStats);

module.exports = router;
