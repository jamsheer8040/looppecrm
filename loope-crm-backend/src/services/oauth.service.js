// OAuth 2.1 authorization server for the read-only Claude connector.
// Only Claude may connect: clients identify with a metadata document hosted on an allowed host
// (Claude's published identity) or register dynamically with Claude's callback / loopback redirects.
const { createHash, randomBytes, timingSafeEqual, createHmac } = require('node:crypto');
const { PrismaClient } = require('@prisma/client');
const config = require('../config');

const prisma = new PrismaClient();
const SCOPE = 'crm.read';
const CLAUDE_CALLBACK = 'https://claude.ai/api/mcp/auth_callback';
const ACCESS_TTL_MS = 60 * 60 * 1000;            // 1 hour
const REFRESH_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
const CODE_TTL_MS = 5 * 60 * 1000;               // 5 minutes
const FORM_TTL_MS = 15 * 60 * 1000;              // sign-in page must be submitted within 15 minutes
const METADATA_REFRESH_MS = 24 * 60 * 60 * 1000;

const oauthError = (error, description, statusCode = 400) => Object.assign(new Error(description), { oauthError: error, statusCode });
const sha256 = value => createHash('sha256').update(value).digest('hex');
const newSecret = () => randomBytes(32).toString('base64url');
const safeEqual = (a, b) => {
  const left = Buffer.from(String(a)); const right = Buffer.from(String(b));
  return left.length === right.length && timingSafeEqual(left, right);
};

function origin() {
  if (!config.publicApiOrigin) throw oauthError('server_error', 'PUBLIC_API_ORIGIN is not configured', 503);
  return config.publicApiOrigin;
}
const resourceUrl = () => `${origin()}/mcp`;

function protectedResourceMetadata() {
  return { resource: resourceUrl(), authorization_servers: [origin()], scopes_supported: [SCOPE], bearer_methods_supported: ['header'], resource_name: 'Loope CRM (read-only)' };
}

function authorizationServerMetadata() {
  const base = origin();
  return {
    issuer: base,
    authorization_endpoint: `${base}/oauth/authorize`,
    token_endpoint: `${base}/oauth/token`,
    registration_endpoint: `${base}/oauth/register`,
    revocation_endpoint: `${base}/oauth/revoke`,
    response_types_supported: ['code'],
    grant_types_supported: ['authorization_code', 'refresh_token'],
    code_challenge_methods_supported: ['S256'],
    token_endpoint_auth_methods_supported: ['none'],
    revocation_endpoint_auth_methods_supported: ['none'],
    scopes_supported: [SCOPE, 'offline_access'],
    client_id_metadata_document_supported: true
  };
}

// Redirects Claude actually uses: the hosted callback, and Claude Code's loopback on any port.
function isAllowedRedirect(uri) {
  if (uri === CLAUDE_CALLBACK) return true;
  let url;
  try { url = new URL(uri); } catch { return false; }
  return url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname) && url.pathname === '/callback' && !url.search && !url.hash && !url.username;
}
// Loopback redirects match regardless of port (RFC 8252 section 7.3).
function redirectMatches(registered, requested) {
  if (registered === requested) return true;
  try {
    const a = new URL(registered); const b = new URL(requested);
    return a.protocol === 'http:' && b.protocol === 'http:' && a.hostname === b.hostname && ['localhost', '127.0.0.1'].includes(a.hostname) && a.pathname === b.pathname && !b.search;
  } catch { return false; }
}

async function registerClient(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw oauthError('invalid_client_metadata', 'Expected a JSON client registration');
  const uris = body.redirect_uris;
  if (!Array.isArray(uris) || !uris.length || uris.length > 5 || !uris.every(u => typeof u === 'string' && isAllowedRedirect(u))) {
    throw oauthError('invalid_redirect_uri', 'Only Claude redirect URIs are accepted by this server');
  }
  if (body.token_endpoint_auth_method && body.token_endpoint_auth_method !== 'none') throw oauthError('invalid_client_metadata', 'Only public clients (token_endpoint_auth_method "none") are supported');
  const name = typeof body.client_name === 'string' && body.client_name.trim() ? body.client_name.trim().slice(0, 200) : 'Claude';
  const id = `dcr_${randomBytes(16).toString('hex')}`;
  await prisma.oauthclient.create({ data: { id, name, kind: 'DCR', redirectUris: uris } });
  return { client_id: id, client_name: name, redirect_uris: uris, token_endpoint_auth_method: 'none', grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'], client_id_issued_at: Math.floor(Date.now() / 1000) };
}

function isMetadataUrl(clientId) {
  try {
    const url = new URL(clientId);
    return url.protocol === 'https:' && !url.port && config.oauthMetadataHosts.includes(url.hostname.toLowerCase()) && url.pathname !== '/';
  } catch { return false; }
}

async function fetchClientMetadata(clientId) {
  const response = await fetch(clientId, { redirect: 'error', signal: AbortSignal.timeout(5000), headers: { accept: 'application/json' } });
  if (!response.ok) throw oauthError('invalid_client', 'The client metadata document could not be retrieved');
  const text = await response.text();
  if (text.length > 64 * 1024) throw oauthError('invalid_client', 'The client metadata document is too large');
  let doc;
  try { doc = JSON.parse(text); } catch { throw oauthError('invalid_client', 'The client metadata document is not JSON'); }
  if (doc.client_id !== clientId || !Array.isArray(doc.redirect_uris) || !doc.redirect_uris.length) throw oauthError('invalid_client', 'The client metadata document is invalid');
  return { name: typeof doc.client_name === 'string' ? doc.client_name.slice(0, 200) : 'Claude', redirectUris: doc.redirect_uris.filter(u => typeof u === 'string') };
}

async function resolveClient(clientId) {
  if (typeof clientId !== 'string' || !clientId || clientId.length > 255) throw oauthError('invalid_client', 'Unknown client');
  const existing = await prisma.oauthclient.findUnique({ where: { id: clientId } });
  if (existing && (existing.kind === 'DCR' || Date.now() - existing.fetchedAt.getTime() < METADATA_REFRESH_MS)) return existing;
  if (!isMetadataUrl(clientId)) throw oauthError('invalid_client', 'This client is not allowed to connect');
  const meta = await fetchClientMetadata(clientId);
  return prisma.oauthclient.upsert({
    where: { id: clientId },
    create: { id: clientId, name: meta.name, kind: 'CIMD', redirectUris: meta.redirectUris },
    update: { name: meta.name, redirectUris: meta.redirectUris, fetchedAt: new Date() }
  });
}

// Validates an authorization request. Errors before the redirect URI is trusted are shown, never redirected.
async function validateAuthorizeRequest(query) {
  const value = key => (typeof query[key] === 'string' ? query[key] : undefined);
  const client = await resolveClient(value('client_id'));
  const redirectUri = value('redirect_uri');
  const registered = Array.isArray(client.redirectUris) ? client.redirectUris : [];
  if (!redirectUri || !isAllowedRedirect(redirectUri) || !registered.some(uri => redirectMatches(uri, redirectUri))) {
    throw oauthError('invalid_request', 'The redirect address is not registered for this client');
  }
  const request = {
    clientId: client.id, clientName: client.name, redirectUri, state: value('state') || '',
    codeChallenge: value('code_challenge'), method: value('code_challenge_method'), responseType: value('response_type'),
    scope: value('scope') || SCOPE, resource: value('resource')
  };
  const redirectable = (error, description) => Object.assign(oauthError(error, description), { redirect: request });
  if (request.responseType !== 'code') throw redirectable('unsupported_response_type', 'Only the authorization code flow is supported');
  if (request.method !== 'S256' || !/^[A-Za-z0-9_-]{43,128}$/.test(request.codeChallenge || '')) throw redirectable('invalid_request', 'PKCE with S256 is required');
  const scopes = request.scope.split(/\s+/).filter(Boolean);
  if (!scopes.every(s => [SCOPE, 'offline_access'].includes(s))) throw redirectable('invalid_scope', 'Only read-only CRM access can be requested');
  if (request.resource && request.resource !== resourceUrl()) throw redirectable('invalid_target', 'Unknown resource');
  request.scope = SCOPE;
  return request;
}

// The sign-in form carries the validated request, signed so it cannot be altered or replayed later.
function signRequest(request) {
  const payload = Buffer.from(JSON.stringify({ ...request, issuedAt: Date.now() })).toString('base64url');
  return `${payload}.${createHmac('sha256', config.jwtSecret).update(`oauth-form:${payload}`).digest('base64url')}`;
}
function verifySignedRequest(token) {
  const [payload, signature] = String(token || '').split('.');
  const expected = payload ? createHmac('sha256', config.jwtSecret).update(`oauth-form:${payload}`).digest('base64url') : '';
  if (!payload || !signature || !safeEqual(signature, expected)) throw oauthError('invalid_request', 'This sign-in page is invalid. Start again from Claude.');
  const request = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
  if (Date.now() - request.issuedAt > FORM_TTL_MS) throw oauthError('invalid_request', 'This sign-in page expired. Start again from Claude.');
  return request;
}

function redirectWith(request, params) {
  const url = new URL(request.redirectUri);
  for (const [key, value] of Object.entries({ ...params, state: request.state || undefined, iss: origin() })) {
    if (value !== undefined && value !== '') url.searchParams.set(key, value);
  }
  return url.toString();
}

async function issueCode(request, userId) {
  const code = newSecret();
  await prisma.oauthcode.create({ data: { codeHash: sha256(code), clientId: request.clientId, userId, redirectUri: request.redirectUri, codeChallenge: request.codeChallenge, scope: request.scope, expiresAt: new Date(Date.now() + CODE_TTL_MS) } });
  return code;
}

async function issueTokens(tx, grantId) {
  const accessToken = newSecret(); const refreshToken = newSecret(); const now = Date.now();
  await tx.oauthtoken.createMany({ data: [
    { tokenHash: sha256(accessToken), grantId, type: 'ACCESS', expiresAt: new Date(now + ACCESS_TTL_MS) },
    { tokenHash: sha256(refreshToken), grantId, type: 'REFRESH', expiresAt: new Date(now + REFRESH_TTL_MS) }
  ] });
  return { access_token: accessToken, token_type: 'Bearer', expires_in: ACCESS_TTL_MS / 1000, refresh_token: refreshToken, scope: SCOPE };
}

async function exchangeToken(body) {
  const grantType = body?.grant_type;
  if (grantType === 'authorization_code') {
    const { code, redirect_uri: redirectUri, client_id: clientId, code_verifier: verifier } = body;
    if ([code, redirectUri, clientId, verifier].some(v => typeof v !== 'string' || !v)) throw oauthError('invalid_request', 'code, redirect_uri, client_id and code_verifier are required');
    return prisma.$transaction(async tx => {
      // Claim the code atomically so it can be used once only.
      const codeHash = sha256(code);
      const claimed = await tx.oauthcode.updateMany({ where: { codeHash, usedAt: null, expiresAt: { gt: new Date() } }, data: { usedAt: new Date() } });
      if (claimed.count !== 1) throw oauthError('invalid_grant', 'The authorization code is invalid, expired or already used');
      const saved = await tx.oauthcode.findUnique({ where: { codeHash } });
      const challenge = createHash('sha256').update(verifier).digest('base64url');
      if (saved.clientId !== clientId || saved.redirectUri !== redirectUri || !safeEqual(challenge, saved.codeChallenge)) {
        throw oauthError('invalid_grant', 'The authorization code does not match this request');
      }
      const user = await tx.user.findUnique({ where: { id: saved.userId }, select: { isActive: true } });
      if (!user?.isActive) throw oauthError('invalid_grant', 'The account is inactive');
      const grant = await tx.oauthgrant.create({ data: { userId: saved.userId, clientId, scope: saved.scope } });
      return issueTokens(tx, grant.id);
    });
  }
  if (grantType === 'refresh_token') {
    const { refresh_token: refreshToken, client_id: clientId } = body;
    if (typeof refreshToken !== 'string' || !refreshToken) throw oauthError('invalid_request', 'refresh_token is required');
    return prisma.$transaction(async tx => {
      const tokenHash = sha256(refreshToken);
      const saved = await tx.oauthtoken.findUnique({ where: { tokenHash }, include: { grant: { include: { user: { select: { isActive: true } } } } } });
      if (!saved || saved.type !== 'REFRESH') throw oauthError('invalid_grant', 'Unknown refresh token');
      if (clientId && clientId !== saved.grant.clientId) throw oauthError('invalid_grant', 'The refresh token belongs to another client');
      if (saved.usedAt) {
        // A rotated token was presented again: treat it as theft and end the whole connection.
        await prisma.oauthgrant.update({ where: { id: saved.grantId }, data: { revokedAt: new Date() } });
        throw oauthError('invalid_grant', 'This refresh token was already used; the connection has been revoked');
      }
      if (saved.expiresAt <= new Date() || saved.grant.revokedAt || !saved.grant.user.isActive) throw oauthError('invalid_grant', 'The connection has expired or was revoked');
      const claimed = await tx.oauthtoken.updateMany({ where: { tokenHash, usedAt: null }, data: { usedAt: new Date() } });
      if (claimed.count !== 1) throw oauthError('invalid_grant', 'This refresh token was already used');
      return issueTokens(tx, saved.grantId);
    });
  }
  throw oauthError('unsupported_grant_type', 'Use authorization_code or refresh_token');
}

async function revokeToken(token) {
  if (typeof token !== 'string' || !token) return;
  const saved = await prisma.oauthtoken.findUnique({ where: { tokenHash: sha256(token) } });
  if (saved) await prisma.oauthgrant.update({ where: { id: saved.grantId }, data: { revokedAt: new Date() } });
}

// Returns the CRM user (same shape as the normal session) for a valid access token, or null.
async function authenticateAccessToken(token) {
  if (typeof token !== 'string' || token.length < 20 || token.length > 200) return null;
  const saved = await prisma.oauthtoken.findUnique({
    where: { tokenHash: sha256(token) },
    include: { grant: { include: { user: { select: { id: true, email: true, name: true, role: true, branchId: true, isActive: true, allowedBranches: { select: { branchId: true } } } } } } }
  });
  if (!saved || saved.type !== 'ACCESS' || saved.expiresAt <= new Date() || saved.grant.revokedAt || !saved.grant.user.isActive) return null;
  const { grant } = saved;
  if (!grant.lastUsedAt || Date.now() - grant.lastUsedAt.getTime() > 5 * 60 * 1000) {
    prisma.oauthgrant.update({ where: { id: grant.id }, data: { lastUsedAt: new Date() } }).catch(() => {});
  }
  const { isActive, ...user } = grant.user;
  return { user, grantId: grant.id, scope: grant.scope };
}

async function listGrants(userId) {
  const grants = await prisma.oauthgrant.findMany({ where: { userId, revokedAt: null }, include: { client: { select: { name: true, kind: true } } }, orderBy: { createdAt: 'desc' } });
  return grants.map(g => ({ id: g.id, clientName: g.client.name, scope: g.scope, createdAt: g.createdAt, lastUsedAt: g.lastUsedAt }));
}

async function revokeGrant(id, userId) {
  const result = await prisma.oauthgrant.updateMany({ where: { id, userId, revokedAt: null }, data: { revokedAt: new Date() } });
  if (result.count !== 1) throw Object.assign(new Error('Connection not found'), { statusCode: 404 });
}

module.exports = {
  SCOPE, CLAUDE_CALLBACK, origin, resourceUrl, protectedResourceMetadata, authorizationServerMetadata,
  isAllowedRedirect, redirectMatches, registerClient, resolveClient, validateAuthorizeRequest,
  signRequest, verifySignedRequest, redirectWith, issueCode, exchangeToken, revokeToken,
  authenticateAccessToken, listGrants, revokeGrant, oauthError, sha256
};
