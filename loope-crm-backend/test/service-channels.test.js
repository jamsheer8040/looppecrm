const { test } = require('node:test');
const assert = require('node:assert/strict');
const loadModule = require('./helpers/load-module');
const { matches, applyRules, validateRule } = require('../src/utils/serviceRules');

// ─── Rules ───────────────────────────────────────────────────────────────────
test('A rule matches only when every condition it sets matches', () => {
  const draft = { type: 'SUPPORT', source: 'EMAIL', priority: 'MEDIUM', category: null, customerId: 'c1', title: 'Server DOWN in office', description: '' };
  assert.equal(matches({}, draft), true);
  assert.equal(matches({ types: ['SUPPORT'], sources: ['EMAIL'] }, draft), true);
  assert.equal(matches({ types: ['AMC_CALL'] }, draft), false);
  assert.equal(matches({ keywords: ['down', 'outage'] }, draft), true);
  assert.equal(matches({ keywords: ['printer'] }, draft), false);
  assert.equal(matches({ customerIds: ['c2'] }, draft), false);
});

test('Rules raise priority and fill gaps, but never lower or replace a choice', () => {
  const rules = [
    { id: 'r1', name: 'Outages', isActive: true, conditions: { keywords: ['down'] }, actions: { priority: 'CRITICAL', category: 'Network', assignToId: 'u9', notifyUserIds: ['m1'] } },
    { id: 'r2', name: 'Lower', isActive: true, conditions: {}, actions: { priority: 'LOW', note: 'Checked by rules' } },
    { id: 'r3', name: 'Off', isActive: false, conditions: {}, actions: { priority: 'HIGH' } }
  ];
  const { draft, applied } = applyRules(rules, { title: 'Link down', priority: 'HIGH', category: 'Hardware', assignedToId: 'u1' });
  assert.equal(draft.priority, 'CRITICAL');
  assert.equal(draft.category, 'Hardware');
  assert.equal(draft.ruleAssignee, undefined);
  assert.deepEqual(draft.notify, ['m1']);
  assert.deepEqual(draft.notes, ['Checked by rules']);
  assert.deepEqual(applied.map(a => a.id), ['r1', 'r2']);
  const stop = applyRules([{ ...rules[0], stopProcessing: true }, rules[1]], { title: 'down', priority: 'LOW' });
  assert.deepEqual(stop.applied.map(a => a.id), ['r1']);
  assert.equal(stop.draft.ruleAssignee, 'u9');
});

test('Rules are validated', () => {
  assert.throws(() => validateRule({ name: '', actions: { priority: 'HIGH' } }), { message: /name/ });
  assert.throws(() => validateRule({ name: 'x', actions: {} }), { message: /at least one action/ });
  assert.throws(() => validateRule({ name: 'x', actions: { priority: 'URGENT' } }), { message: /priority/ });
  assert.throws(() => validateRule({ name: 'x', conditions: { keywords: ['a'] }, actions: { priority: 'HIGH' } }), { message: /Keywords/ });
  assert.deepEqual(validateRule({ name: ' VIP ', conditions: { customerIds: ['c1', 'c1'], types: [] }, actions: { priority: 'HIGH' } }).conditions, { customerIds: ['c1'] });
});

// ─── Email intake ────────────────────────────────────────────────────────────
function intake(db, extra = {}) {
  const store = { emails: [], created: [], appended: [] };
  const base = new Proxy({
    settings: { findUnique: async () => null, upsert: async () => ({}) },
    ticketemail: { findUnique: async ({ where }) => store.emails.find(e => e.messageId === where.messageId) || null, create: async ({ data }) => { store.emails.push(data); return data; }, findFirst: async () => null },
    portalcontact: { findUnique: async () => null }, customer: { findFirst: async () => null }, lead: { findFirst: async () => null },
    ticket: { findUnique: async () => null, update: async () => ({}) }, ticketcomment: { create: async ({ data }) => { store.appended.push(data); return data; } },
    ...db
  }, { get: (t, k) => t[k] || new Proxy({}, { get: () => async () => null }) });
  const m = loadModule('src/services/emailIntake.service.js', {
    '@prisma/client': { PrismaClient: class { constructor() { return base; } } },
    './ticket.service': { notify: async () => {}, rules: async () => ({}), ...extra.tickets },
    './ticketSettings.service': { getSettings: async () => ({}) }
  });
  m.createInboundTicket = undefined; // not used directly in these tests
  return { m, store };
}
const cfg = { mailbox: 'support@looppe.test', acceptUnknownSenders: false, branchId: 'b1' };
const mail = (over = {}) => ({ id: 'g1', internetMessageId: '<m1@x>', conversationId: 'conv1', subject: 'Printer jam', from: { emailAddress: { address: 'riley@acme.test', name: 'Riley' } }, receivedDateTime: '2026-11-25T08:00:00Z', body: { contentType: 'text', content: 'Help please' }, ...over });

test('Email text is cleaned and quoted history is dropped', () => {
  const { m } = intake({});
  assert.equal(m.plainText({ contentType: 'html', content: '<p>Hello&nbsp;team</p><br><div>Line 2</div><script>x()</script>' }), 'Hello team\n\nLine 2');
  assert.equal(m.stripQuoted('Still broken.\n\nOn Mon, 24 Nov 2026 Riley wrote:\n> old'), 'Still broken.');
  assert.equal(m.stripQuoted('Thanks\n-----Original Message-----\nFrom: x'), 'Thanks');
  assert.equal(m.ticketNumberIn('RE: [TKT-2026-0042] camera'), 'TKT-2026-0042');
  assert.equal(m.ticketNumberIn('no number'), null);
});

test('Own, automatic and duplicate emails are not turned into tickets', async () => {
  const { m, store } = intake({});
  assert.equal(await m.processMessage(mail({ from: { emailAddress: { address: 'support@looppe.test' } } }), cfg), 'IGNORED');
  assert.equal(await m.processMessage(mail({ internetMessageId: '<m2@x>', from: { emailAddress: { address: 'no-reply@vendor.test' } } }), cfg), 'IGNORED');
  assert.equal(await m.processMessage(mail({ internetMessageId: '<m2@x>' }), cfg), 'DUPLICATE');
  // Unknown sender while "accept unknown senders" is off.
  assert.equal(await m.processMessage(mail({ internetMessageId: '<m3@x>' }), cfg), 'IGNORED');
  assert.equal(store.emails.length, 3);
});

test('Replies in the same conversation are added to the ticket', async () => {
  const ticket = { id: 't1', ticketNumber: 'TKT-2026-0001', status: 'IN_PROGRESS', customerId: 'c1', contactEmail: 'riley@acme.test', assignedToId: 'u1', createdById: 'u2' };
  const { m, store } = intake({
    ticketemail: { findUnique: async () => null, create: async ({ data }) => (store.emails.push(data), data), findFirst: async () => ({ ticketId: 't1' }) },
    ticket: { findUnique: async () => ticket, update: async () => ({}) }
  });
  const out = await m.processMessage(mail({ body: { contentType: 'text', content: 'Still jammed.\nOn Mon Riley wrote:\n> Help please' } }), cfg);
  assert.equal(out, 'APPENDED');
  assert.equal(store.appended[0].body, 'Still jammed.');
  assert.equal(store.appended[0].channel, 'EMAIL');
  assert.equal(store.appended[0].isInternal, false);
});

test('Quoting another customer\'s ticket number does not add to that ticket', async () => {
  const ticket = { id: 't9', ticketNumber: 'TKT-2026-0009', status: 'IN_PROGRESS', customerId: 'c-other', contactEmail: 'boss@other.test' };
  const { m, store } = intake({ ticket: { findUnique: async ({ where }) => where.ticketNumber === 'TKT-2026-0009' ? ticket : null, update: async () => ({}) } });
  const out = await m.processMessage(mail({ internetMessageId: '<spoof@x>', conversationId: 'new', subject: 'RE: TKT-2026-0009 urgent' }), cfg);
  assert.equal(out, 'IGNORED'); // unknown sender, and not allowed onto t9
  assert.equal(store.appended.length, 0);
});

test('Mailbox check signs in to Microsoft and reports what it did', async () => {
  const calls = [];
  const fetchImpl = async (url, opts) => {
    calls.push(url);
    if (url.includes('login.microsoftonline.com')) return { ok: true, json: async () => ({ access_token: 'tok' }) };
    return { ok: true, json: async () => ({ value: [mail({ from: { emailAddress: { address: 'no-reply@x.test' } } })] }) };
  };
  const { m } = intake({ settings: { findUnique: async () => ({ value: JSON.stringify({ enabled: true, tenantId: 't', clientId: 'c', clientSecret: 's', mailbox: 'support@looppe.test', branchId: 'b1' }) }), upsert: async () => ({}) } });
  const r = await m.runIntake({ force: true, fetchImpl });
  assert.equal(r.IGNORED, 1);
  assert.ok(calls[1].includes('/users/support%40looppe.test/mailFolders/inbox/messages'));
  const bad = async () => ({ ok: false, status: 401, json: async () => ({ error: 'invalid_client', error_description: 'Bad secret\nTrace' }) });
  await assert.rejects(m.runIntake({ force: true, fetchImpl: bad }), { message: /Microsoft sign-in failed: Bad secret/ });
});

test('The client secret is never returned to the browser', () => {
  const { m } = intake({});
  const out = m.masked({ clientSecret: 'shh', mailbox: 'a@b.c' });
  assert.equal(out.clientSecret, undefined);
  assert.equal(out.hasSecret, true);
});

// ─── Reports ─────────────────────────────────────────────────────────────────
test('Service report figures', () => {
  const { build } = loadModule('src/services/serviceReport.service.js', { '@prisma/client': { PrismaClient: class {} }, './privilege.service': {} });
  const now = new Date('2026-11-30T12:00:00Z');
  const t = (o) => ({ type: 'SUPPORT', source: 'PHONE', priority: 'MEDIUM', category: null, createdAt: '2026-11-25T08:00:00Z', ...o });
  const created = [t({ firstRespondedAt: '2026-11-25T09:00:00Z', responseDueAt: '2026-11-25T10:00:00Z', customer: { name: 'Acme' }, serialNumber: 'S1' }),
    t({ type: 'AMC_CALL', firstRespondedAt: '2026-11-25T11:00:00Z', responseDueAt: '2026-11-25T10:00:00Z', responseBreached: true, customer: { name: 'Acme' }, serialNumber: 'S1' })];
  const resolved = [t({ resolvedAt: '2026-11-25T12:00:00Z', resolutionDueAt: '2026-11-26T08:00:00Z', csatRating: 5, assignedTo: { id: 'e1', name: 'Eng' } }),
    t({ resolvedAt: '2026-11-27T08:00:00Z', resolutionDueAt: '2026-11-26T08:00:00Z', resolutionBreached: true, csatRating: 3, assignedTo: { id: 'e1', name: 'Eng' } })];
  const open = [t({ createdAt: '2026-11-29T20:00:00Z', assignedTo: { id: 'e1', name: 'Eng' } }), t({ createdAt: '2026-11-10T08:00:00Z', resolutionDueAt: '2026-11-12T08:00:00Z' })];
  const visits = [{ checkInAt: '2026-11-25T09:00:00Z', checkOutAt: '2026-11-25T10:30:00Z', engineer: { id: 'e1', name: 'Eng' } }];
  const r = build({ created, resolved, open, visits, contracts: [], now });
  assert.equal(r.volume.created, 2);
  assert.equal(r.speed.avgFirstResponseMins, 120);
  assert.equal(r.sla.resolutionPercent, 50);
  assert.equal(r.sla.responsePercent, 50);
  assert.equal(r.sla.openBreached, 1);
  assert.deepEqual(r.backlog.map(b => b.count), [1, 0, 0, 1, 0]);
  const e = r.engineers.find(x => x.id === 'e1');
  assert.deepEqual([e.open, e.resolved, e.visits, e.hoursOnSite, e.avgRating], [1, 2, 1, 1.5, 4]);
  assert.deepEqual(r.repeats.customers, [{ key: 'Acme', count: 2 }]);
  assert.deepEqual(r.repeats.serials, [{ key: 'S1', count: 2 }]);
  assert.equal(r.csat.average, 4);
});

// ─── Claude connector ────────────────────────────────────────────────────────
test('Claude connector offers the read-only service tools', () => {
  const { createCrmServer } = require('../src/mcp/crmServer');
  const server = createCrmServer({ user: { id: 'u', role: 'SUPER' }, permissions: {} });
  const names = Object.keys(server._registeredTools || {});
  for (const n of ['search_tickets', 'get_ticket', 'ticket_sla_summary', 'contract_utilisation']) assert.ok(names.includes(n), n);
  for (const n of ['search_tickets', 'get_ticket', 'ticket_sla_summary', 'contract_utilisation']) assert.equal(server._registeredTools[n].annotations.readOnlyHint, true);
});
