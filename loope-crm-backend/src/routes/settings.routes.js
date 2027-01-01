const express = require('express');
const settingsController = require('../controllers/settings.controller');
const { authenticate, authorize } = require('../middleware/auth.middleware');

const router = express.Router();

// Every signed-in user reads the currency list: screens need it to show amounts and price quotations.
router.get('/currencies', authenticate, settingsController.getCurrencies);

// All other settings routes are Admin only
router.use(authenticate, authorize('ADMIN'));

/**
 * WhatsApp Configuration
 */
router.get('/whatsapp/status', settingsController.getWhatsAppStatus);
router.patch('/whatsapp/credentials', settingsController.saveCredentials);
router.patch('/whatsapp/templates', settingsController.saveTemplates);
router.post('/whatsapp/test-connection', settingsController.testConnection);
router.get('/whatsapp/webhook-log', settingsController.getWebhookLog);
router.delete('/whatsapp/disconnect', settingsController.disconnectWhatsApp);
/**
 * Currency Configuration
 */
router.post('/currencies', settingsController.saveCurrencies);

/**
 * Lead Configuration
 */
router.get('/lead-config', settingsController.getLeadConfig);
router.post('/lead-config', settingsController.saveLeadConfig);

/**
 * Company profile (documents: quotations, purchase orders)
 */
const company = require('../services/companyProfile.service');
const { success } = require('../utils/response');
const multer = require('multer');
const logoUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: company.MAX_LOGO_BYTES, files: 1, fields: 0 } }).single('logo');
const wrap = fn => async (req, res, next) => { try { return success(res, await fn(req), 'Company settings saved'); } catch (err) { next(err); } };
router.get('/company', wrap(() => company.getProfile()));
router.put('/company', wrap(req => company.updateProfile(req.body)));
router.put('/company/logo', (req, res, next) => logoUpload(req, res, err => {
  if (err) return next(Object.assign(err, { statusCode: err.code === 'LIMIT_FILE_SIZE' ? 413 : 400, message: err.code === 'LIMIT_FILE_SIZE' ? 'The logo must be 2 MB or smaller' : 'Upload one logo image' }));
  next();
}), wrap(req => company.setLogo(req.file)));
router.delete('/company/logo', wrap(() => company.removeLogo()));

/**
 * Document templates: default template per document type
 */
const documentTemplates = require('../services/documentTemplates.service');
router.put('/document-templates/:type', async (req, res, next) => {
  try { return success(res, await documentTemplates.setDefaultTemplate(req.params.type, req.body?.templateId), 'Default template saved'); } catch (err) { next(err); }
});

/**
 * Payment Terms, Industries, and Lead Sources Masters
 */
const paymentTermsService = require('../services/paymentTerms.service');
const industriesService = require('../services/industries.service');
const leadSourcesService = require('../services/leadSources.service');

function mountStringMaster(basePath, service, label) {
  router.get(basePath, async (req, res, next) => {
    try { return success(res, await service.list()); } catch (err) { next(err); }
  });
  router.post(basePath, async (req, res, next) => {
    try { return success(res, await service.add(req.body?.name), `${label} added`, 201); } catch (err) { next(err); }
  });
  router.put(basePath, async (req, res, next) => {
    try { return success(res, await service.rename(req.body?.oldName, req.body?.newName), `${label} updated`); } catch (err) { next(err); }
  });
  router.delete(basePath, async (req, res, next) => {
    try { return success(res, await service.remove(req.body?.name || req.query?.name), `${label} removed`); } catch (err) { next(err); }
  });
}

mountStringMaster('/payment-terms', paymentTermsService, 'Payment term');
mountStringMaster('/industries', industriesService, 'Industry');

router.get('/lead-sources', async (req, res, next) => {
  try { return success(res, await leadSourcesService.list()); } catch (err) { next(err); }
});
router.post('/lead-sources', async (req, res, next) => {
  try { return success(res, await leadSourcesService.add(req.body), 'Lead source added', 201); } catch (err) { next(err); }
});
router.put('/lead-sources', async (req, res, next) => {
  try { return success(res, await leadSourcesService.rename(req.body?.value || req.body?.oldName, req.body?.label || req.body?.newName), 'Lead source updated'); } catch (err) { next(err); }
});
router.delete('/lead-sources', async (req, res, next) => {
  try { return success(res, await leadSourcesService.remove(req.body?.value || req.body?.name || req.query?.value || req.query?.name), 'Lead source removed'); } catch (err) { next(err); }
});

/**
 * Execution Configuration
 */
router.get('/execution-config', settingsController.getExecutionConfig);
router.post('/execution-config', settingsController.saveExecutionConfig);

module.exports = router;

