const express = require('express');
const { authenticate } = require('../middleware/auth.middleware');
const { success } = require('../utils/response');
const transfers = require('../services/transfer.service');

const router = express.Router();
const run = work => async (req, res, next) => { try { success(res, await work(req)); } catch (err) { next(err); } };
router.use(authenticate);

router.get('/', run(req => transfers.waiting(req.user, req)));
router.get('/:type/:id', run(req => transfers.recordTransfers(req.params.type, req.params.id, req.user)));
router.post('/:id/accept', run(req => transfers.accept(req.params.id, req.user)));
router.post('/:id/decline', run(req => transfers.decline(req.params.id, req.body, req.user)));
router.post('/:id/cancel', run(req => transfers.cancel(req.params.id, req.user)));
// Last, because its path has the same shape as the ones above.
router.post('/:type/:id', run(req => transfers.request(req.params.type, req.params.id, req.body, req.user)));

module.exports = router;
