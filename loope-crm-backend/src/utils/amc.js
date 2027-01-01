// Pure helpers for AMC contracts: dates, preventive-visit schedule, utilisation and display status.
const DAY = 86400000;
const dateOnly = s => {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const d = new Date(`${s}T00:00:00Z`);
  return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== s ? null : d;
};
const key = d => new Date(d).toISOString().slice(0, 10);
const dubaiToday = (now = new Date()) => new Date(now.getTime() + 4 * 3600000).toISOString().slice(0, 10);
const daysBetween = (a, b) => Math.round((new Date(b).getTime() - new Date(a).getTime()) / DAY);

// Spreads `visits` preventive visits evenly over the contract period, each due mid-way through its slot.
function ppmDates(start, end, visits) {
  if (!visits) return [];
  const s = new Date(start).getTime();
  const days = daysBetween(start, end) + 1;
  const slot = days / visits;
  return Array.from({ length: visits }, (_, i) => key(s + Math.floor(slot * i + slot / 2) * DAY));
}

// Same length, starting the day after the current contract ends.
function renewalPeriod(start, end) {
  const length = daysBetween(start, end);
  const next = new Date(new Date(end).getTime() + DAY);
  return { startDate: key(next), endDate: key(next.getTime() + length * DAY) };
}

function modeUsage(unit = 'UNLIMITED', limitRaw = null, callsUsed = 0, hoursUsed = 0, openCount = 0, shared = null) {
  const hrs = Number(Number(hoursUsed || 0).toFixed(2));
  // Without its own limit, a mode uses the contract's shared call limit (older contracts), if there is one.
  if (unit === 'UNLIMITED' || limitRaw == null) {
    if (shared) return { unit: 'SHARED', allowed: shared.allowed, used: shared.used, callsUsed, hoursUsed: hrs, open: shared.open, remaining: shared.remaining, percent: shared.percent };
    unit = 'UNLIMITED';
  }
  if (unit === 'CALLS') {
    const allowed = Number(limitRaw);
    return {
      unit: 'CALLS',
      allowed,
      used: callsUsed,
      callsUsed,
      hoursUsed: hrs,
      open: openCount,
      remaining: Math.max(0, allowed - callsUsed - openCount),
      percent: allowed > 0 ? Math.min(100, Math.round((callsUsed + openCount) * 100 / allowed)) : null
    };
  }
  if (unit === 'HOURS') {
    const allowed = Number(limitRaw);
    return {
      unit: 'HOURS',
      allowed,
      used: hrs,
      callsUsed,
      hoursUsed: hrs,
      open: openCount,
      remaining: Math.max(0, Number((allowed - hrs).toFixed(2))),
      percent: allowed > 0 ? Math.min(100, Math.round(hrs * 100 / allowed)) : null
    };
  }
  return {
    unit: 'UNLIMITED',
    allowed: null,
    used: callsUsed,
    callsUsed,
    hoursUsed: hrs,
    open: openCount,
    remaining: null,
    percent: null
  };
}

// What the customer has used: calls are counted when resolved; open calls are shown separately.
function usageSummary(contract, { callsUsed = 0, callsOpen = 0, callsBillable = 0, remoteCallsUsed = 0, remoteHoursUsed = 0, remoteOpen = 0, onsiteCallsUsed = 0, onsiteHoursUsed = 0, onsiteOpen = 0, schedule = [] } = {}, now = new Date()) {
  const today = dubaiToday(now);
  const allowed = contract.callsAllowed;
  const ppmDone = schedule.filter(v => v.doneAt).length;
  const ppmOverdue = schedule.filter(v => !v.doneAt && key(v.dueDate) < today).length;
  const callsRemaining = allowed == null ? null : Math.max(0, allowed - callsUsed - callsOpen);
  const callsPercent = allowed ? Math.min(100, Math.round((callsUsed + callsOpen) * 100 / allowed)) : null;
  const shared = allowed == null ? null : { allowed, used: callsUsed, open: callsOpen, remaining: callsRemaining, percent: callsPercent };
  const remote = modeUsage(contract.remoteCallUnit || 'UNLIMITED', contract.remoteCallsLimit, remoteCallsUsed, remoteHoursUsed, remoteOpen, shared);
  const onsite = modeUsage(contract.onsiteCallUnit || 'UNLIMITED', contract.onsiteCallsLimit, onsiteCallsUsed, onsiteHoursUsed, onsiteOpen, shared);
  const percents = [remote.percent, onsite.percent].filter(v => v != null);
  return {
    callsAllowed: allowed, callsUsed, callsOpen, callsBillable, callsRemaining, callsPercent,
    limitPercent: percents.length ? Math.max(...percents) : null, // the limit closest to running out
    remote,
    onsite,
    ppmPlanned: schedule.length, ppmDone, ppmOverdue,
    ppmUpcoming: schedule.length - ppmDone - ppmOverdue
  };
}

// The limit that a new remote or onsite call would go over, or null when the call is still included.
function overAllowance(contract, usage, callMode) {
  const mode = callMode === 'ONSITE' ? 'ONSITE' : 'REMOTE';
  const m = usageSummary(contract, usage)[mode === 'ONSITE' ? 'onsite' : 'remote'];
  if (m.unit === 'UNLIMITED' || m.remaining > 0) return null;
  const label = m.unit === 'SHARED' ? 'calls' : `${mode.toLowerCase()} ${m.unit === 'HOURS' ? 'hours' : 'calls'}`;
  return { mode, unit: m.unit, allowed: m.allowed, used: m.unit === 'HOURS' ? m.used : m.used + m.open, label };
}

// ACTIVE contracts close to their end date show as EXPIRING (not stored).
function displayStatus(contract, expiringDays = 30, now = new Date()) {
  if (contract.status !== 'ACTIVE') return contract.status;
  const left = daysBetween(dubaiToday(now), key(contract.endDate));
  if (left < 0) return 'EXPIRED';
  return left <= expiringDays ? 'EXPIRING' : 'ACTIVE';
}

const daysLeft = (contract, now = new Date()) => daysBetween(dubaiToday(now), key(contract.endDate));

// The reminder due now: the smallest configured day count that the remaining days have reached.
function reminderDue(left, reminderDays) {
  const reached = reminderDays.filter(d => left <= d && left >= 0);
  return reached.length ? Math.min(...reached) : null;
}

module.exports = { dateOnly, key, dubaiToday, daysBetween, ppmDates, renewalPeriod, usageSummary, overAllowance, displayStatus, daysLeft, reminderDue };
