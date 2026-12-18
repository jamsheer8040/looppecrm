// Field visits, photos, the engineer's job list and the dispatch board.
const router = require('express').Router();
const { authenticate } = require('../middleware/auth.middleware');
const service = require('../services/visit.service');
const upload = require('multer')({ storage: require('multer').memoryStorage(), limits: { fileSize: 10 * 1024 * 1024, files: 1, fields: 2, fieldSize: 1024, parts: 3 } }).single('photo');

// Mounted at the API root, so sign-in is required only on these paths (other routes, e.g. webhooks, stay as they are).
router.use(['/engineer', '/dispatch', '/tickets/:id/visits', '/visits', '/visit-parts', '/visit-photos'], authenticate);
const handler = (run, status = 200) => async (req, res, next) => { try { res.status(status).json({ success: true, data: await run(req) }); } catch (err) { next(err); } };
const withPhoto = (req, res, next) => upload(req, res, err => err ? next({ statusCode: 400, message: err.code === 'LIMIT_FILE_SIZE' ? 'Photos can be up to 10 MB' : 'Upload one photo' }) : next());

router.get('/engineer/jobs', handler(req => service.myJobs(req.user)));
router.get('/dispatch', handler(req => service.dispatch(req.query, req.user, req)));

router.post('/tickets/:id/visits', handler(req => service.scheduleVisit(req.params.id, req.body, req.user), 201));
router.get('/visits/:id', handler(req => service.getVisit(req.params.id, req.user)));
router.patch('/visits/:id', handler(req => service.rescheduleVisit(req.params.id, req.body, req.user)));
router.post('/visits/:id/cancel', handler(req => service.cancelVisit(req.params.id, req.body, req.user)));
router.post('/visits/:id/check-in', handler(req => service.checkIn(req.params.id, req.body, req.user)));
router.post('/visits/:id/check-out', handler(req => service.checkOut(req.params.id, req.body, req.user)));
router.post('/visits/:id/parts', handler(req => service.addPart(req.params.id, req.body, req.user), 201));
router.delete('/visit-parts/:id', handler(req => service.removePart(req.params.id, req.user)));
router.post('/visits/:id/photos', withPhoto, handler(req => service.addPhoto(req.params.id, req.file, req.body?.kind, req.user), 201));
router.delete('/visit-photos/:id', handler(req => service.removePhoto(req.params.id, req.user)));
router.get('/visit-photos/:id', async (req, res, next) => {
  try {
    const f = await service.photoFile(req.params.id, req.user);
    res.set({ 'Content-Type': f.mimeType, 'Cache-Control': 'private, max-age=300', 'X-Content-Type-Options': 'nosniff', 'Content-Disposition': `inline; filename="${f.fileName.replace(/[^\w.-]/g, '_')}"` });
    res.sendFile(f.path, { dotfiles: 'allow' });
  } catch (err) { next(err); }
});
router.get('/visits/:id/report.pdf', async (req, res, next) => {
  try {
    const { number, buffer } = await service.reportPdf(req.params.id, req.user);
    res.set({ 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename="Service_Report_${number.replace(/[^A-Za-z0-9_-]/g, '_')}.pdf"`, 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' });
    res.send(buffer);
  } catch (err) { next(err); }
});

module.exports = router;
