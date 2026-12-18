const router = require('express').Router();
const { authenticate } = require('../middleware/auth.middleware');
const service = require('../services/ticket.service');
const settings = require('../services/ticketSettings.service');

router.use(authenticate);
const handler = (run, status = 200) => async (req, res, next) => { try { res.status(status).json({ success: true, data: await run(req) }); } catch (err) { next(err); } };

// Fixed paths first, so they are not read as ticket ids.
router.get('/stats', handler(req => service.stats(req.user, req)));
router.get('/assignees', handler(req => service.assignees(req.user, req, typeof req.query.branchId === 'string' ? req.query.branchId : undefined, typeof req.query.contractId === 'string' ? req.query.contractId : null)));
router.get('/settings', handler(async req => { await service.rules(req.user, 'view'); return { ...(await settings.getSettings()), activeTypes: settings.ACTIVE_TYPES }; }));
router.put('/settings', handler(async req => { await service.rules(req.user, 'configure'); return settings.updateSettings(req.body); }));
router.get('/canned-replies', handler(req => service.listCannedReplies(req.user)));
router.post('/canned-replies', handler(req => service.createCannedReply(req.body, req.user), 201));
router.put('/canned-replies/:id', handler(req => service.updateCannedReply(req.params.id, req.body, req.user)));
router.delete('/canned-replies/:id', handler(req => service.deleteCannedReply(req.params.id, req.user)));

// Routing rules
const rules = require('../services/serviceRule.service');
router.get('/rules', handler(req => rules.listRules(req.user)));
router.post('/rules', handler(req => rules.createRule(req.body, req.user), 201));
router.put('/rules/order', handler(req => rules.reorderRules(req.body?.ids, req.user)));
router.put('/rules/:id', handler(req => rules.updateRule(req.params.id, req.body, req.user)));
router.delete('/rules/:id', handler(req => rules.deleteRule(req.params.id, req.user)));
// Email-to-ticket (Microsoft 365)
const email = require('../services/emailIntake.service');
router.get('/email-intake', handler(req => email.getConfig(req.user)));
router.put('/email-intake', handler(req => email.updateConfig(req.body || {}, req.user)));
router.post('/email-intake/test', handler(req => email.testConnection(req.user)));
router.post('/email-intake/run', handler(req => email.runNow(req.user)));
router.get('/email-intake/log', handler(req => email.emailLog(req.user)));
// Service reports
router.get('/reports', handler(req => require('../services/serviceReport.service').report(req.query, req.user, req)));

router.get('/', handler(req => service.listTickets(req.query, req.user, req)));
router.post('/', handler(req => service.createTicket(req.body, req.user), 201));
router.get('/:id', handler(req => service.getTicket(req.params.id, req.user)));
router.patch('/:id', handler(req => service.updateTicket(req.params.id, req.body, req.user)));
router.post('/:id/status', handler(req => service.changeStatus(req.params.id, req.body, req.user)));
router.post('/:id/assign', handler(req => service.assignTicket(req.params.id, req.body, req.user)));
router.post('/:id/comments', handler(req => service.addComment(req.params.id, req.body, req.user), 201));
router.post('/:id/merge', handler(req => service.mergeTicket(req.params.id, req.body, req.user)));

module.exports = router;
