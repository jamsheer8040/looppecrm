const router = require('express').Router();
const { authenticate } = require('../middleware/auth.middleware');
const service = require('../services/purchase.service');
// The random capability grants access to exactly one prepared draft for two
// minutes. It is consumed once, without exposing a user's session to Windows.
router.get('/email-handoff/:ticket', (req, res, next) => {
  res.set({ 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' });
  try { res.json({ success: true, data: require('../utils/emailHandoff').redeem(req.params.ticket) }); }
  catch (error) { next(error); }
});
router.use(authenticate);
const handler = (run, status = 200) => async (req, res, next) => { try { res.status(status).json({ success: true, data: await run(req) }); } catch (error) { next(error); } };
router.get('/', handler(req => service.list(req.query, req.user, req)));
router.get('/next-number', handler(req => service.numberPreview(req.user)));
router.get('/suppliers', handler(req => service.suppliers(req.query, req.user, req)));
router.post('/suppliers', handler(req => service.saveSupplier(null, req.body, req.user), 201));
router.put('/suppliers/:id', handler(req => service.saveSupplier(req.params.id, req.body, req.user)));
router.get('/price-history', handler(req => require('../services/supplierPriceQuote.service').listPriceHistory(req.query, req.user, req)));
router.get('/item-price-history', handler(req => require('../services/supplierPriceQuote.service').getItemPriceHistory(req.query, req.user, req)));
router.get('/products', handler(req => service.products(req.query, req.user, req)));
router.get('/source/:id', handler(req => service.source(req.params.id, req.user)));
router.post('/', handler(req => service.create(req.body, req.user), 201));
router.get('/:id', handler(req => service.get(req.params.id, req.user)));
router.get('/:id/email-preview', handler(req => service.emailPreview(req.params.id, req.user)));
router.post('/:id/email-handoff', handler(req => service.emailHandoff(req.params.id, req.body, req.user)));
router.post('/:id/email-draft', async (req, res, next) => {
  try { const { number, buffer } = await service.emailDraft(req.params.id, req.body, req.user); res.set({ 'Content-Type': 'message/rfc822', 'Content-Disposition': `attachment; filename="${number.replace(/[^A-Za-z0-9_-]/g, '_')}.eml"`, 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' }); res.send(buffer); }
  catch (error) { next(error); }
});
router.get('/:id/pdf', async (req, res, next) => {
  try { const { number, buffer } = await service.pdf(req.params.id, req.user); res.set({ 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename="${number.replace(/[^A-Za-z0-9_-]/g, '_')}.pdf"`, 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' }); res.send(buffer); }
  catch (error) { next(error); }
});
router.put('/:id', handler(req => service.update(req.params.id, req.body, req.user)));
for (const action of ['submit', 'approve', 'return', 'cancel']) router.post(`/:id/${action}`, handler(req => service.action(req.params.id, req.body, req.user, action)));
router.post('/:id/receipts', handler(req => service.receive(req.params.id, req.body, req.user), 201));
module.exports = router;
