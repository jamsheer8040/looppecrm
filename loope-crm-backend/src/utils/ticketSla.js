// Business-time arithmetic for ticket SLAs. Times are evaluated in Asia/Dubai (UTC+4, no daylight saving).
// hours = { days: [0..6] (0 = Sunday), start: 'HH:MM', end: 'HH:MM' }; allHours = count round the clock.
const OFFSET = 4 * 60 * 60000;
const DAY = 86400000;
const toMinutes = hhmm => { const [h, m] = String(hhmm).split(':').map(Number); return h * 60 + m; };

function windowFor(dayStartLocal, hours) {
  const weekday = new Date(dayStartLocal).getUTCDay();
  if (!hours.days.includes(weekday)) return null;
  return [dayStartLocal + toMinutes(hours.start) * 60000, dayStartLocal + toMinutes(hours.end) * 60000];
}

// Moves forward from `start` by `minutes` of working time.
function addBusinessMinutes(start, minutes, hours, allHours = false) {
  const from = new Date(start).getTime();
  if (allHours) return new Date(from + minutes * 60000);
  if (!hours?.days?.length) throw new Error('Business hours need at least one working day');
  let remaining = minutes * 60000;
  let local = from + OFFSET;
  for (let guard = 0; guard < 3700; guard++) {
    const dayStart = Math.floor(local / DAY) * DAY;
    const win = windowFor(dayStart, hours);
    if (win && local < win[1]) {
      const begin = Math.max(local, win[0]);
      if (begin + remaining <= win[1]) return new Date(begin + remaining - OFFSET);
      remaining -= win[1] - begin;
    }
    local = dayStart + DAY;
  }
  throw new Error('SLA target is too far in the future');
}

// Working time (minutes) between two instants, used to pause SLAs while a ticket is on hold.
function businessMinutesBetween(a, b, hours, allHours = false) {
  const from = new Date(a).getTime(), to = new Date(b).getTime();
  if (to <= from) return 0;
  if (allHours) return Math.round((to - from) / 60000);
  let total = 0;
  for (let day = Math.floor((from + OFFSET) / DAY) * DAY; day < to + OFFSET; day += DAY) {
    const win = windowFor(day, hours);
    if (!win) continue;
    const overlap = Math.min(win[1], to + OFFSET) - Math.max(win[0], from + OFFSET);
    if (overlap > 0) total += overlap;
  }
  return Math.round(total / 60000);
}

// Due dates for a ticket created (or re-prioritised) at `at`.
function slaDates(at, target, hours, warnPercent) {
  const all = !!target.allHours;
  return {
    responseDueAt: addBusinessMinutes(at, target.response, hours, all),
    resolutionDueAt: addBusinessMinutes(at, target.resolution, hours, all),
    resolutionWarnAt: addBusinessMinutes(at, Math.max(1, Math.floor(target.resolution * warnPercent / 100)), hours, all)
  };
}

const CLOSED_STATES = ['RESOLVED', 'CLOSED', 'CANCELLED'];

// SLA state shown in lists: BREACHED, AT_RISK, PAUSED, MET, ON_TRACK, or null when no SLA applies.
function slaState(t, now = new Date()) {
  if (!t.resolutionDueAt) return null;
  if (t.status === 'CANCELLED') return null;
  if (['RESOLVED', 'CLOSED'].includes(t.status)) return t.resolutionBreached ? 'BREACHED' : 'MET';
  if (t.resolutionBreached || new Date(t.resolutionDueAt) <= now || (!t.firstRespondedAt && t.responseBreached)) return 'BREACHED';
  if (t.status === 'ON_HOLD') return 'PAUSED';
  if (t.resolutionWarnAt && new Date(t.resolutionWarnAt) <= now) return 'AT_RISK';
  return 'ON_TRACK';
}

module.exports = { addBusinessMinutes, businessMinutesBetween, slaDates, slaState, CLOSED_STATES };
