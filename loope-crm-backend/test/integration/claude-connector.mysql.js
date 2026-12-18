// Explicit integration run: node test/integration/claude-connector.mysql.js
// Restores the latest local backup into a disposable database, applies pending migrations, starts the API
// on a random loopback port and drives the full Claude connector flow over HTTP. crm_local is not modified.
const fs = require('node:fs');
const path = require('node:path');
const { randomBytes, createHash } = require('node:crypto');
const { spawnSync } = require('node:child_process');
const assert = require('node:assert/strict');

async function main() {
  const root = path.resolve(__dirname, '../..');
  const settings = JSON.parse(fs.readFileSync(path.join(root, '.local/local-test/settings.json'), 'utf8'));
  const { folder } = JSON.parse(fs.readFileSync(path.join(root, '.local/claude-connector-backup.json'), 'utf8'));
  const name = `crm_claude_connector_test_${randomBytes(8).toString('hex')}`;
  const base = `mysql://root:${settings.dbPassword}@127.0.0.1:3319/`;
  process.env.DATABASE_URL = base + name;
  process.env.JWT_SECRET = randomBytes(32).toString('hex');
  process.env.AUTOMATION_OUTBOUND_ENABLED = 'false';
  const { PrismaClient } = require('@prisma/client');
  const admin = new PrismaClient({ datasources: { db: { url: base + 'mysql' } } });
  let db; let server;
  try {
    await admin.$executeRawUnsafe(`CREATE DATABASE \`${name}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
    const restore = spawnSync(path.join(settings.mysqlBin, 'mysql.exe'), ['--no-defaults', '--host=127.0.0.1', '--port=3319', '--user=root', name],
      { env: { ...process.env, MYSQL_PWD: settings.dbPassword }, input: fs.readFileSync(path.join(folder, 'crm_local.sql')), windowsHide: true, maxBuffer: 1 << 28 });
    if (restore.status !== 0) throw new Error('Restore failed: ' + restore.stderr);
    const migrate = spawnSync(process.execPath, [require.resolve('prisma/build/index.js'), 'migrate', 'deploy'], { cwd: root, env: process.env, encoding: 'utf8', windowsHide: true });
    if (migrate.status !== 0) throw new Error('Migration failed: ' + migrate.stderr + migrate.stdout);
    console.log(migrate.stdout.split('\n').filter(l => /Applying/.test(l)).join('\n'));
    const drift = spawnSync(process.execPath, [require.resolve('prisma/build/index.js'), 'migrate', 'diff', '--from-schema-datasource', 'prisma/schema.prisma', '--to-schema-datamodel', 'prisma/schema.prisma', '--exit-code'], { cwd: root, env: process.env, encoding: 'utf8', windowsHide: true });
    assert.equal(drift.status, 0, 'schema drift after migration');
    db = new PrismaClient();

    // Test accounts (disposable database only).
    const bcrypt = require('bcryptjs');
    const branch = await db.branch.findFirst({ orderBy: { createdAt: 'asc' } });
    const password = `T-${randomBytes(9).toString('base64url')}`;
    const passwordHash = await bcrypt.hash(password, 10);
    const agent = await db.user.create({ data: { name: 'Connector Agent', email: `agent-${randomBytes(4).toString('hex')}@example.test`, passwordHash, role: 'AGENT', branchId: branch.id } });
    const boss = await db.user.create({ data: { name: 'Connector Super', email: `super-${randomBytes(4).toString('hex')}@example.test`, passwordHash, role: 'SUPER', branchId: branch.id } });
    const phone = `05${String(Date.now()).slice(-8)}`;
    const mine = await db.lead.create({ data: { company: 'Agent Own Lead', phone, normalizedPhone: phone, branchId: branch.id, assignedToId: agent.id, createdById: agent.id, status: 'FOLLOW_UP', nextFollowUpDate: new Date('2020-01-01T00:00:00Z'), followUpScheduledAt: new Date(), scheduleRevision: 1 } });

    // Start the API.
    require('../../src/socket').getIo = () => ({ emit() {}, to() { return { emit() {} }; } });
    const config = require('../../src/config');
    const app = require('../../src/app');
    server = await new Promise(resolve => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
    const origin = `http://127.0.0.1:${server.address().port}`;
    config.publicApiOrigin = origin;
    const callback = 'https://claude.ai/api/mcp/auth_callback';

    // 1. Unauthenticated MCP call points Claude at the metadata.
    const first = await fetch(`${origin}/mcp`, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' }, body: '{}' });
    assert.equal(first.status, 401);
    assert.match(first.headers.get('www-authenticate'), /resource_metadata="http:\/\/127\.0\.0\.1:\d+\/\.well-known\/oauth-protected-resource\/mcp"/);
    const pr = await (await fetch(`${origin}/.well-known/oauth-protected-resource/mcp`)).json();
    assert.equal(pr.resource, `${origin}/mcp`);
    const as = await (await fetch(`${origin}/.well-known/oauth-authorization-server`)).json();
    assert.deepEqual(as.code_challenge_methods_supported, ['S256']);

    // 2. Registration: foreign redirect refused, Claude's accepted.
    const badReg = await fetch(as.registration_endpoint, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ redirect_uris: ['https://evil.example/cb'] }) });
    assert.equal(badReg.status, 400);
    const reg = await (await fetch(as.registration_endpoint, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ client_name: 'Claude', redirect_uris: [callback] }) })).json();

    async function signIn(user, { decision = 'allow', pass = password } = {}) {
      const verifier = randomBytes(32).toString('base64url');
      const challenge = createHash('sha256').update(verifier).digest('base64url');
      const qs = new URLSearchParams({ response_type: 'code', client_id: reg.client_id, redirect_uri: callback, code_challenge: challenge, code_challenge_method: 'S256', state: 'st-1', scope: 'crm.read', resource: `${origin}/mcp` });
      const pageRes = await fetch(`${as.authorization_endpoint}?${qs}`);
      assert.equal(pageRes.status, 200);
      const html = await pageRes.text();
      assert.match(html, /read-only/); assert.match(html, /claude\.ai/);
      const signed = html.match(/name="request" value="([^"]+)"/)[1];
      const post = await fetch(`${origin}/oauth/authorize`, { method: 'POST', redirect: 'manual', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ request: signed, email: user.email, password: pass, decision }) });
      return { post, verifier };
    }
    const token = async (form) => fetch(as.token_endpoint, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(form) });

    // 3. Wrong password stays on the page; Cancel returns access_denied.
    assert.equal((await signIn(agent, { pass: 'wrong-password' })).post.status, 401);
    const denied = await signIn(agent, { decision: 'deny' });
    assert.equal(new URL(denied.post.headers.get('location')).searchParams.get('error'), 'access_denied');

    // 4. Successful sign-in and code exchange (PKCE); the code works once.
    const { post, verifier } = await signIn(agent);
    assert.equal(post.status, 302);
    const back = new URL(post.headers.get('location'));
    assert.equal(back.origin + back.pathname, callback); assert.equal(back.searchParams.get('state'), 'st-1'); assert.equal(back.searchParams.get('iss'), origin);
    const code = back.searchParams.get('code');
    assert.equal((await token({ grant_type: 'authorization_code', code, redirect_uri: callback, client_id: reg.client_id, code_verifier: 'x'.repeat(43) })).status, 400, 'wrong verifier');
    const pair = await (await token({ grant_type: 'authorization_code', code: (await signIn(agent)).post.headers.get('location').match(/code=([^&]+)/)[1], redirect_uri: callback, client_id: reg.client_id, code_verifier: 'wrong'.padEnd(43, 'y') })).json();
    assert.equal(pair.error, 'invalid_grant');
    const second = await signIn(agent);
    const code2 = new URL(second.post.headers.get('location')).searchParams.get('code');
    const tokens = await (await token({ grant_type: 'authorization_code', code: code2, redirect_uri: callback, client_id: reg.client_id, code_verifier: second.verifier })).json();
    assert.ok(tokens.access_token && tokens.refresh_token); assert.equal(tokens.scope, 'crm.read');
    assert.equal((await token({ grant_type: 'authorization_code', code: code2, redirect_uri: callback, client_id: reg.client_id, code_verifier: second.verifier })).status, 400, 'code reuse');
    void verifier; void code;

    // 5. MCP calls as the agent.
    let rpcId = 0;
    const rpc = async (accessToken, method, params = {}) => {
      const res = await fetch(`${origin}/mcp`, { method: 'POST', headers: { authorization: `Bearer ${accessToken}`, 'content-type': 'application/json', accept: 'application/json, text/event-stream', 'mcp-protocol-version': '2025-06-18' }, body: JSON.stringify({ jsonrpc: '2.0', id: ++rpcId, method, params }) });
      return { status: res.status, body: res.status === 200 ? await res.json() : await res.text() };
    };
    const init = await rpc(tokens.access_token, 'initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '1' } });
    assert.equal(init.status, 200); assert.equal(init.body.result.serverInfo.name, 'loope-crm');
    const list = await rpc(tokens.access_token, 'tools/list');
    const names = list.body.result.tools.map(t => t.name);
    assert.ok(names.includes('search_leads') && names.includes('list_due_followups') && names.includes('get_quote'));
    assert.ok(list.body.result.tools.every(t => t.annotations?.readOnlyHint === true), 'all tools read-only');
    const call = async (accessToken, name, args = {}) => {
      const r = await rpc(accessToken, 'tools/call', { name, arguments: args });
      const result = r.body.result;
      return { isError: !!result.isError, data: result.isError ? result.content[0].text : JSON.parse(result.content[0].text) };
    };
    const who = await call(tokens.access_token, 'whoami');
    assert.equal(who.data.email, agent.email); assert.equal(who.data.access, 'read-only');
    const agentLeads = await call(tokens.access_token, 'search_leads', { limit: 50 });
    assert.ok(agentLeads.data.leads.every(l => l.assignedTo === 'Connector Agent'), 'agent sees only own leads');
    assert.ok(agentLeads.data.leads.some(l => l.id === mine.id));
    const overdue = await call(tokens.access_token, 'list_due_followups', { when: 'overdue' });
    assert.ok(overdue.data.leads.some(l => l.id === mine.id));
    const foreign = await db.lead.findFirst({ where: { assignedToId: { not: agent.id } } });
    if (foreign) assert.equal((await call(tokens.access_token, 'get_lead', { lead_id: foreign.id })).isError, true, 'agent cannot read another agent’s lead');
    const dash = await call(tokens.access_token, 'dashboard_summary');
    assert.equal(dash.isError, false);
    // Unknown tool / writes do not exist.
    assert.equal((await rpc(tokens.access_token, 'tools/call', { name: 'delete_lead', arguments: {} })).body.result?.isError ?? true, true);

    // 6. Super user sees across the branch; quotes and orders work.
    const s = await signIn(boss);
    const sCode = new URL(s.post.headers.get('location')).searchParams.get('code');
    const superTokens = await (await token({ grant_type: 'authorization_code', code: sCode, redirect_uri: callback, client_id: reg.client_id, code_verifier: s.verifier })).json();
    const allLeads = await call(superTokens.access_token, 'search_leads', { limit: 50, branch: 'all' });
    assert.ok(allLeads.data.pagination.total >= agentLeads.data.pagination.total);
    for (const [tool, args] of [['list_quotes', {}], ['list_orders', {}], ['list_deals', {}], ['search_customers', {}], ['list_tasks', {}], ['list_pocs', {}], ['list_branches', {}]]) {
      const r = await call(superTokens.access_token, tool, args);
      assert.equal(r.isError, false, `${tool}: ${r.data}`);
    }
    const anyQuote = await db.quote.findFirst();
    if (anyQuote) assert.equal((await call(superTokens.access_token, 'get_quote', { quote_id: anyQuote.id })).isError, false);
    const anyOrder = await db.salesorder.findFirst();
    if (anyOrder) assert.equal((await call(superTokens.access_token, 'get_order', { order_id: anyOrder.id })).isError, false);

    // 7. Refresh rotates; reusing an old refresh token revokes the connection.
    const refreshed = await (await token({ grant_type: 'refresh_token', refresh_token: tokens.refresh_token, client_id: reg.client_id })).json();
    assert.ok(refreshed.access_token && refreshed.refresh_token !== tokens.refresh_token);
    assert.equal((await call(refreshed.access_token, 'whoami')).isError, false);
    const reuse = await (await token({ grant_type: 'refresh_token', refresh_token: tokens.refresh_token, client_id: reg.client_id })).json();
    assert.equal(reuse.error, 'invalid_grant');
    assert.equal((await rpc(refreshed.access_token, 'tools/list')).status, 401, 'theft detection revoked the connection');

    // 8. Settings API lists and revokes the user's own connection.
    const login = await (await fetch(`${origin}/api/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: boss.email, password }) })).json();
    const jwt = (login.data || login).token;
    const access = await (await fetch(`${origin}/api/claude-access`, { headers: { authorization: `Bearer ${jwt}` } })).json();
    const conns = (access.data || access).connections;
    assert.equal((access.data || access).connectorUrl, `${origin}/mcp`);
    assert.equal(conns.length, 1);
    assert.equal((await fetch(`${origin}/api/claude-access/${conns[0].id}`, { method: 'DELETE', headers: { authorization: `Bearer ${jwt}` } })).status, 200);
    assert.equal((await rpc(superTokens.access_token, 'tools/list')).status, 401, 'revoked in settings');

    // 9. Deactivated users lose access; unknown metadata hosts and tampered redirects are refused.
    const t = await signIn(agent);
    const tCode = new URL(t.post.headers.get('location')).searchParams.get('code');
    const tTokens = await (await token({ grant_type: 'authorization_code', code: tCode, redirect_uri: callback, client_id: reg.client_id, code_verifier: t.verifier })).json();
    await db.user.update({ where: { id: agent.id }, data: { isActive: false } });
    assert.equal((await rpc(tTokens.access_token, 'tools/list')).status, 401, 'inactive user');
    const evil = await fetch(`${as.authorization_endpoint}?${new URLSearchParams({ response_type: 'code', client_id: 'https://evil.example/client.json', redirect_uri: callback, code_challenge: 'a'.repeat(43), code_challenge_method: 'S256' })}`, { redirect: 'manual' });
    assert.equal(evil.status, 400);
    const tamper = await fetch(`${as.authorization_endpoint}?${new URLSearchParams({ response_type: 'code', client_id: reg.client_id, redirect_uri: 'http://localhost:9/callback', code_challenge: 'a'.repeat(43), code_challenge_method: 'S256' })}`, { redirect: 'manual' });
    assert.equal(tamper.status, 400, 'redirect not registered for this client is shown, not followed');

    console.log('Claude connector checks passed: discovery, registration, sign-in/deny, PKCE, single-use codes, read-only tools, agent scoping, refresh rotation and theft revocation, settings revoke, inactive users, client/redirect allowlists');
  } finally {
    if (server) await new Promise(resolve => server.close(resolve));
    if (db) await db.$disconnect();
    await admin.$executeRawUnsafe(`DROP DATABASE IF EXISTS \`${name}\``);
    await admin.$disconnect();
  }
}

main().then(() => process.exit(0)).catch(err => { console.error(err); process.exit(1); });
