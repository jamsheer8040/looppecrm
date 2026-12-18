const statuses = ['NEW', 'CONTACTED', 'QUALIFIED', 'FOLLOW_UP', 'LOST', 'ARCHIVED'];
const closed = status => ['LOST', 'ARCHIVED'].includes(status);
const fail = (message, statusCode = 400) => { throw { statusCode, message }; };
const dubaiDay = (now = new Date()) => new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Dubai', year: 'numeric', month: '2-digit', day: '2-digit'
}).format(now);
const dateKey = value => value ? new Date(value).toISOString().slice(0, 10) : null;

function scheduleDate(value, now = new Date()) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) fail('Use a follow-up date in YYYY-MM-DD format');
  const date = new Date(`${value}T00:00:00.000Z`);
  if (!Number.isFinite(date.getTime()) || dateKey(date) !== value) fail('Enter a valid follow-up date');
  if (value < dubaiDay(now)) fail('Follow-up dates must be today or later in Dubai');
  return date;
}

// All stage writers share these rules. Dates represent Dubai calendar days, not midnight appointments.
function lifecycleChange(lead, input, actorId, source = 'MANUAL', now = new Date()) {
  const status = input.status ?? lead.status ?? 'NEW';
  if (!statuses.includes(status)) fail('Invalid lead status');
  if (input.expectedRevision !== undefined && (!Number.isSafeInteger(input.expectedRevision) || input.expectedRevision !== lead.revision)) {
    fail('This lead changed. Refresh it before saving.', 409);
  }
  let reason = lead.closureReason || null;
  if (closed(status)) {
    reason = typeof input.closureReason === 'string' ? input.closureReason.trim() : (status === lead.status ? reason : null);
    if (!reason || reason.length > 5000) fail('A Lost or Archived reason is required (up to 5,000 characters)');
  } else {
    if (input.closureReason) fail('Closure reasons apply only to Lost or Archived leads');
    reason = null;
  }
  const previousDate = dateKey(lead.nextFollowUpDate);
  let nextDate = null;
  if (status === 'FOLLOW_UP') {
    const requested = input.nextFollowUpDate;
    // An unchanged, now-overdue schedule may remain while editing unrelated fields.
    if (requested === undefined || (requested === previousDate && lead.status === 'FOLLOW_UP')) {
      if (!previousDate) fail('Choose the next follow-up date');
      nextDate = lead.nextFollowUpDate;
    } else nextDate = scheduleDate(requested, now);
  } else if (input.nextFollowUpDate) fail('A follow-up date requires the Follow Up stage');
  const changedSchedule = dateKey(nextDate) !== previousDate;
  const changedStatus = status !== lead.status;
  // Order cancellation or later edits must not silently put a converted lead back into active work.
  if (lead.convertedAt && (changedStatus || changedSchedule || reason !== (lead.closureReason || null))) {
    fail('This lead was converted to a sales order. Its stage and follow-ups can no longer change.');
  }
  return {
    status,
    closureReason: reason,
    nextFollowUpDate: nextDate,
    followUpScheduledAt: nextDate ? (changedSchedule ? now : lead.followUpScheduledAt || now) : null,
    scheduleRevision: { increment: changedSchedule ? 1 : 0 },
    ...(changedStatus || changedSchedule || reason !== (lead.closureReason || null) ? {
      statusHistory: { create: { fromStatus: lead.status || null, toStatus: status, actorId, source,
        reason: reason || (changedSchedule ? (nextDate ? `Next follow-up: ${dateKey(nextDate)}` : 'Pending follow-up cleared') : null) } }
    } : {})
  };
}

function contactInput(input, now = new Date()) {
  const allowed = ['channel', 'occurredAt', 'notes', 'idempotencyKey', 'expectedScheduleRevision', 'nextFollowUpDate'];
  if (!input || typeof input !== 'object' || Array.isArray(input) || Object.keys(input).some(key => !allowed.includes(key))) fail('Invalid follow-up payload');
  if (!['CALL', 'WHATSAPP', 'MEETING', 'EMAIL'].includes(input.channel)) fail('Choose a contact channel');
  const notes = typeof input.notes === 'string' ? input.notes.trim() : '';
  if (!notes || notes.length > 5000) fail('Contact notes are required (up to 5,000 characters)');
  if (typeof input.occurredAt !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/.test(input.occurredAt)) fail('Use an actual contact time with a timezone');
  const occurredAt = new Date(input.occurredAt);
  if (!Number.isFinite(occurredAt.getTime()) || occurredAt > now || dateKey(occurredAt) < '2000-01-01') fail('Enter a valid contact time that is not in the future');
  // Reject JS date rollover such as February 30, independently of the offset.
  const day = input.occurredAt.slice(0, 10);
  if (dateKey(new Date(`${day}T00:00:00Z`)) !== day) fail('Enter a valid contact date');
  if (typeof input.idempotencyKey !== 'string' || !/^[a-zA-Z0-9_-]{16,80}$/.test(input.idempotencyKey)) fail('A valid follow-up request key is required');
  if (!Number.isSafeInteger(input.expectedScheduleRevision) || input.expectedScheduleRevision < 0) fail('Refresh the lead before logging this follow-up');
  // Temporal validation of the next date runs after checking for an idempotent replay.
  return { channel: input.channel, notes, occurredAt, idempotencyKey: input.idempotencyKey,
    expectedScheduleRevision: input.expectedScheduleRevision, nextFollowUpDate: input.nextFollowUpDate || null };
}
module.exports = { statuses, closed, dubaiDay, dateKey, scheduleDate, lifecycleChange, contactInput, fail };
