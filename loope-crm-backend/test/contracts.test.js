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
  assert.deepEqual(u, { callsAllowed: 6, callsUsed: 3, callsOpen: 1, callsBillable: 0, callsRemaining: 2, callsPercent: 67, ppmPlanned: 3, ppmDone: 1, ppmOverdue: 1, ppmUpcoming: 1 });
  assert.equal(amc.usageSummary({ callsAllowed: null }, { callsUsed: 9 }).callsRemaining, null);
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
function ticketWithCounts({ used, open }, perms = {}) {
  const db = new Proxy({
    amcusage: { count: async () => used },
    ticket: { count: async () => open }
  }, { get: (t, k) => t[k] || new Proxy({}, { get: () => async () => null }) });
  return loadModule('src/services/ticket.service.js', {
    '@prisma/client': { PrismaClient: class { constructor() { return db; } } },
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
