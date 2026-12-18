const express = require('express');
const { body } = require('express-validator');
const leadController = require('../controllers/lead.controller');
const activityController = require('../controllers/activity.controller');
const { authenticate, authorize } = require('../middleware/auth.middleware');
const validate = require('../middleware/validate.middleware');
const leadService = require('../services/lead.service');
const upload = require('multer')({ storage: require('multer').memoryStorage(), limits: { fileSize: 10 * 1024 * 1024, files: 1, fields: 1, fieldSize: 32768, parts: 2 } }).single('attachment');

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
    body('source').optional().isIn(['MANUAL', 'WHATSAPP', 'IMPORT', 'WEB'])
  ],
  validate,
  leadController.createLead
);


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
