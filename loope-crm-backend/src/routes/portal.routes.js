// Customer portal API (/api/portal). Uses portal sessions only — staff tokens are not accepted here.
const router = require('express').Router();
const auth = require('../services/portalAuth.service');
const portal = require('../services/portal.service');
const upload = require('multer')({ storage: require('multer').memoryStorage(), limits: { fileSize: 10 * 1024 * 1024, files: 1, fields: 1, parts: 2 } }).single('photo');

const handler = (run, status = 200) => async (req, res, next) => { try { res.status(status).json({ success: true, data: await run(req) }); } catch (err) { next(err); } };
const sendPdf = (name, run) => async (req, res, next) => {
  try {
    const { number, buffer } = await run(req);
    res.set({ 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename="${name}_${String(number).replace(/[^A-Za-z0-9_-]/g, '_')}.pdf"`, 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' });
    res.send(buffer);
  } catch (err) { next(err); }
};

// Public: sign in and accept an invite (also used to reset a password).
router.post('/auth/login', handler(req => auth.login(req.body, req.ip)));
router.get('/auth/invite', handler(req => auth.inviteInfo(req.query.token)));
router.post('/auth/accept', handler(req => auth.acceptInvite(req.body, req.ip)));

router.use(auth.authenticatePortal);
router.get('/me', handler(req => portal.me(req.portal)));
router.get('/contracts', handler(req => portal.listContracts(req.portal)));
router.get('/contracts/:id', handler(req => portal.getContract(req.portal, req.params.id)));
router.get('/contracts/:id/pdf', sendPdf('AMC_Contract', req => portal.contractPdf(req.portal, req.params.id, 'contract')));
router.get('/contracts/:id/statement.pdf', sendPdf('AMC_Statement', req => portal.contractPdf(req.portal, req.params.id, 'statement')));
router.get('/tickets', handler(req => portal.listTickets(req.portal, req.query)));
router.post('/tickets', handler(req => portal.createTicket(req.portal, req.body), 201));
router.get('/tickets/:id', handler(req => portal.getTicket(req.portal, req.params.id)));
router.post('/tickets/:id/comments', handler(req => portal.addComment(req.portal, req.params.id, req.body), 201));
router.post('/tickets/:id/photos', (req, res, next) => upload(req, res, err => err ? next({ statusCode: 400, message: err.code === 'LIMIT_FILE_SIZE' ? 'Photos can be up to 10 MB' : 'Upload one photo' }) : next()),
  handler(req => portal.addPhoto(req.portal, req.params.id, req.file), 201));
router.post('/tickets/:id/confirm', handler(req => portal.confirmTicket(req.portal, req.params.id, req.body)));
router.post('/tickets/:id/rate', handler(req => portal.rateTicket(req.portal, req.params.id, req.body)));
router.post('/tickets/:id/reopen', handler(req => portal.reopenTicket(req.portal, req.params.id, req.body)));
router.get('/photos/:id', async (req, res, next) => {
  try {
    const f = await portal.photoFile(req.portal, req.params.id);
    res.set({ 'Content-Type': f.mimeType, 'Cache-Control': 'private, max-age=300', 'X-Content-Type-Options': 'nosniff' });
    res.sendFile(f.path, { dotfiles: 'allow' });
  } catch (err) { next(err); }
});
router.get('/visits/:id/report.pdf', sendPdf('Service_Report', req => portal.visitReport(req.portal, req.params.id)));

module.exports = router;
