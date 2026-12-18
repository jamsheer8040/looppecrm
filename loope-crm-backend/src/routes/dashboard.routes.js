const express = require('express');
const dashboardController = require('../controllers/dashboard.controller');
const { authenticate } = require('../middleware/auth.middleware');

const router = express.Router();

router.get('/summary', authenticate, dashboardController.getSummary);
router.get('/super-summary', authenticate, dashboardController.getSuperSummary);

module.exports = router;
