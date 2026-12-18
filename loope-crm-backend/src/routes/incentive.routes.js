const express = require('express');
const { authenticate } = require('../middleware/auth.middleware');
const { success } = require('../utils/response');
const incentiveStars = require('../services/incentiveStars.service');

const router = express.Router();
router.use(authenticate);

router.get('/my', async (req, res, next) => {
  try { return success(res, await incentiveStars.getMySummary(req.query, req.user)); } catch (err) { next(err); }
});

router.get('/overview', async (req, res, next) => {
  try { return success(res, await incentiveStars.getOverview(req.query, req.user, req)); } catch (err) { next(err); }
});

router.get('/ledger', async (req, res, next) => {
  try { return success(res, await incentiveStars.getLedger(req.query, req.user)); } catch (err) { next(err); }
});

router.get('/config', async (req, res, next) => {
  try { return success(res, await incentiveStars.getConfig()); } catch (err) { next(err); }
});

router.put('/config', async (req, res, next) => {
  try { return success(res, await incentiveStars.saveConfig(req.body, req.user), 'Star & incentive rules updated'); } catch (err) { next(err); }
});

router.post('/manual', async (req, res, next) => {
  try { return success(res, await incentiveStars.addManualAdjustment(req.body, req.user), 'Star adjustment recorded', 201); } catch (err) { next(err); }
});

router.post('/finalize', async (req, res, next) => {
  try { return success(res, await incentiveStars.finalizeQuarter(req.body, req.user, req), 'Quarter finalized'); } catch (err) { next(err); }
});

router.post('/reopen', async (req, res, next) => {
  try { return success(res, await incentiveStars.reopenQuarter(req.body, req.user, req), 'Quarter reopened'); } catch (err) { next(err); }
});

module.exports = router;
