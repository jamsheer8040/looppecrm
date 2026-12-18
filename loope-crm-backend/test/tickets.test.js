const { test } = require('node:test');
const assert = require('node:assert/strict');
const loadModule = require('./helpers/load-module');
const { addBusinessMinutes, businessMinutesBetween, slaDates, slaState } = require('../src/utils/ticketSla');

const hours = { days: [1, 2, 3, 4, 5, 6], start: '09:00', end: '18:00' }; // Mon–Sat, Dubai
const dubai = s => new Date(`${s}+04:00`);

test('SLA time counts only working hours in Dubai', () => {
  // Monday 2026-11-23 17:00 + 2 working hours → Tuesday 10:00
  assert.equal(addBusinessMinutes(dubai('2026-11-23T17:00:00'), 120, hours).toISOString(), dubai('2026-11-24T10:00:00').toISOString());
  // Raised before opening: starts at 09:00
  assert.equal(addBusinessMinutes(dubai('2026-11-24T07:30:00'), 60, hours).toISOString(), dubai('2026-11-24T10:00:00').toISOString());
  // Saturday 17:30 + 1h skips Sunday → Monday 09:30
  assert.equal(addBusinessMinutes(dubai('2026-11-28T17:30:00'), 60, hours).toISOString(), dubai('2026-11-30T09:30:00').toISOString());
  // Round-the-clock targets ignore working hours
  assert.equal(addBusinessMinutes(dubai('2026-11-29T23:00:00'), 60, hours, true).toISOString(), dubai('2026-11-30T00:00:00').toISOString());
});

test('Working minutes between two instants skip nights and Sundays', () => {
  assert.equal(businessMinutesBetween(dubai('2026-11-23T17:00:00'), dubai('2026-11-24T10:00:00'), hours), 120);
  assert.equal(businessMinutesBetween(dubai('2026-11-28T18:00:00'), dubai('2026-11-30T09:00:00'), hours), 0);
  assert.equal(businessMinutesBetween(dubai('2026-11-24T10:00:00'), dubai('2026-11-24T09:00:00'), hours), 0);
});

test('SLA dates include a warning point and the state follows the clock', () => {
  const at = dubai('2026-11-24T09:00:00');
  const due = slaDates(at, { response: 60, resolution: 480 }, hours, 75);
  assert.equal(due.responseDueAt.toISOString(), dubai('2026-11-24T10:00:00').toISOString());
  assert.equal(due.resolutionWarnAt.toISOString(), dubai('2026-11-24T15:00:00').toISOString());
  assert.equal(due.resolutionDueAt.toISOString(), dubai('2026-11-24T17:00:00').toISOString());
  const t = { status: 'IN_PROGRESS', firstRespondedAt: at, ...due };
  assert.equal(slaState(t, dubai('2026-11-24T12:00:00')), 'ON_TRACK');
  assert.equal(slaState(t, dubai('2026-11-24T16:00:00')), 'AT_RISK');
  assert.equal(slaState(t, dubai('2026-11-24T17:30:00')), 'BREACHED');
  assert.equal(slaState({ ...t, status: 'ON_HOLD' }, dubai('2026-11-24T16:00:00')), 'PAUSED');
  assert.equal(slaState({ ...t, status: 'RESOLVED' }, dubai('2026-11-25T10:00:00')), 'MET');
  assert.equal(slaState({ ...t, status: 'CANCELLED' }), null);
});

function settingsModule() {
  let row = null;
  const db = { settings: { findUnique: async () => row, upsert: async ({ create, update }) => { row = row ? { ...row, ...update } : create; return row; } },
    user: { count: async ({ where }) => where.id.in.filter(id => id.startsWith('u')).length } };
  return loadModule('src/services/ticketSettings.service.js', { '@prisma/client': { PrismaClient: class { constructor() { return db; } } } });
}

test('Service settings start from the agreed defaults and reject bad values', async () => {
  const s = settingsModule();
  const d = await s.getSettings();
  assert.deepEqual(d.sla.CRITICAL, { response: 60, resolution: 480, allHours: false });
  assert.deepEqual(d.businessHours, { days: [1, 2, 3, 4, 5, 6], start: '09:00', end: '18:00' });
  assert.throws(() => s.validate({ sla: { HIGH: { response: 600, resolution: 60 } } }), { message: /resolution time must not be shorter/ });
  assert.throws(() => s.validate({ businessHours: { days: [], start: '09:00', end: '18:00' } }), { message: /at least one working day/ });
  assert.throws(() => s.validate({ businessHours: { days: [1], start: '18:00', end: '09:00' } }), { message: /start before the end/ });
  assert.throws(() => s.validate({ warnPercent: 20 }), { message: /warning point/ });
  await assert.rejects(s.updateSettings({ autoAssign: { SUPPORT: ['x-missing'] } }), { message: /active users/ });
  const saved = await s.updateSettings({ sla: { CRITICAL: { response: 30, resolution: 240, allHours: true } }, categories: { SUPPORT: ['Printer', ' Printer ', 'CCTV'] } });
  assert.deepEqual(saved.categories.SUPPORT, ['Printer', 'CCTV']);
  assert.equal((await s.getSettings()).sla.CRITICAL.allHours, true);
});

test('Round-robin skips people who cannot take the ticket and remembers its place', async () => {
  const s = settingsModule();
  await s.updateSettings({ autoAssign: { SUPPORT: ['u1', 'u2', 'u3'] } });
  const eligible = async id => id !== 'u2';
  assert.equal(await s.nextRoundRobin('SUPPORT', eligible), 'u1');
  assert.equal(await s.nextRoundRobin('SUPPORT', eligible), 'u3');
  assert.equal(await s.nextRoundRobin('SUPPORT', eligible), 'u1');
  assert.equal(await s.nextRoundRobin('INSTALLATION', eligible), null);
});

function ticketModule(effective = {}) {
  const db = new Proxy({}, { get: () => new Proxy({}, { get: () => async () => null }) });
  return loadModule('src/services/ticket.service.js', {
    '@prisma/client': { PrismaClient: class { constructor() { return db; } } },
    './ticketSettings.service': settingsModule(),
    './privilege.service': { getUserPermissions: async () => ({ effectivePermissions: { tickets: effective } }) }
  });
}

test('Own scope: engineers see their work; sales also see accounts they own', () => {
  const t = ticketModule();
  assert.deepEqual(t.ownScope({ id: 'e1', role: 'ENGINEER' }), { OR: [{ assignedToId: 'e1' }, { createdById: 'e1' }] });
  const agent = t.ownScope({ id: 'a1', role: 'AGENT' }).OR;
  assert.ok(agent.some(c => c.customer?.accountManagerId === 'a1'));
  assert.ok(agent.some(c => c.lead?.assignedToId === 'a1'));
  assert.ok(agent.some(c => c.deal?.ownerId === 'a1'));
});

test('Permissions are enforced per action', async () => {
  const t = ticketModule({ view: true, edit: true, scope: 'OWN' });
  assert.equal((await t.rules({ id: 'x', role: 'AGENT' }, 'view')).view, true);
  await assert.rejects(t.rules({ id: 'x', role: 'AGENT' }, 'assign'), { statusCode: 403 });
  assert.equal((await t.rules({ id: 's', role: 'SUPER' }, 'configure')).configure, true);
});

test('Lifecycle allows only the agreed moves', () => {
  const { TRANSITIONS } = ticketModule();
  assert.deepEqual(TRANSITIONS.NEW, ['CANCELLED']);
  assert.ok(TRANSITIONS.IN_PROGRESS.includes('RESOLVED'));
  assert.ok(!TRANSITIONS.ASSIGNED.includes('RESOLVED'));
  assert.ok(!TRANSITIONS.ON_HOLD.includes('RESOLVED'));
  assert.deepEqual(TRANSITIONS.RESOLVED, ['CLOSED', 'REOPENED']);
  assert.deepEqual(TRANSITIONS.CANCELLED, []);
});

test('AMC calls need a contract; preventive visits come only from the schedule', async () => {
  const t = ticketModule({ view: true, create: true, scope: 'ALL' });
  await assert.rejects(t.createTicket({ type: 'AMC_CALL', title: 'x' }, { id: 'u', role: 'ADMIN' }), { message: /Select the AMC contract/ });
  await assert.rejects(t.createTicket({ type: 'PPM', title: 'x' }, { id: 'u', role: 'ADMIN' }), { message: /visit schedule/ });
  await assert.rejects(t.createTicket({ type: 'SUPPORT', title: 'x', hacked: true }, { id: 'u', role: 'ADMIN' }), { message: /Invalid ticket fields/ });
});
