const express = require('express');
const { body } = require('express-validator');
const dealController = require('../controllers/deal.controller');
const { authenticate, authorize, checkPermission } = require('../middleware/auth.middleware');
const validate = require('../middleware/validate.middleware');

const router = express.Router();

/**
 * @route GET /api/deals
 * @desc Get all deals (Visibility logic apply)
 */
router.get('/', authenticate, dealController.getDeals);

/**
 * @route GET /api/deals/summary
 * @desc Get pipeline summary/statistics
 */
router.get('/summary', authenticate, dealController.getDealSummary);

/**
 * @route POST /api/deals
 * @desc Create new deal
 */
router.post(
  '/',
  authenticate,
  checkPermission('leads', 'convert_deal'),
  checkPermission('deals', 'create'),
  [
    body('title').notEmpty().withMessage('Title is required'),
    body('leadId').notEmpty().withMessage('Lead ID is required'),
    body('stageId').notEmpty().withMessage('Stage ID is required'),
    body('value').isFloat({ min: 0 }).withMessage('Value must be a positive number')
  ],
  validate,
  dealController.createDeal
);

/**
 * @route GET /api/deals/:id
 * @desc Get deal details
 */
router.get('/:id', authenticate, dealController.getDealById);

/**
 * @route PUT /api/deals/:id
 * @desc Update deal
 */
router.put('/:id', authenticate, dealController.updateDeal);

/**
 * @route PATCH /api/deals/:id/stage
 * @desc Move deal stage
 */
router.patch(
  '/:id/stage',
  authenticate,
  [
    body('stageId').notEmpty().withMessage('Target stage ID is required')
  ],
  validate,
  dealController.moveStage
);

/**
 * @route PATCH /api/deals/:id/close
 * @desc Close deal (WON/LOST)
 */
router.patch(
  '/:id/close',
  authenticate,
  [
    body('outcome').isIn(['WON', 'LOST']).withMessage('Outcome must be WON or LOST')
  ],
  validate,
  dealController.closeDeal
);

/**
 * @route DELETE /api/deals/:id
 * @desc Hard delete deal (Admin & Manager)
 */
router.delete('/:id', authenticate, authorize('ADMIN', 'MANAGER'), dealController.deleteDeal);

module.exports = router;
