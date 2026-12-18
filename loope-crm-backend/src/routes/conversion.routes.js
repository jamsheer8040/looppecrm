const express = require('express');
const { body } = require('express-validator');
const conversionService = require('../services/conversion.service');
const { authenticate, checkPermission } = require('../middleware/auth.middleware');
const validate = require('../middleware/validate.middleware');
const { success } = require('../utils/response');

const router = express.Router();

router.use(authenticate);

/**
 * @route POST /api/convert/lead/:id
 */
router.post(
  '/lead/:id',
  checkPermission('leads', 'convert_deal'),
  checkPermission('deals', 'create'),
  [
    body('title').notEmpty().withMessage('Deal title is required'),
    body('value').isNumeric().withMessage('Value must be a number'),
    body('stageId').optional()

  ],
  validate,
  async (req, res, next) => {
    try {
      const deal = await conversionService.convertLead(req.params.id, req.body, req.user);
      return success(res, deal, 'Lead converted to deal successfully');
    } catch (err) {
      next(err);
    }
  }
);

module.exports = router;
