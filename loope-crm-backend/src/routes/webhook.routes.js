const express = require('express');
const webhookController = require('../controllers/webhook.controller');

const router = express.Router();

// Public routes for Meta's WhatsApp Webhooks
router.get('/whatsapp', webhookController.verifyWebhook);
router.post('/whatsapp', webhookController.handleInbound);

module.exports = router;
