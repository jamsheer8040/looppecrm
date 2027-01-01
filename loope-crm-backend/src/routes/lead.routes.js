const express = require('express');
const { body } = require('express-validator');
const leadController = require('../controllers/lead.controller');
const activityController = require('../controllers/activity.controller');
const { authenticate, authorize } = require('../middleware/auth.middleware');
const validate = require('../middleware/validate.middleware');
const leadService = require('../services/lead.service');
const upload = require('multer')({ storage: require('multer').memoryStorage(), limits: { fileSize: 10 * 1024 * 1024, files: 1, fields: 1, fieldSize: 32768, parts: 2 } }).single('attachment');

const importFile = require('multer')({ storage: require('multer').memoryStorage(), limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 1, fieldSize: 32768, parts: 2 } }).single('file');

const router = express.Router();

/**
 * Lead Core Routes
 */
router.get('/', authenticate, leadController.listLeads);
router.get('/matches', authenticate, leadController.findMatches);

router.post(
  '/',
  authenticate,
  [
    body('company').notEmpty().withMessage('Lead name is required'),
    body('firstName').optional({ nullable: true }),
    body('lastName').optional({ nullable: true }),
    body('phone').isString().trim().notEmpty().withMessage('Phone / WhatsApp is required'),
    body('email').optional({ nullable: true }),
    body('status').optional().isIn(['NEW', 'CONTACTED', 'QUALIFIED', 'FOLLOW_UP', 'LOST', 'ARCHIVED']),
    // Sources are managed in Settings, so accept whatever is on that list.
    body('source').optional().custom(async value => {
      const sources = await require('../services/leadSources.service').list();
      if (!sources.some(source => source.value === value)) throw new Error('Choose a lead source from the list');
    })
  ],
  validate,
  leadController.createLead
);


// Import from Excel or CSV. Without "save" in the options the file is only checked.
router.get('/import/template', authenticate, async (req, res, next) => {
  try {
    await leadService.leadPermission(req.user, 'create');
    res.set({ 'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'Content-Disposition': 'attachment; filename="Lead_Import_Template.xlsx"' });
    res.send(require('../utils/leadImport').templateWorkbook());
  } catch (err) { next(err); }
});
router.post('/import', authenticate, async (req, res, next) => {
  try {
    await leadService.leadPermission(req.user, 'create');
    importFile(req, res, err => err ? next({ statusCode: err.code === 'LIMIT_FILE_SIZE' ? 413 : 400, message: err.code === 'LIMIT_FILE_SIZE' ? 'The file is larger than 5 MB. Copy only the leads into a new file.' : 'Upload one Excel or CSV file' }) : next());
  } catch (err) { next(err); }
}, async (req, res, next) => {
  try { res.json({ success: true, data: await require('../services/leadImport.service').run(req.file, req.body?.options, req.user, req) }); }
  catch (err) { next(err); }
});

router.get('/:id', authenticate, leadController.getLeadById);

router.put('/:id', authenticate, leadController.updateLead);

router.delete('/:id', authenticate, authorize('ADMIN', 'MANAGER'), leadController.deleteLead);

router.patch(
  '/:id/status',
  authenticate,
  [
    body('status').isIn(['NEW', 'CONTACTED', 'QUALIFIED', 'FOLLOW_UP', 'LOST', 'ARCHIVED']).withMessage('Invalid status')
  ],
  validate,
  leadController.changeStatus
);

/**
 * Lead Activity Routes
 */
router.post('/:id/follow-ups', authenticate, async (req, res, next) => {
  try {
    await leadService.getLeadById(req.params.id, req.user, 'edit');
    upload(req, res, err => err ? next({ statusCode: err.code === 'LIMIT_FILE_SIZE' ? 413 : 400, message: 'Upload one PDF, JPEG, PNG or WebP up to 10 MB with a valid follow-up payload' }) : next());
  } catch (err) { next(err); }
}, leadController.completeFollowUp);
router.get('/:id/follow-ups/:contactId/attachment', authenticate, leadController.downloadFollowUp);
router.post('/:id/notes', authenticate, async (req, res, next) => {
  try { res.status(201).json({ success: true, data: await leadService.addNote(req.params.id, req.body, req.user) }); }
  catch (err) { next(err); }
});
router.get('/:id/activities', authenticate, activityController.getActivities);

router.post(
  '/:id/activities',
  authenticate,
  [
    body('type').isIn(['CALL', 'EMAIL', 'NOTE', 'MEETING']).withMessage('Invalid activity type'),
    body('title').notEmpty().withMessage('Title is required')
  ],
  validate,
  activityController.createActivity
);

router.put('/:id/activities/:activityId', authenticate, activityController.updateActivity);

router.delete('/:id/activities/:activityId', authenticate, activityController.deleteActivity);

module.exports = router;
