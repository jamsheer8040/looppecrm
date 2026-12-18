const { test } = require('node:test');
const assert = require('node:assert/strict');
const { lifecycleChange, dubaiDay, scheduleDate, contactInput } = require('../src/utils/leadLifecycle');
const { inspectAttachment } = require('../src/utils/leadAttachment');
const now = new Date('2026-10-22T20:01:00Z');
const lead = { status: 'QUALIFIED', revision: 4, scheduleRevision: 1, nextFollowUpDate: null, closureReason: null };

test('Dubai midnight and calendar validation are independent of device timezone', () => {
  assert.equal(dubaiDay(new Date('2026-10-22T19:59:59Z')), '2026-10-22');
  assert.equal(dubaiDay(now), '2026-10-23');
  for (const day of ['2026-10-22', '2026-02-30', '2026-13-01', '23/10/2026', '', null]) assert.throws(() => scheduleDate(day, now), { statusCode: 400 });
  assert.equal(scheduleDate('2026-10-23', now).toISOString(), '2026-10-23T00:00:00.000Z');
});
test('Scheduling does not create a completed contact, and unchanged schedules keep their timestamp/version', () => {
  const result = lifecycleChange(lead, { status: 'FOLLOW_UP', nextFollowUpDate: '2026-10-23' }, 'actor', 'MANUAL', now);
  assert.equal(result.scheduleRevision.increment, 1);
  assert.equal(result.statusHistory.create.toStatus, 'FOLLOW_UP');
  assert.equal(result.followUps, undefined);
  const scheduled = { ...lead, status: 'FOLLOW_UP', nextFollowUpDate: result.nextFollowUpDate, followUpScheduledAt: now };
  const unchanged = lifecycleChange(scheduled, { nextFollowUpDate: '2026-10-23' }, 'actor', 'MANUAL', new Date('2026-10-25T00:00Z'));
  assert.equal(unchanged.followUpScheduledAt, now);
  assert.equal(unchanged.scheduleRevision.increment, 0);
  assert.equal(unchanged.statusHistory, undefined);
});
test('Lost/Archived require bounded reasons, clear pending dates, and reopening preserves closure history', () => {
  for (const status of ['LOST', 'ARCHIVED']) {
    for (const reason of ['', ' ', 'x'.repeat(5001)]) assert.throws(() => lifecycleChange(lead, { status, closureReason: reason }, 'actor'), { statusCode: 400 });
    const result = lifecycleChange({ ...lead, status: 'FOLLOW_UP', nextFollowUpDate: now }, { status, closureReason: '  No budget  ' }, 'actor');
    assert.equal(result.closureReason, 'No budget'); assert.equal(result.nextFollowUpDate, null);
    assert.equal(result.statusHistory.create.reason, 'No budget');
    const reopen = lifecycleChange({ ...lead, status, closureReason: 'No budget' }, { status: 'NEW' }, 'actor');
    assert.equal(reopen.closureReason, null); assert.equal(reopen.statusHistory.create.fromStatus, status);
  }
});
test('Backward active transitions are allowed; stale edits and missing schedules are rejected', () => {
  assert.equal(lifecycleChange(lead, { status: 'NEW' }, 'actor').status, 'NEW');
  assert.throws(() => lifecycleChange(lead, { expectedRevision: 3 }, 'actor'), { statusCode: 409 });
  assert.throws(() => lifecycleChange(lead, { status: 'FOLLOW_UP' }, 'actor'), { statusCode: 400 });
});
test('Actual contacts require a channel, nonfuture timestamp, bounded notes and a request key', () => {
  const valid = { channel: 'WHATSAPP', occurredAt: '2026-10-22T23:00:00+04:00', notes: '  Spoke with buyer  ', idempotencyKey: 'request_1234567890', expectedScheduleRevision: 0 };
  assert.equal(contactInput(valid, now).notes, 'Spoke with buyer');
  for (const patch of [{ channel: 'NOTE' }, { occurredAt: '2026-10-23T01:00:00+04:00' }, { occurredAt: '2026-02-30T01:00:00Z' }, { occurredAt: '2026-10-22T10:00' }, { notes: ' ' }, { notes: 'x'.repeat(5001) }, { idempotencyKey: 'short' }, { expectedScheduleRevision: '0' }, { actorId: 'spoof' }]) {
    assert.throws(() => contactInput({ ...valid, ...patch }, now), { statusCode: 400 });
  }
});
test('Private contact attachments enforce size, extension, MIME and signatures', () => {
  const file = { originalname: '../call.pdf', mimetype: 'application/pdf', buffer: Buffer.from('%PDF-1.7\nfixture') };
  assert.equal(inspectAttachment(file).attachmentName, 'call.pdf');
  for (const patch of [{ mimetype: 'image/png' }, { originalname: 'call.exe' }, { buffer: Buffer.from('not a PDF') }, { buffer: Buffer.alloc(10 * 1024 * 1024 + 1) }]) assert.throws(() => inspectAttachment({ ...file, ...patch }), { statusCode: 400 });
  for (const [originalname, mimetype, buffer] of [
    ['a.jpg', 'image/jpeg', Buffer.from([255,216,255,1])], ['a.png', 'image/png', Buffer.from([137,80,78,71,13,10,26,10])], ['a.webp', 'image/webp', Buffer.from('RIFF1234WEBPfixture')]
  ]) assert.equal(inspectAttachment({ originalname, mimetype, buffer }).attachmentMime, mimetype);
});
