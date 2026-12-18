// Staff management of a customer's portal contacts.
const router = require('express').Router();
const { authenticate } = require('../middleware/auth.middleware');
const auth = require('../services/portalAuth.service');

router.use(authenticate);
const handler = (run, status = 200) => async (req, res, next) => { try { res.status(status).json({ success: true, data: await run(req) }); } catch (err) { next(err); } };

router.get('/customer/:customerId', handler(req => auth.listContacts(req.params.customerId, req.user)));
router.post('/customer/:customerId', handler(req => auth.inviteContact(req.params.customerId, req.body, req.user), 201));
router.post('/:id/link', handler(req => auth.newLink(req.params.id, req.user)));
router.patch('/:id', handler(req => auth.setActive(req.params.id, req.body?.isActive === true, req.user)));

module.exports = router;
