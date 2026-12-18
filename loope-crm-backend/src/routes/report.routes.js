const express = require('express');
const router = express.Router();
const reportController = require('../controllers/report.controller');
const { authenticate } = require('../middleware/auth.middleware');

router.use(authenticate);

/**
 * @route GET /api/reports/sales
 */
router.get('/sales', reportController.getSalesReport);

/**
 * @route GET /api/reports/leads
 */
router.get('/leads', reportController.getLeadReport);

/**
 * @route GET /api/reports/tasks
 */
router.get('/tasks', reportController.getTaskReport);

module.exports = router;
