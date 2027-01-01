const { test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const loadModule = require('./helpers/load-module');
const withMoney = require('./helpers/with-money');

const JWT = 'test-secret-for-portal';
const config = { jwtSecret: JWT, clientUrl: 'http://crm.test' };
const dbClass = db => ({ PrismaClient: class { constructor() { return withMoney(db); } } });

function authModule(db, perms = { customers: { edit: true } }) {
  return loadModule('src/services/portalAuth.service.js', {
    '@prisma/client': dbClass(db), '../config': config,
    './privilege.service': { getUserPermissions: async () => ({ effectivePermissions: perms }) }
  });
}
const run = (mw, req) => new Promise(resolve => mw(req, {}, err => resolve(err)));

test('Portal and staff sessions cannot be swapped', async () => {
  const contact = { id: 'c1', customerId: 'cu1', isActive: true, passwordHash: 'x', tokenVersion: 3, customer: { id: 'cu1' } };
  const a = authModule({ portalcontact: { findUnique: async () => contact } });
  const portalToken = a.sessionFor(contact).token;
  const req = { headers: { authorization: `Bearer ${portalToken}` } };
  assert.equal(await run(a.authenticatePortal, req), undefined);
  assert.equal(req.portal.customerId, 'cu1');
  // A staff token (signed with the staff key, "id" claim) is refused by the portal.
  const staffToken = jwt.sign({ id: 'u1' }, JWT);
  assert.equal((await run(a.authenticatePortal, { headers: { authorization: `Bearer ${staffToken}` } })).statusCode, 401);
  // The portal token is not a valid staff token: different key, and no "id" claim.
  assert.throws(() => jwt.verify(portalToken, JWT));
  // A password change or deactivation (tokenVersion bump) ends existing sessions.
  contact.tokenVersion = 4;
  assert.equal((await run(a.authenticatePortal, { headers: { authorization: `Bearer ${portalToken}` } })).statusCode, 401);
});

test('Five wrong passwords lock the account', async () => {
  const c = { id: 'c1', email: 'a@x.test', isActive: true, passwordHash: await bcrypt.hash('Correct-pass-1', 4), failedLogins: 0, lockedUntil: null, tokenVersion: 0 };
  const a = authModule({ portalcontact: { findUnique: async () => c, update: async ({ data }) => Object.assign(c, data) } });
  for (let i = 0; i < 5; i++) await assert.rejects(a.login({ email: 'a@x.test', password: 'wrong' }, `ip${i}`), { statusCode: 401 });
  assert.ok(c.lockedUntil > new Date());
  await assert.rejects(a.login({ email: 'a@x.test', password: 'Correct-pass-1' }, 'ip9'), { statusCode: 429 });
  c.lockedUntil = null;
  const ok = await a.login({ email: 'A@X.test ', password: 'Correct-pass-1' }, 'ip10');
  assert.ok(ok.token);
  assert.equal(ok.contact.passwordHash, undefined);
});

test('Invite links expire, and passwords must be strong', async () => {
  const token = crypto.randomBytes(32).toString('hex');
  const c = { id: 'c1', isActive: true, passwordHash: null, inviteTokenHash: crypto.createHash('sha256').update(token).digest('hex'), inviteExpiresAt: new Date(Date.now() + 60000), tokenVersion: 0 };
  const a = authModule({ portalcontact: { findUnique: async ({ where }) => where.inviteTokenHash === c.inviteTokenHash ? c : null, update: async ({ data }) => Object.assign(c, data, { tokenVersion: 1 }) } });
  await assert.rejects(a.acceptInvite({ token, password: 'short1' }, 'i1'), { message: /at least 10/ });
  await assert.rejects(a.acceptInvite({ token, password: 'onlyletterslong' }, 'i2'), { message: /number/ });
  await assert.rejects(a.acceptInvite({ token: 'bad', password: 'Strong-pass-123' }, 'i3'), { message: /not valid/ });
  const s = await a.acceptInvite({ token, password: 'Strong-pass-123' }, 'i4');
  assert.ok(s.token); assert.equal(c.inviteTokenHash, null);
  c.inviteTokenHash = 'x'.repeat(64); c.inviteExpiresAt = new Date(Date.now() - 1000);
  await assert.rejects(a.acceptInvite({ token: 'x'.repeat(64).replace(/x/g, 'a'), password: 'Strong-pass-123' }, 'i5'), { message: /expired|not valid/ });
});

test('Only staff who can edit the customer manage portal contacts', async () => {
  const a = authModule({}, { customers: { edit: false } });
  await assert.rejects(a.listContacts('cu1', { id: 'u', role: 'AGENT' }), { statusCode: 403 });
  await assert.rejects(a.listContacts('cu1', { id: 'u', role: 'EXTERNAL_ENGINEER' }), { statusCode: 403 });
});

// ─── Portal data is limited to the contact's own customer ────────────────────
function portalModule(db, settings = { autoCloseDays: 7 }) {
  const base = new Proxy(db, { get: (t, k) => t[k] || new Proxy({}, { get: () => async () => null }) });
  return loadModule('src/services/portal.service.js', {
    '@prisma/client': dbClass(base),
    './ticket.service': { notify: async () => {}, managersFor: async () => [], slaConfig: () => ({}), canWorkTicket: async () => false, nextNumber: async () => 'TKT-1', extraRate: async c => `AED ${c.extraCallRate.toFixed(2)}` },
    './ticketSettings.service': { getSettings: async () => settings },
    './contract.service': { usageFor: async () => ({}) }
  });
}
const portal = { customerId: 'cu1', contact: { id: 'pc1', name: 'Riley' } };

test('A customer cannot open another customer\'s ticket or contract', async () => {
  let where;
  const p = portalModule({ ticket: { findFirst: async args => { where = args.where; return null; } }, amccontract: { findFirst: async args => { where = args.where; return null; } } });
  await assert.rejects(p.addComment(portal, 'other-ticket', { body: 'hi' }), { statusCode: 404 });
  assert.equal(where.customerId, 'cu1');
  await assert.rejects(p.getContract(portal, 'other-contract'), { statusCode: 404 });
  assert.equal(where.customerId, 'cu1');
  assert.deepEqual(where.status, { in: ['ACTIVE', 'EXPIRED', 'RENEWED'] });
});

test('Confirming needs a resolved ticket; reopening is allowed only for a while after closing', async () => {
  const t = { id: 't1', customerId: 'cu1', type: 'SUPPORT', status: 'IN_PROGRESS', branchId: 'b' };
  const p = portalModule({ ticket: { findFirst: async () => ({ ...t }) } });
  await assert.rejects(p.confirmTicket(portal, 't1', { rating: 5 }), { statusCode: 409 });
  t.status = 'RESOLVED';
  await assert.rejects(p.confirmTicket(portal, 't1', { rating: 9 }), { message: /1 to 5/ });
  t.status = 'CLOSED'; t.closedAt = new Date(Date.now() - 30 * 86400000);
  await assert.rejects(p.reopenTicket(portal, 't1', { reason: 'still broken' }), { message: /no longer be reopened/ });
});

test('Customers can only raise support requests or AMC calls', async () => {
  const p = portalModule({});
  await assert.rejects(p.createTicket(portal, { type: 'INSTALLATION', title: 'x', description: 'y' }), { message: /support or an AMC call/ });
  await assert.rejects(p.createTicket(portal, { type: 'SUPPORT', title: 'x', description: 'y', customerId: 'someone-else' }), { message: /Invalid request/ });
});

test('Portal calls follow the remote and onsite limits and record which was asked for', async () => {
  let saved;
  const contract = { id: 'k1', customerId: 'cu1', status: 'ACTIVE', startDate: '2020-01-01', endDate: '2099-12-31', branchId: 'b', callsAllowed: null, extraCallRate: 150,
    remoteCallUnit: 'CALLS', remoteCallsLimit: 3, onsiteCallUnit: 'UNLIMITED', onsiteCallsLimit: null };
  const db = { customer: { findUnique: async () => ({ id: 'cu1', name: 'Acme', branchId: 'b', accountManagerId: 'u1' }) }, amccontract: { findFirst: async () => contract }, user: { findUnique: async () => ({ isActive: true }) },
    ticket: { create: async ({ data }) => (saved = { id: 't1', ...data }) } };
  db.$transaction = async fn => fn(db);
  const p = loadModule('src/services/portal.service.js', {
    '@prisma/client': dbClass(db),
    './ticket.service': { notify: async () => {}, managersFor: async () => [], slaConfig: () => ({ target: { response: 60, resolution: 480 }, hours: { days: [0, 1, 2, 3, 4, 5, 6], start: '00:00', end: '23:59' } }), canWorkTicket: async () => false, nextNumber: async () => 'TKT-1', extraRate: async c => `AED ${c.extraCallRate.toFixed(2)}` },
    './ticketSettings.service': { getSettings: async () => ({ warnPercent: 80 }), nextRoundRobin: async () => null },
    './serviceRule.service': { evaluate: async ({ priority }) => ({ draft: { priority } }), record: async () => {} },
    './contract.service': { usageFor: async () => ({ remoteCallsUsed: 2, remoteOpen: 1 }) }
  });
  const call = { type: 'AMC_CALL', contractId: 'k1', title: 'x', description: 'y' };
  assert.equal((await p.createTicket(portal, { ...call, callMode: 'REMOTE' })).billable, true);
  assert.deepEqual([saved.callMode, saved.isBillable], ['REMOTE', true]);
  assert.match(saved.events.create[1].message, /3 included remote calls were used; billable at AED 150\.00/);
  assert.equal((await p.createTicket(portal, { ...call, callMode: 'ONSITE' })).billable, false);
  assert.equal(saved.callMode, 'ONSITE');
  await assert.rejects(p.createTicket(portal, { ...call, callMode: 'FAX' }), { message: /remote help or an onsite visit/ });
});
