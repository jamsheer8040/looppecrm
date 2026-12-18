// Public OAuth endpoints for the read-only Claude connector (mounted at the server root).
const express = require('express');
const oauth = require('../services/oauth.service');
const authService = require('../services/auth.service');

const router = express.Router();

// Small in-memory limiter: enough to slow password guessing and registration floods on one instance.
const buckets = new Map();
function limited(key, max, windowMs) {
  const now = Date.now();
  const bucket = buckets.get(key);
  if (!bucket || bucket.reset <= now) { buckets.set(key, { count: 1, reset: now + windowMs }); return false; }
  bucket.count += 1;
  if (buckets.size > 10000) for (const [k, v] of buckets) if (v.reset <= now) buckets.delete(k);
  return bucket.count > max;
}
const clientIp = req => req.ip || req.socket?.remoteAddress || 'unknown';

const noStore = res => res.set({ 'Cache-Control': 'no-store', Pragma: 'no-cache' });
function sendOAuthError(res, err) {
  noStore(res);
  if (!err.oauthError) { console.error('OAuth error:', err); return res.status(500).json({ error: 'server_error' }); }
  return res.status(err.statusCode || 400).json({ error: err.oauthError, error_description: err.message });
}

// Discovery
router.get(['/.well-known/oauth-protected-resource', '/.well-known/oauth-protected-resource/mcp'], (req, res) => {
  try { res.json(oauth.protectedResourceMetadata()); } catch (err) { sendOAuthError(res, err); }
});
router.get(['/.well-known/oauth-authorization-server', '/.well-known/openid-configuration'], (req, res) => {
  try { res.json(oauth.authorizationServerMetadata()); } catch (err) { sendOAuthError(res, err); }
});

// Dynamic client registration (Claude's redirect URIs only)
router.post('/oauth/register', async (req, res) => {
  if (limited(`register:${clientIp(req)}`, 20, 60 * 60 * 1000)) return res.status(429).json({ error: 'slow_down', error_description: 'Too many registrations' });
  try { res.status(201).json(await oauth.registerClient(req.body)); } catch (err) { sendOAuthError(res, err); }
});

// ---------- Sign-in and approval page ----------
const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

function page(res, { title, body, status = 200 }) {
  // The form posts to this server, which then redirects to Claude; browsers check that redirect against form-action.
  const formAction = ["'self'", 'https://claude.ai', 'http://localhost:*', 'http://127.0.0.1:*'].join(' ');
  res.status(status).set({
    'Content-Security-Policy': `default-src 'none'; style-src 'unsafe-inline'; form-action ${formAction}; frame-ancestors 'none'; base-uri 'none'`,
    'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer'
  });
  noStore(res);
  res.type('html').send(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(title)}</title>
<style>
body{margin:0;font-family:system-ui,-apple-system,"Segoe UI",sans-serif;background:#f6f7fb;color:#0f172a;display:flex;min-height:100vh;align-items:center;justify-content:center;padding:16px}
.card{background:#fff;border:1px solid #e2e8f0;border-radius:16px;box-shadow:0 10px 30px rgba(15,23,42,.06);max-width:420px;width:100%;padding:32px}
.logo{width:44px;height:44px;border-radius:12px;background:#4f46e5;color:#fff;font-weight:700;display:flex;align-items:center;justify-content:center;font-size:20px;margin-bottom:16px}
h1{font-size:20px;margin:0 0 6px}p{font-size:14px;color:#475569;line-height:1.5;margin:0 0 14px}
ul{font-size:13px;color:#334155;padding-left:18px;margin:0 0 18px;line-height:1.7}
label{display:block;font-size:13px;font-weight:600;margin:12px 0 6px}
input{width:100%;box-sizing:border-box;height:40px;border:1px solid #cbd5e1;border-radius:10px;padding:0 12px;font-size:14px}
input:focus{outline:none;border-color:#4f46e5;box-shadow:0 0 0 3px rgba(79,70,229,.15)}
.row{display:flex;gap:10px;margin-top:20px}
button{flex:1;height:42px;border-radius:10px;font-size:14px;font-weight:600;cursor:pointer;border:1px solid #cbd5e1;background:#fff;color:#0f172a}
button.primary{background:#4f46e5;border-color:#4f46e5;color:#fff}
.error{background:#fef2f2;border:1px solid #fecaca;color:#b91c1c;border-radius:10px;padding:10px 12px;font-size:13px;margin-bottom:12px}
.note{font-size:12px;color:#64748b;margin-top:16px}.warn{color:#b45309}
code{background:#f1f5f9;padding:1px 6px;border-radius:6px;font-size:12px}
</style></head><body><main class="card"><div class="logo">L</div>${body}</main></body></html>`);
}

function consentPage(res, request, { error = '', email = '', status = 200 } = {}) {
  const host = new URL(request.redirectUri).host;
  const loopback = !request.redirectUri.startsWith('https://');
  page(res, {
    title: 'Connect Claude to Loope CRM', status,
    body: `<h1>Connect ${escapeHtml(request.clientName)} to Loope CRM</h1>
<p>Sign in with your CRM account to allow <strong>read-only</strong> access. Claude will see only what your account can see.</p>
<ul><li>Read leads, follow-ups, deals, quotations, orders, tasks and POCs</li><li>Cannot create, change or delete anything</li><li>You can disconnect any time in CRM Settings</li></ul>
${error ? `<div class="error" role="alert">${escapeHtml(error)}</div>` : ''}
<form method="post" action="/oauth/authorize" autocomplete="on">
<input type="hidden" name="request" value="${escapeHtml(oauth.signRequest(request))}">
<label for="email">Email</label><input id="email" name="email" type="email" required autocomplete="username" value="${escapeHtml(email)}">
<label for="password">Password</label><input id="password" name="password" type="password" required autocomplete="current-password">
<div class="row"><button type="submit" name="decision" value="deny" formnovalidate>Cancel</button><button type="submit" name="decision" value="allow" class="primary">Allow read-only access</button></div>
</form>
<p class="note">After approval you return to <code>${escapeHtml(host)}</code>.${loopback ? ' <span class="warn">This is a local address on your own computer (Claude Code). Continue only if you started this connection yourself.</span>' : ''}</p>`
  });
}

function errorPage(res, message, status = 400) {
  page(res, { title: 'Cannot connect', status, body: `<h1>Cannot connect to Loope CRM</h1><div class="error" role="alert">${escapeHtml(message)}</div><p>Close this window and start the connection again from Claude.</p>` });
}

router.get('/oauth/authorize', async (req, res) => {
  try {
    consentPage(res, await oauth.validateAuthorizeRequest(req.query));
  } catch (err) {
    if (err.redirect) return res.redirect(302, oauth.redirectWith(err.redirect, { error: err.oauthError, error_description: err.message }));
    if (!err.oauthError) console.error('OAuth authorize error:', err);
    errorPage(res, err.oauthError ? err.message : 'Something went wrong. Try again later.', err.statusCode || 400);
  }
});

router.post('/oauth/authorize', async (req, res) => {
  let request;
  try { request = oauth.verifySignedRequest(req.body?.request); } catch (err) { return errorPage(res, err.message); }
  if (req.body?.decision !== 'allow') return res.redirect(302, oauth.redirectWith(request, { error: 'access_denied', error_description: 'The user declined access' }));
  const email = typeof req.body.email === 'string' ? req.body.email.trim() : '';
  const password = typeof req.body.password === 'string' ? req.body.password : '';
  if (limited(`login-ip:${clientIp(req)}`, 20, 15 * 60 * 1000) || limited(`login-email:${email.toLowerCase()}`, 8, 15 * 60 * 1000)) {
    return consentPage(res, request, { email, error: 'Too many sign-in attempts. Wait 15 minutes and try again.', status: 429 });
  }
  try {
    const { user } = await authService.login({ email, password });
    const code = await oauth.issueCode(request, user.id);
    return res.redirect(302, oauth.redirectWith(request, { code }));
  } catch (err) {
    if (err.message === 'Invalid credentials') return consentPage(res, request, { email, error: 'Incorrect email or password.', status: 401 });
    console.error('OAuth sign-in error:', err);
    return consentPage(res, request, { email, error: 'Sign-in failed. Try again.', status: 500 });
  }
});

// Token exchange and revocation (form-encoded per RFC 6749; JSON also accepted)
router.post('/oauth/token', async (req, res) => {
  if (limited(`token:${clientIp(req)}`, 120, 60 * 1000)) return res.status(429).json({ error: 'slow_down' });
  try { noStore(res).json(await oauth.exchangeToken(req.body)); } catch (err) { sendOAuthError(res, err); }
});

router.post('/oauth/revoke', async (req, res) => {
  try { await oauth.revokeToken(req.body?.token); noStore(res).status(200).end(); } catch (err) { sendOAuthError(res, err); }
});

module.exports = router;
