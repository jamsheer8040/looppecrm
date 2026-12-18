const { test } = require('node:test');
const assert = require('node:assert/strict');
const { completion, pocDates, progress } = require('../src/utils/pocLifecycle');
const now = new Date('2026-10-23T12:00:00Z');
test('POC planned dates use Dubai and require start before end', () => {
  assert.equal(pocDates({ plannedStartDate: '2026-10-23', plannedEndDate: '2026-10-24' }, now).plannedEndDate.toISOString().slice(0, 10), '2026-10-24');
  for (const input of [{ plannedStartDate: '2026-10-22', plannedEndDate: '2026-10-24' }, { plannedStartDate: '2026-10-25', plannedEndDate: '2026-10-24' }, { plannedStartDate: '2026-02-30', plannedEndDate: '2026-10-24' }]) assert.throws(() => pocDates(input, now), { statusCode: 400 });
});
test('POC completion requires feedback, 0–100 probability, and explicit unspecified/date choice', () => {
  const valid = { customerFeedback: '  Positive trial  ', closingProbability: 0, closingDateUnspecified: true };
  assert.equal(completion(valid, now).customerFeedback, 'Positive trial');
  assert.equal(completion(valid, now).expectedClosingDate, null);
  assert.equal(completion({ ...valid, closingDateUnspecified: false, expectedClosingDate: '2026-10-25' }, now).expectedClosingDate.toISOString().slice(0, 10), '2026-10-25');
  for (const patch of [{ customerFeedback: '' }, { customerFeedback: 'x'.repeat(5001) }, { closingProbability: -1 }, { closingProbability: 101 }, { closingProbability: '50' }, { closingDateUnspecified: undefined }, { expectedClosingDate: '2026-10-25' }, { closingDateUnspecified: false }, { closingDateUnspecified: false, expectedClosingDate: '2026-10-22' }]) assert.throws(() => completion({ ...valid, ...patch }, now), { statusCode: 400 });
});
test('Elapsed POC time waits for actual start, caps at 100, and freezes at actual completion', () => {
  const poc = { status: 'PLANNED', plannedEndDate: '2026-10-24' };
  assert.equal(progress(poc, now).percent, 0);
  const running = { ...poc, status: 'IN_PROGRESS', startedAt: '2026-10-23T20:00:00Z' };
  assert.equal(progress(running, new Date('2026-10-24T08:00:00Z')).percent, 50);
  assert.equal(progress(running, new Date('2026-10-25T20:00:00Z')).percent, 100);
  assert.equal(progress(running, new Date('2026-10-25T20:00:00Z')).overdue, true);
  const completed = { ...running, status: 'COMPLETED', completedAt: '2026-10-24T08:00:00Z' };
  assert.equal(progress(completed, new Date('2026-10-30')).percent, 50);
  assert.equal(progress(completed, new Date('2026-10-30')).overdue, false);
});
