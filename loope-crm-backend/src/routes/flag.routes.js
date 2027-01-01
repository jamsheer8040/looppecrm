const express = require('express');
const { authenticate } = require('../middleware/auth.middleware');
const { success } = require('../utils/response');
const flags = require('../services/flag.service');

const router = express.Router();
const run = work => async (req, res, next) => { try { success(res, await work(req)); } catch (err) { next(err); } };
router.use(authenticate);

router.get('/', run(req => flags.list(req.user, req)));
router.get('/people', run(req => flags.people(req.user, req)));
router.get('/records', run(req => flags.search(req.query, req.user, req)));
router.post('/', run(req => flags.create(req.body, req.user, req)));
router.post('/snooze', run(req => flags.snooze(req.body, req.user, req)));
router.post('/wake', run(req => flags.wake(req.body, req.user, req)));
router.post('/done', run(req => flags.done(req.body, req.user, req)));
router.post('/nudge-person', run(req => flags.nudgePerson(req.body, req.user, req)));
router.post('/leads/:id/accept', run(req => flags.answerLead(req.params.id, true, req.body, req.user)));
router.post('/leads/:id/refuse', run(req => flags.answerLead(req.params.id, false, req.body, req.user)));
router.post('/:id/confirm', run(req => flags.confirm(req.params.id, req.user, req)));
router.post('/:id/send-back', run(req => flags.sendBack(req.params.id, req.body, req.user)));
router.post('/:id/take-back', run(req => flags.takeBack(req.params.id, req.user)));
router.post('/:id/give-back', run(req => flags.giveBack(req.params.id, req.body, req.user)));
router.post('/:id/nudge', run(req => flags.nudge(req.params.id, req.user)));

module.exports = router;
