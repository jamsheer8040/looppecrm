// Streamable HTTP endpoint for the read-only Claude connector. Stateless: each request gets a fresh server
// bound to the CRM user behind the bearer token.
const express = require('express');
const { StreamableHTTPServerTransport } = require('@modelcontextprotocol/sdk/server/streamableHttp.js');
const oauth = require('../services/oauth.service');
const privilegeService = require('../services/privilege.service');
const { createCrmServer } = require('../mcp/crmServer');

const router = express.Router();

function challenge(res, error) {
  let metadata;
  try { metadata = `${oauth.origin()}/.well-known/oauth-protected-resource/mcp`; } catch { return res.status(503).json({ error: 'Connector is not configured' }); }
  const parts = [`resource_metadata="${metadata}"`, `scope="${oauth.SCOPE}"`];
  if (error) parts.push(`error="${error}"`);
  return res.status(401).set('WWW-Authenticate', `Bearer ${parts.join(', ')}`).json({ error: error || 'unauthorized', error_description: 'Sign in to Loope CRM to use this connector' });
}

async function authenticate(req, res, next) {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) return challenge(res);
  try {
    const session = await oauth.authenticateAccessToken(header.slice(7).trim());
    if (!session) return challenge(res, 'invalid_token');
    req.mcpSession = session;
    next();
  } catch (err) { next(err); }
}

router.post('/mcp', authenticate, async (req, res) => {
  const { user } = req.mcpSession;
  let server;
  try {
    const { effectivePermissions } = await privilegeService.getUserPermissions(user.id);
    server = createCrmServer({ user, permissions: effectivePermissions });
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
    res.on('close', () => { transport.close(); server.close(); });
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  } catch (err) {
    console.error('MCP request failed:', err);
    if (!res.headersSent) res.status(500).json({ jsonrpc: '2.0', error: { code: -32603, message: 'Internal error' }, id: null });
  }
});

// Stateless server: no server-initiated stream or sessions to delete.
router.get('/mcp', authenticate, (req, res) => res.status(405).set('Allow', 'POST').json({ error: 'Use POST' }));
router.delete('/mcp', authenticate, (req, res) => res.status(405).set('Allow', 'POST').json({ error: 'Use POST' }));

module.exports = router;
