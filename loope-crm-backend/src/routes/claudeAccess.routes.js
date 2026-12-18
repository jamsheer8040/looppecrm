// Lets a signed-in CRM user see and revoke their own Claude connections.
const express = require('express');
const { authenticateAccount } = require('../middleware/auth.middleware');
const oauth = require('../services/oauth.service');
const config = require('../config');
const { success } = require('../utils/response');

const router = express.Router();
router.use(authenticateAccount);

router.get('/', async (req, res, next) => {
  try {
    return success(res, {
      connectorUrl: config.publicApiOrigin ? `${config.publicApiOrigin}/mcp` : null,
      connections: await oauth.listGrants(req.user.id)
    });
  } catch (err) { next(err); }
});

router.delete('/:id', async (req, res, next) => {
  try {
    await oauth.revokeGrant(req.params.id, req.user.id);
    return success(res, null, 'Claude connection removed');
  } catch (err) { next(err); }
});

module.exports = router;
