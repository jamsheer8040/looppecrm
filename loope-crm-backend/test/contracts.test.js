const { test } = require('node:test');
const assert = require('node:assert/strict');
const amc = require('../src/utils/amc');
const { contractPdf, statementPdf } = require('../src/utils/amcPdf');

test('Dates are validated as real calendar days', () => {
  assert.equal(amc.dateOnly('2026-12-01').toISOString(), '2026-12-01T00:00:00.000Z');
  assert.equal(amc.dateOnly('2026-02-30'), null);
  assert.equal(amc.dateOnly('01/12/2026'), null);
});

test('Preventive visits are spread evenly over the contract year', () => {
  assert.deepEqual(amc.ppmDates('2026-12-01', '2027-11-30', 4), ['2027-01-15', '2027-04-16', '2027-07-17', '2027-10-16']);
  assert.deepEqual(amc.ppmDates('2026-12-01', '2027-11-30', 0), []);
  assert.equal(amc.ppmDates('2026-12-01', '2027-11-30', 12).length, 12);
  const dates = amc.ppmDates('2026-01-01', '2026-12-31', 12);
  assert.ok(dates.every(d => d >= '2026-01-01' && d <= '2026-12-31'));
});

test('Renewal starts the day after the end and keeps the same length', () => {
  assert.deepEqual(amc.renewalPeriod('2026-12-01', '2027-11-30'), { startDate: '2027-12-01', endDate: '2028-11-29' });
});

test('Utilisation counts used and open calls against the allowance', () => {
  const now = new Date('2027-05-01T08:00:00Z');
  const u = amc.usageSummary({ callsAllowed: 6 }, { callsUsed: 3, callsOpen: 1, schedule: [
    { dueDate: '2027-01-15', doneAt: '2027-01-15' }, { dueDate: '2027-04-15', doneAt: null }, { dueDate: '2027-07-15', doneAt: null }] }, now);
  // Without their own limits, remote and onsite both follow the shared call limit.
  const shared = { unit: 'SHARED', allowed: 6, used: 3, callsUsed: 0, hoursUsed: 0, open: 1, remaining: 2, percent: 67 };
  assert.deepEqual(u, { callsAllowed: 6, callsUsed: 3, callsOpen: 1, callsBillable: 0, callsRemaining: 2, callsPercent: 67, limitPercent: 67, remote: shared, onsite: shared, ppmPlanned: 3, ppmDone: 1, ppmOverdue: 1, ppmUpcoming: 1 });
  // Separate remote and onsite limits, by calls or by hours.
  const split = amc.usageSummary({ callsAllowed: null, remoteCallUnit: 'CALLS', remoteCallsLimit: 10, onsiteCallUnit: 'HOURS', onsiteCallsLimit: 8 }, { remoteCallsUsed: 4, remoteOpen: 1, onsiteCallsUsed: 2, onsiteHoursUsed: 6 }, now);
  assert.deepEqual([split.remote.remaining, split.remote.percent], [5, 50]);
  assert.deepEqual([split.onsite.used, split.onsite.remaining, split.onsite.percent], [6, 2, 75]);
  assert.equal(split.limitPercent, 75);
  const free = amc.usageSummary({ callsAllowed: null }, { callsUsed: 9 });
  assert.deepEqual([free.callsRemaining, free.remote.unit, free.onsite.unit, free.limitPercent], [null, 'UNLIMITED', 'UNLIMITED', null]);
});

test('Status shows Expiring near the end and reminders pick the right step', () => {
  const now = new Date('2027-11-01T08:00:00Z');
  assert.equal(amc.displayStatus({ status: 'ACTIVE', endDate: '2027-11-30' }, 30, now), 'EXPIRING');
  assert.equal(amc.displayStatus({ status: 'ACTIVE', endDate: '2028-03-30' }, 30, now), 'ACTIVE');
  assert.equal(amc.displayStatus({ status: 'DRAFT', endDate: '2027-11-30' }, 30, now), 'DRAFT');
  assert.equal(amc.reminderDue(45, [60, 30, 7]), 60);
  assert.equal(amc.reminderDue(20, [60, 30, 7]), 30);
  assert.equal(amc.reminderDue(5, [60, 30, 7]), 7);
  assert.equal(amc.reminderDue(90, [60, 30, 7]), null);
});

test('Contract and statement PDFs render', async () => {
  const contract = { contractNumber: 'AMC-2026-0001', title: 'Maintenance', status: 'ACTIVE', coverage: 'COMPREHENSIVE', startDate: '2026-12-01', endDate: '2027-11-30',
    contractValue: 1000, billingPlan: 'YEARLY', callsAllowed: 4, ppmVisits: 2, customer: { name: 'Acme' }, assets: [{ description: 'Router', quantity: 1 }], schedule: [{ visitNo: 1, dueDate: '2027-03-01' }] };
  const usage = amc.usageSummary(contract, { callsUsed: 1 });
  const a = await contractPdf({ contract, usage });
  const b = await statementPdf({ contract, usage, calls: [{ ticketNumber: 'TKT-1', type: 'AMC_CALL', title: 'Down', status: 'CLOSED', createdAt: '2027-01-01', resolvedAt: '2027-01-02' }] });
  assert.equal(a.subarray(0, 4).toString(), '%PDF');
  assert.equal(b.subarray(0, 4).toString(), '%PDF');
});

// ─── Allowance rule on AMC calls (ticket service with a stubbed database) ────
const loadModule = require('./helpers/load-module');
const withMoney = require('./helpers/with-money');
function ticketWithCounts({ used, open }, perms = {}) {
  const db = new Proxy({
    amcusage: { count: async () => used },
    ticket: { count: async () => open }
  }, { get: (t, k) => t[k] || new Proxy({}, { get: () => async () => null }) });
  return loadModule('src/services/ticket.service.js', {
    '@prisma/client': { PrismaClient: class { constructor() { return withMoney(db); } } },
    './privilege.service': { getUserPermissions: async () => ({ effectivePermissions: { tickets: { view: true, create: true }, contracts: perms } }) }
  });
}

test('AMC services export the contract helpers', () => {
  const t = ticketWithCounts({ used: 0, open: 0 });
  assert.equal(typeof t.createPpmTicket, 'function');
  assert.equal(typeof t.recordUsage, 'function');
  const sc = t.slaConfig({ sla: { HIGH: { response: 240, resolution: 540 } }, businessHours: { days: [1], start: '09:00', end: '18:00' } },
    { sla: { HIGH: { response: 60, resolution: 120 } }, coverageHours: { days: [0, 1, 2, 3, 4, 5, 6], start: '00:00', end: '23:59' } }, 'HIGH');
  assert.deepEqual(sc.target, { response: 60, resolution: 120 });
  assert.equal(sc.hours.days.length, 7);
  const fallback = t.slaConfig({ sla: { LOW: { response: 1, resolution: 2 } }, businessHours: { days: [1], start: '09:00', end: '18:00' } }, { sla: { HIGH: {} } }, 'LOW');
  assert.deepEqual(fallback.target, { response: 1, resolution: 2 });
});

test('A new call goes over the limit of its own mode only', () => {
  const c = { callsAllowed: null, remoteCallUnit: 'CALLS', remoteCallsLimit: '5', onsiteCallUnit: 'HOURS', onsiteCallsLimit: '8' };
  assert.equal(amc.overAllowance(c, { remoteCallsUsed: 3, remoteOpen: 1 }, 'REMOTE'), null);
  assert.deepEqual(amc.overAllowance(c, { remoteCallsUsed: 4, remoteOpen: 1 }, 'REMOTE'), { mode: 'REMOTE', unit: 'CALLS', allowed: 5, used: 5, label: 'remote calls' });
  assert.equal(amc.overAllowance(c, { remoteCallsUsed: 9 }, 'ONSITE'), null);
  assert.equal(amc.overAllowance(c, { onsiteHoursUsed: 7.5, onsiteOpen: 3 }, 'ONSITE'), null);
  assert.equal(amc.overAllowance(c, { onsiteHoursUsed: 8 }, 'ONSITE').label, 'onsite hours');
  assert.equal(amc.overAllowance({ callsAllowed: 2 }, { callsUsed: 1, callsOpen: 1 }, 'ONSITE').unit, 'SHARED');
  assert.equal(amc.overAllowance({ callsAllowed: 0 }, {}, 'REMOTE').allowed, 0);
  assert.equal(amc.overAllowance({ callsAllowed: null, remoteCallUnit: 'CALLS', remoteCallsLimit: null }, { remoteCallsUsed: 50 }, 'REMOTE'), null);
});

test('Staff must choose billable or an override once the limit is used', async () => {
  let asked = 0;
  const db = new Proxy({ branch: { findMany: async () => [] } }, { get: (t, k) => t[k] || new Proxy({}, { get: () => async () => null }) });
  const { allowance } = loadModule('src/services/ticket.service.js', {
    '@prisma/client': { PrismaClient: class { constructor() { return withMoney(db); } } },
    './contract.service': { usageFor: async () => ({ onsiteCallsUsed: 2 }), rules: async () => { asked++; } }
  });
  const c = { id: 'k', callsAllowed: null, onsiteCallUnit: 'CALLS', onsiteCallsLimit: 2, extraCallRate: 150 };
  assert.deepEqual(await allowance(c, { callMode: 'REMOTE' }, {}), { billable: false, note: null });
  await assert.rejects(allowance(c, { callMode: 'ONSITE' }, {}), { statusCode: 409, message: /All 2 onsite calls.*AED 150\.00/ });
  assert.equal((await allowance(c, { callMode: 'ONSITE', overLimit: 'BILLABLE' }, {})).billable, true);
  assert.equal((await allowance(c, { callMode: 'ONSITE', overLimit: 'OVERRIDE' }, {})).billable, false);
  assert.equal(asked, 1);
});
