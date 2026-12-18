const { dubaiDay, dateKey, scheduleDate, fail } = require('./leadLifecycle');
function pocDates(input, now = new Date()) {
  const plannedStartDate = scheduleDate(input.plannedStartDate, now);
  const plannedEndDate = scheduleDate(input.plannedEndDate, now);
  if (plannedEndDate < plannedStartDate) fail('The planned end date must be on or after the planned start date');
  return { plannedStartDate, plannedEndDate };
}
function completion(input, now = new Date()) {
  const customerFeedback = typeof input.customerFeedback === 'string' ? input.customerFeedback.trim() : '';
  if (!customerFeedback || customerFeedback.length > 5000) fail('Customer feedback is required (up to 5,000 characters)');
  if (!Number.isInteger(input.closingProbability) || input.closingProbability < 0 || input.closingProbability > 100) fail('Enter a closing probability from 0 to 100');
  if (typeof input.closingDateUnspecified !== 'boolean') fail('Choose a closing date or mark it unspecified');
  if (input.closingDateUnspecified && input.expectedClosingDate) fail('Clear the closing date when it is unspecified');
  return { customerFeedback, closingProbability: input.closingProbability, closingDateUnspecified: input.closingDateUnspecified,
    expectedClosingDate: input.closingDateUnspecified ? null : scheduleDate(input.expectedClosingDate, now) };
}
function progress(poc, now = new Date()) {
  if (poc.status === 'COMPLETED' && poc.completedAt) now = new Date(poc.completedAt);
  const end = new Date(`${dateKey(poc.plannedEndDate)}T23:59:59.999+04:00`);
  const start = poc.startedAt ? new Date(poc.startedAt) : null;
  const percent = !start ? 0 : Math.max(0, Math.min(100, (now - start) / Math.max(1, end - start) * 100));
  return { percent: Math.round(percent), overdue: poc.status !== 'COMPLETED' && dateKey(poc.plannedEndDate) < dubaiDay(now) };
}
module.exports = { pocDates, completion, progress };
