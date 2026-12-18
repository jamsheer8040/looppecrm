const express = require('express');
const { body } = require('express-validator');
const pipelineController = require('../controllers/pipeline.controller');
const { authenticate, authorize } = require('../middleware/auth.middleware');
const validate = require('../middleware/validate.middleware');

const router = express.Router();

/**
 * @route GET /api/pipeline
 * @desc Get all pipelines
 * @access Private
 */
router.get('/', authenticate, pipelineController.getPipelines);

/**
 * @route POST /api/pipeline
 * @desc Create new pipeline
 * @access Private/Admin/Manager
 */
router.post(
  '/',
  authenticate,
  authorize('ADMIN', 'MANAGER'),
  [
    body('name').notEmpty().withMessage('Name is required'),
    body('isDefault').optional().isBoolean()
  ],
  validate,
  pipelineController.createPipeline
);

/**
 * @route GET /api/pipeline/stages
 * @desc Get all pipeline stages
 * @access Private
 */
router.get('/stages', authenticate, pipelineController.getStages);

/**
 * @route POST /api/pipeline/stages
 * @desc Create new stage (Admin & Manager)
 * @access Private/Admin/Manager
 */
router.post(
  '/stages',
  authenticate,
  authorize('ADMIN', 'MANAGER'),
  [
    body('name').notEmpty().withMessage('Name is required'),
    body('order').isInt().withMessage('Order must be an integer'),
    body('probability').isInt({ min: 0, max: 100 }).withMessage('Probability must be between 0 and 100')
  ],
  validate,
  pipelineController.createStage
);

/**
 * @route PUT /api/pipeline/stages/:id
 * @desc Update stage (Admin & Manager)
 * @access Private/Admin/Manager
 */
router.put(
  '/stages/:id',
  authenticate,
  authorize('ADMIN', 'MANAGER'),
  pipelineController.updateStage
);

/**
 * @route DELETE /api/pipeline/stages/:id
 * @desc Delete stage (Admin only)
 * @access Private/Admin
 */
router.delete(
  '/stages/:id',
  authenticate,
  authorize('ADMIN'),
  pipelineController.deleteStage
);

/**
 * @route PATCH /api/pipeline/stages/reorder
 * @desc Batch reorder stages (Admin & Manager)
 * @access Private/Admin/Manager
 */
router.patch(
  '/stages/reorder',
  authenticate,
  authorize('ADMIN', 'MANAGER'),
  pipelineController.reorderStages
);

module.exports = router;
