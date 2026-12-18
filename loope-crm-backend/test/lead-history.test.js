const { test } = require('node:test');
const assert = require('node:assert/strict');
const { lifecycleChange } = require('../src/utils/leadLifecycle');

test('Rescheduling within Follow Up records the new date without creating a contact', () => {
  const change = lifecycleChange({ status: 'FOLLOW_UP', nextFollowUpDate: new Date('2026-10-24'), revision: 2 },
    { nextFollowUpDate: '2026-10-25' }, 'employee', 'MANUAL', new Date('2026-10-23'));
  assert.equal(change.statusHistory.create.fromStatus, 'FOLLOW_UP');
  assert.equal(change.statusHistory.create.reason, 'Next follow-up: 2026-10-25');
  assert.equal(change.followUps, undefined);
});

test('History groups an explicitly linked contact and keeps unlinked legacy stage events', async () => {
  const { leadHistory } = await import('../../loope-crm-frontend/utils/leadHistory.mjs');
  const actor = { id: 'a', name: 'Employee' }; const date = '2026-10-23T10:00:00Z';
  const result = leadHistory({ followUps: [{ id: 'c', channel: 'CALL', notes: 'Spoke', actor, occurredAt: date, createdAt: date, historyId: 's' }],
    statusHistory: [{ id: 's', fromStatus: 'FOLLOW_UP', toStatus: 'QUALIFIED', actor, createdAt: date },
      { id: 'old', fromStatus: 'NEW', toStatus: 'CONTACTED', actor, createdAt: date }] });
  assert.equal(result.length, 2);
  assert.equal(result.find(x => x.contact).detail, 'FOLLOW_UP → QUALIFIED');
  assert.ok(result.some(x => x.id === 'stage:old'));
});

test('Only exact legacy system duplicates are hidden; internal notes and uncertain timestamps survive', async () => {
  const { leadHistory } = await import('../../loope-crm-frontend/utils/leadHistory.mjs');
  const actor = { id: 'a' }; const date = '2026-10-23T10:00:00Z';
  const system = { id: 'a1', type: 'NOTE', title: 'Status Updated', description: 'Lead status changed from NEW to CONTACTED', user: actor, createdAt: date };
  const history = leadHistory({ statusHistory: [{ id: 's', fromStatus: 'NEW', toStatus: 'CONTACTED', actor, createdAt: date }],
    activities: [system, { ...system, id: 'a2', title: 'Internal note' }, { ...system, id: 'a3', createdAt: '2026-10-23T10:00:01Z' }] });
  assert.equal(history.length, 3);
  assert.ok(!history.some(x => x.id === 'activity:a1'));
  assert.ok(history.some(x => x.id === 'activity:a2'));
  assert.ok(history.some(x => x.id === 'activity:a3'));
});
