const express = require('express');
const { body } = require('express-validator');
const orderController = require('../controllers/order.controller');
const executionController = require('../controllers/execution.controller');
const { authenticate, authorize } = require('../middleware/auth.middleware');
const validate = require('../middleware/validate.middleware');

const router = express.Router();

/**
 * Order Core Routes
 */
router.get('/', authenticate, orderController.getOrders);

router.get('/summary', authenticate, orderController.getSummary);

router.get('/:id', authenticate, orderController.getOrderById);

router.patch(
  '/:id/status',
  authenticate,
  [
    body('status').isIn(['NEW', 'PROCESSING', 'QUALITY_CHECK', 'SHIPPING', 'DELIVERED', 'COMPLETED', 'CANCELLED']).withMessage('Invalid status')
  ],
  validate,
  orderController.updateStatus
);

/**
 * Order Execution (Stage) Routes
 */
router.get('/:id/stages', authenticate, executionController.getStages);

router.patch(
  '/:id/stages/reorder',
  authenticate,
  authorize('ADMIN', 'MANAGER'),
  [
    body('orderedStageIds').isArray().withMessage('orderedStageIds must be an array')
  ],
  validate,
  executionController.reorderStages
);

router.post(
  '/:id/stages',
  authenticate,
  authorize('ADMIN', 'MANAGER'),
  [
    body('name').notEmpty().withMessage('Stage name is required'),
    body('order').isInt().withMessage('Order must be an integer')
  ],
  validate,
  executionController.addStage
);

router.patch(
  '/:id/stages/:stageId/status',
  authenticate,
  [
    body('status').isIn(['PENDING', 'IN_PROGRESS', 'COMPLETED', 'SKIPPED']).withMessage('Invalid stage status')
  ],
  validate,
  executionController.updateStageStatus
);

router.patch(
  '/:id/stages/:stageId/assign',
  authenticate,
  authorize('ADMIN', 'MANAGER'),
  [
    body('userId').notEmpty().withMessage('User ID is required')
  ],
  validate,
  executionController.assignStage
);

router.patch(
  '/:id/stages/:stageId/notes',
  authenticate,
  [
    body('notes').notEmpty().withMessage('Notes cannot be empty')
  ],
  validate,
  executionController.updateNotes
);

router.patch('/:id/assignee', authenticate, async (req, res, next) => {
  try { return require('../utils/response').success(res, await require('../services/order.service').assignOrder(req.params.id, req.body?.assignedToId, req.user), 'Assigned person changed'); }
  catch (err) { next(err.message === 'Order not found' ? { statusCode: 404, message: err.message } : err); }
});

module.exports = router;
