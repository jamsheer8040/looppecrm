const express = require('express');
const { body } = require('express-validator');
const quoteController = require('../controllers/quote.controller');
const { authenticate, authorize, checkPermission } = require('../middleware/auth.middleware');
const validate = require('../middleware/validate.middleware');

const router = express.Router();

/**
 * Independent Quote Listing Routes
 */
router.get('/quotes', authenticate, quoteController.getQuotes);
router.get('/quotes/next-number', authenticate, checkPermission('quotes', 'create'), async (req, res, next) => {
  try { return require('../utils/response').success(res, { quoteNumber: await require('../services/quote.service').getNextQuoteNumber() }); } catch (err) { next(err); }
});
router.get('/quotes/builder-settings', authenticate, async (req, res, next) => {
  try { return require('../utils/response').success(res, await require('../services/quoteBuilderSettings.service').getUserSettings(req.user?.id)); } catch (err) { next(err); }
});
router.put('/quotes/builder-settings', authenticate, async (req, res, next) => {
  try { return require('../utils/response').success(res, await require('../services/quoteBuilderSettings.service').saveUserSettings(req.user?.id, req.body), 'Quote structure settings saved'); } catch (err) { next(err); }
});
// The company VAT rate, so screens show the same totals as the quotation PDF.
router.get('/quotes/vat-rate', authenticate, async (req, res, next) => {
  try { return require('../utils/response').success(res, { vatRate: (await require('../services/companyProfile.service').getProfile()).vatRate }); } catch (err) { next(err); }
});
router.get('/quotes/supplier-options', authenticate, async (req, res, next) => {
  try { return require('../utils/response').success(res, await require('../services/supplierPriceQuote.service').listSupplierOptions(req.query, req.user, req)); } catch (err) { next(err); }
});
router.post('/quotes/suppliers', authenticate, async (req, res, next) => {
  try { return require('../utils/response').success(res, await require('../services/supplierPriceQuote.service').quickCreateSupplier(req.body, req.user), 'Supplier created', 201); } catch (err) { next(err); }
});
// The person a new deal or quotation starts with, shown on the forms.
router.get('/quotes/default-owner', authenticate, async (req, res, next) => {
  try {
    const pick = k => (typeof req.query[k] === 'string' ? req.query[k] : undefined);
    return require('../utils/response').success(res, await require('../services/quote.service').getDefaultOwner({ dealId: pick('dealId'), customerId: pick('customerId'), leadId: pick('leadId') }, req.user));
  } catch (err) { next(err); }
});
router.get('/quotes/:id', authenticate, quoteController.getQuoteById);
router.post('/quotes', authenticate, checkPermission('quotes', 'create'), async (req, res, next) => {
  try {
    const { customerId, leadId, dealId, ...payload } = req.body || {};
    const quote = await require('../services/quote.service').createQuoteFor({ customerId, leadId, dealId }, req.user, payload);
    return require('../utils/response').success(res, quote, 'Quote created', 201);
  } catch (err) { next(err); }
});
router.get('/quotes/:id/document', authenticate, checkPermission('quotes', 'view'), async (req, res, next) => {
  try { return require('../utils/response').success(res, await require('../services/quote.service').getQuoteDocument(req.params.id, req.user)); } catch (err) { next(err); }
});
router.get('/quotes/:id/pdf', authenticate, checkPermission('quotes', 'view'), async (req, res, next) => {
  try {
    const { number, buffer } = await require('../services/quote.service').getQuotePdf(req.params.id, req.user, typeof req.query.template === 'string' && req.query.template ? req.query.template : undefined);
    res.set({ 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename="Quotation_${number.replace(/[^A-Za-z0-9_-]/g, '_')}.pdf"`,'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' });
    res.send(buffer);
  } catch (err) { next(err); }
});

/**
 * Deal-Nested Routes
 */
router.post(
  '/deals/:dealId/quotes',
  authenticate,
  [
    body('mode').optional().isIn(['SIMPLE', 'SECTIONED']).withMessage('Invalid quote mode'),
    body('items').optional().isArray().withMessage('Items must be an array'),
    body('sections').optional().isArray().withMessage('Sections must be an array'),
    body('validUntil').optional().isISO8601().withMessage('Invalid date format')
  ],
  validate,
  quoteController.createQuote
);

// Note: Reusing the same service/logic for retrieval would be good. 
// For now, these handle specific quote interactions.

/**
 * Individual Quote Routes
 */
router.put(
  '/quotes/:id',
  authenticate,
  [
    body('mode').optional().isIn(['SIMPLE', 'SECTIONED']).withMessage('Invalid quote mode'),
    body('items').optional().isArray().withMessage('Items must be an array'),
    body('sections').optional().isArray().withMessage('Sections must be an array')
  ],
  validate,
  quoteController.updateQuote
);

router.patch(
  '/quotes/:id/approve',
  authenticate,
  authorize('ADMIN', 'MANAGER'),
  quoteController.approveQuote
);

router.patch(
  '/quotes/:id/reject',
  authenticate,
  authorize('ADMIN', 'MANAGER'),
  [
    body('reason').notEmpty().withMessage('Rejection reason is required')
  ],
  validate,
  quoteController.rejectQuote
);

router.patch(
  '/quotes/:id/accept',
  authenticate,
  quoteController.acceptQuote
);

router.patch(
  '/quotes/:id/convert-to-order',
  authenticate,
  checkPermission('quotes', 'convert_order'),
  quoteController.convertToOrder
);

router.post(
  '/quotes/:id/sent',
  authenticate,
  checkPermission('quotes', 'edit'),
  quoteController.markQuoteSent
);

router.patch(
  '/quotes/:id/sections/reorder',
  authenticate,
  quoteController.reorderSections
);

router.patch(
  '/quotes/:id/recall',
  authenticate,
  authorize('ADMIN', 'MANAGER'),
  quoteController.recallQuote
);

router.patch('/quotes/:id/assignee', authenticate, checkPermission('quotes', 'edit'), async (req, res, next) => {
  try { return require('../utils/response').success(res, await require('../services/quote.service').assignQuote(req.params.id, req.body?.assignedToId, req.user), 'Assigned person changed'); } catch (err) { next(err); }
});

router.delete('/quotes/:id', authenticate, quoteController.deleteQuote);

module.exports = router;
