const router = require('express').Router();
const { authenticate } = require('../middleware/auth.middleware');
const service = require('../services/contract.service');

router.use(authenticate);
const handler = (run, status = 200) => async (req, res, next) => { try { res.status(status).json({ success: true, data: await run(req) }); } catch (err) { next(err); } };
const pdf = kind => async (req, res, next) => {
  try {
    const { number, buffer } = await service.contractPdf(req.params.id, req.user, kind);
    const name = `${kind === 'statement' ? 'AMC_Statement' : 'AMC_Contract'}_${number.replace(/[^A-Za-z0-9_-]/g, '_')}.pdf`;
    res.set({ 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename="${name}"`, 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' });
    res.send(buffer);
  } catch (err) { next(err); }
};

router.get('/stats', handler(req => service.stats(req.user, req)));
router.get('/', handler(req => service.listContracts(req.query, req.user, req)));
router.post('/', handler(req => service.createContract(req.body, req.user), 201));
router.get('/:id', handler(req => service.getContract(req.params.id, req.user)));
router.patch('/:id', handler(req => service.updateContract(req.params.id, req.body, req.user)));
router.post('/:id/activate', handler(req => service.activateContract(req.params.id, req.body, req.user)));
router.post('/:id/cancel', handler(req => service.cancelContract(req.params.id, req.body, req.user)));
router.post('/:id/renew', handler(req => service.renewContract(req.params.id, req.user), 201));
router.patch('/:id/schedule/:scheduleId', handler(req => service.reschedule(req.params.id, req.params.scheduleId, req.body, req.user)));
router.post('/:id/schedule/:scheduleId/ticket', handler(req => service.createVisitTicket(req.params.id, req.params.scheduleId, req.user), 201));
router.get('/:id/engineers/eligible', handler(req => service.eligibleEngineers(req.params.id, req.user)));
router.post('/:id/engineers', handler(req => service.addEngineer(req.params.id, req.body, req.user), 201));
router.delete('/:id/engineers/:userId', handler(req => service.removeEngineer(req.params.id, req.params.userId, req.user)));
router.get('/:id/pdf', pdf('contract'));
router.get('/:id/statement.pdf', pdf('statement'));

module.exports = router;
