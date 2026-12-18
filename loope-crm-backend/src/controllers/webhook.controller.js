const whatsappService = require('../services/whatsapp.service');
const config = require('../config');

/**
 * Verify Webhook (GET)
 * Meta requires HTTPS for webhooks — use ngrok in development
 * Configure in Meta dashboard: Callback URL = /api/webhooks/whatsapp
 */
const verifyWebhook = (req, res) => {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];

  if (mode && token) {
    if (mode === 'subscribe' && token === config.whatsappVerifyToken) {
      console.log('[WhatsApp] Webhook verified');
      return res.status(200).send(challenge);
    } else {
      return res.sendStatus(403);
    }
  }
};

/**
 * Handle Inbound (POST)
 * Meta calls this for messages, status updates, etc.
 */
const handleInbound = (req, res) => {
  // Always return 200 immediately to prevent Meta retries
  res.status(200).send('EVENT_RECEIVED');

  // Process async
  const body = req.body;
  
  if (body.object === 'whatsapp_business_account') {
    // Resolve branchId for the inbound message
    // For now, use the default from .env
    const defaultBranchId = process.env.WHATSAPP_DEFAULT_BRANCH_ID || 'branch_default';
    
    whatsappService.processInboundWebhook(body, defaultBranchId);
  } else {
    // Other webhook events (e.g., from different Meta products)
    res.sendStatus(404);
  }
};

module.exports = {
  verifyWebhook,
  handleInbound
};
