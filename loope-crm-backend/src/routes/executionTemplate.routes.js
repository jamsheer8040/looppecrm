const express = require('express');
const { body } = require('express-validator');
const executionTemplateController = require('../controllers/executionTemplate.controller');
const { authenticate, authorize } = require('../middleware/auth.middleware');
const validate = require('../middleware/validate.middleware');

const router = express.Router();

router.use(authenticate);

/**
 * @route GET /api/execution-templates
 */
router.get('/', executionTemplateController.getTemplates);

/**
 * @route POST /api/execution-templates
 */
router.post(
  '/',
  authorize('ADMIN', 'MANAGER'),
  [
    body('name').notEmpty().withMessage('Name is required'),
    body('order').isInt().withMessage('Order must be an integer')
  ],
  validate,
  executionTemplateController.createTemplate
);

/**
 * @route PUT /api/execution-templates/:id
 */
router.put(
  '/:id',
  authorize('ADMIN', 'MANAGER'),
  [
    body('name').optional().notEmpty().withMessage('Name cannot be empty'),
    body('order').optional().isInt().withMessage('Order must be an integer')
  ],
  validate,
  executionTemplateController.updateTemplate
);

/**
 * @route DELETE /api/execution-templates/:id
 */
router.delete(
  '/:id',
  authorize('ADMIN'),
  executionTemplateController.deleteTemplate
);

/**
 * @route PATCH /api/execution-templates/reorder
 */
router.patch(
  '/reorder',
  authorize('ADMIN', 'MANAGER'),
  executionTemplateController.reorderTemplates
);

module.exports = router;
