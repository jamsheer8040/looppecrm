const express = require('express');
const authRoutes = require('./auth.routes');
const userRoutes = require('./user.routes');
const leadRoutes = require('./lead.routes');
const dealRoutes = require('./deal.routes');
const pipelineRoutes = require('./pipeline.routes');
const executionTemplateRoutes = require('./executionTemplate.routes');
const quoteRoutes = require('./quote.routes');
const orderRoutes = require('./order.routes');
const taskRoutes = require('./task.routes');
const chatRoutes = require('./chat.routes');
const webhookRoutes = require('./webhook.routes');
const notificationRoutes = require('./notification.routes');
const dashboardRoutes = require('./dashboard.routes');
const settingsRoutes = require('./settings.routes');
const branchRoutes = require('./branch.routes');
const productRoutes = require('./product.routes');
const productCategoryRoutes = require('./productCategory.routes');
const productBrandRoutes = require('./productBrand.routes');
const reportRoutes = require('./report.routes');
const privilegeRoutes = require('./privilege.routes');
const customerRoutes = require('./customer.routes');

const router = express.Router();

/**
 * Health check & Info
 */
router.get('/', (req, res) => {
  res.json({ message: 'Loope CRM API' });
});

/**
 * Route Mounting
 */
router.use('/auth', authRoutes);
router.use('/users', userRoutes);
router.use('/leads', leadRoutes);
router.use('/deals', dealRoutes);
router.use('/pipeline', pipelineRoutes);
router.use('/execution-templates', executionTemplateRoutes);
router.use('/orders', orderRoutes);
router.use('/tasks', taskRoutes);
router.use('/pocs', require('./poc.routes'));
router.use('/portal', require('./portal.routes'));
router.use('/portal-contacts', require('./portalContacts.routes'));
router.use('/', require('./visit.routes'));
router.use('/tickets', require('./ticket.routes'));
router.use('/contracts', require('./contract.routes'));
router.use('/purchases', require('./purchase.routes'));
router.use('/chat', chatRoutes);
router.use('/webhooks', webhookRoutes);
router.use('/notifications', notificationRoutes);
router.use('/dashboard', dashboardRoutes);
// The company logo is public (it appears on every document); everything else in settings is admin only.
// dotfiles: the path is chosen by the server, and upload folders may sit under a dot-directory (e.g. .local).
router.get('/company-logo', async (req, res, next) => {
  try { const company = require('../services/companyProfile.service'); res.set('Cache-Control', 'no-cache'); res.sendFile(await company.logoPath(), { dotfiles: 'allow' }); } catch (err) { next(err); }
});
// Any signed-in user can read which templates exist and save their own preferred document style.
router.get('/document-templates', require('../middleware/auth.middleware').authenticate, async (req, res, next) => {
  try { return require('../utils/response').success(res, await require('../services/documentTemplates.service').listDocumentTypes(req.user?.id)); } catch (err) { next(err); }
});
router.put('/document-templates/:type/preference', require('../middleware/auth.middleware').authenticate, async (req, res, next) => {
  try { return require('../utils/response').success(res, await require('../services/documentTemplates.service').setUserTemplate(req.user.id, req.params.type, req.body?.templateId), 'Template preference saved'); } catch (err) { next(err); }
});
router.get('/payment-terms', require('../middleware/auth.middleware').authenticate, async (req, res, next) => {
  try { return require('../utils/response').success(res, await require('../services/paymentTerms.service').list()); } catch (err) { next(err); }
});
router.post('/payment-terms', require('../middleware/auth.middleware').authenticate, require('../middleware/auth.middleware').checkPermission('quotes', 'create'), async (req, res, next) => {
  try { return require('../utils/response').success(res, await require('../services/paymentTerms.service').add(req.body?.name), 'Payment term added', 201); } catch (err) { next(err); }
});
router.get('/industries', require('../middleware/auth.middleware').authenticate, async (req, res, next) => {
  try { return require('../utils/response').success(res, await require('../services/industries.service').list()); } catch (err) { next(err); }
});
router.get('/lead-sources', require('../middleware/auth.middleware').authenticate, async (req, res, next) => {
  try { return require('../utils/response').success(res, await require('../services/leadSources.service').list()); } catch (err) { next(err); }
});
router.use('/settings', settingsRoutes);
router.use('/branches', branchRoutes);
router.use('/products', productRoutes);
router.use('/product-categories', productCategoryRoutes);
router.use('/product-brands', productBrandRoutes);
router.use('/reports', reportRoutes);
router.use('/convert', require('./conversion.routes'));
router.use('/customers', customerRoutes);
// Take an unassigned lead, customer, deal, quotation, order or AMC contract.
router.post('/take/:type/:id', require('../middleware/auth.middleware').authenticate, async (req, res, next) => {
  try { return require('../utils/response').success(res, await require('../services/take.service').take(req.params.type, req.params.id, req.user)); } catch (err) { next(err); }
});
router.use('/transfers', require('./transfer.routes'));
router.use('/flags', require('./flag.routes'));
router.use('/privileges', privilegeRoutes);
router.use('/claude-access', require('./claudeAccess.routes'));
router.use('/incentives', require('./incentive.routes'));
router.use('/', quoteRoutes);

module.exports = router;
