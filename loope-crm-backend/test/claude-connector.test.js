const { test } = require('node:test');
const assert = require('node:assert/strict');
const loadModule = require('./helpers/load-module');

function service({ clients = {} } = {}) {
  const created = [];
  const db = {
    oauthclient: {
      findUnique: async ({ where }) => clients[where.id] || null,
      create: async ({ data }) => { created.push(data); return data; }
    }
  };
  const oauth = loadModule('src/services/oauth.service.js', {
    '@prisma/client': { PrismaClient: class { constructor() { return db; } } },
    '../config': { publicApiOrigin: 'https://crm.example.com', jwtSecret: 'x'.repeat(64), oauthMetadataHosts: ['claude.ai'] }
  });
  return { oauth, created };
}

test('Only Claude callback and loopback /callback redirects are accepted', () => {
  const { oauth } = service();
  for (const ok of ['https://claude.ai/api/mcp/auth_callback', 'http://localhost:3118/callback', 'http://127.0.0.1:50000/callback']) assert.ok(oauth.isAllowedRedirect(ok), ok);
  for (const bad of ['https://evil.example/api/mcp/auth_callback', 'https://claude.ai/other', 'http://localhost:3118/steal', 'http://192.168.1.5/callback', 'http://localhost/callback?x=1', 'javascript:alert(1)', 'https://claude.ai.evil.com/api/mcp/auth_callback']) {
    assert.ok(!oauth.isAllowedRedirect(bad), bad);
  }
  assert.ok(oauth.redirectMatches('http://localhost/callback', 'http://localhost:4567/callback'));
  assert.ok(!oauth.redirectMatches('http://localhost/callback', 'http://127.0.0.1:4567/callback'));
});

test('Dynamic registration rejects foreign redirects and confidential clients', async () => {
  const { oauth, created } = service();
  await assert.rejects(oauth.registerClient({ redirect_uris: ['https://evil.example/cb'] }), { oauthError: 'invalid_redirect_uri' });
  await assert.rejects(oauth.registerClient({ redirect_uris: ['https://claude.ai/api/mcp/auth_callback'], token_endpoint_auth_method: 'client_secret_basic' }), { oauthError: 'invalid_client_metadata' });
  const ok = await oauth.registerClient({ client_name: 'Claude', redirect_uris: ['https://claude.ai/api/mcp/auth_callback'] });
  assert.match(ok.client_id, /^dcr_[a-f0-9]{32}$/);
  assert.equal(created.length, 1);
});

test('Metadata-document clients are only fetched from allowed hosts', async () => {
  const { oauth } = service();
  for (const id of ['https://evil.example/client.json', 'http://claude.ai/client', 'https://claude.ai:8443/client', 'https://claude.ai/']) {
    await assert.rejects(oauth.resolveClient(id), { oauthError: 'invalid_client' }, id);
  }
});

test('Authorization requests require PKCE S256, read scope and a registered redirect', async () => {
  const client = { id: 'dcr_1', name: 'Claude', kind: 'DCR', redirectUris: ['https://claude.ai/api/mcp/auth_callback'] };
  const { oauth } = service({ clients: { dcr_1: client } });
  const base = { client_id: 'dcr_1', redirect_uri: 'https://claude.ai/api/mcp/auth_callback', response_type: 'code', code_challenge: 'a'.repeat(43), code_challenge_method: 'S256', state: 's1' };
  const ok = await oauth.validateAuthorizeRequest({ ...base, scope: 'crm.read offline_access', resource: 'https://crm.example.com/mcp' });
  assert.equal(ok.scope, 'crm.read');
  await assert.rejects(oauth.validateAuthorizeRequest({ ...base, redirect_uri: 'http://localhost:1/callback' }), err => err.oauthError === 'invalid_request' && !err.redirect);
  await assert.rejects(oauth.validateAuthorizeRequest({ ...base, code_challenge_method: 'plain' }), err => err.redirect && err.oauthError === 'invalid_request');
  await assert.rejects(oauth.validateAuthorizeRequest({ ...base, scope: 'crm.write' }), { oauthError: 'invalid_scope' });
  await assert.rejects(oauth.validateAuthorizeRequest({ ...base, resource: 'https://other.example/mcp' }), { oauthError: 'invalid_target' });
});

test('The signed sign-in form cannot be altered', () => {
  const { oauth } = service();
  const token = oauth.signRequest({ clientId: 'dcr_1', redirectUri: 'https://claude.ai/api/mcp/auth_callback', state: 's' });
  assert.equal(oauth.verifySignedRequest(token).clientId, 'dcr_1');
  const [payload, sig] = token.split('.');
  const forged = Buffer.from(JSON.stringify({ clientId: 'dcr_1', redirectUri: 'https://evil.example/cb', issuedAt: Date.now() })).toString('base64url');
  assert.throws(() => oauth.verifySignedRequest(`${forged}.${sig}`), { oauthError: 'invalid_request' });
  assert.throws(() => oauth.verifySignedRequest(`${payload}.x${sig.slice(1)}`), { oauthError: 'invalid_request' });
});

test('Discovery metadata advertises read scope, PKCE S256 and public clients only', () => {
  const { oauth } = service();
  const pr = oauth.protectedResourceMetadata();
  assert.equal(pr.resource, 'https://crm.example.com/mcp');
  assert.deepEqual(pr.authorization_servers, ['https://crm.example.com']);
  const as = oauth.authorizationServerMetadata();
  assert.deepEqual(as.code_challenge_methods_supported, ['S256']);
  assert.deepEqual(as.token_endpoint_auth_methods_supported, ['none']);
  assert.equal(as.client_id_metadata_document_supported, true);
});
