// Settings → Service: default SLA per priority, business hours, categories, auto-assignment and auto-close.
// AMC contracts (phase 2) will carry their own SLA and hours that override these defaults.
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const KEY = 'SERVICE_SETTINGS';
const RR_KEY = 'SERVICE_ROUND_ROBIN';
const fail = (message, statusCode = 400) => { throw { statusCode, message }; };

const TYPES = ['INSTALLATION', 'SUPPORT', 'AMC_CALL', 'PPM', 'SITE_VISIT', 'POC'];
const PRIORITIES = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];
// Types staff can raise by hand. Preventive maintenance tickets come from a contract's visit schedule.
const ACTIVE_TYPES = ['INSTALLATION', 'SUPPORT', 'AMC_CALL', 'SITE_VISIT', 'POC'];

const DEFAULTS = Object.freeze({
  // Minutes of business time. 1 business day = 9 hours (09:00–18:00).
  sla: {
    CRITICAL: { response: 60, resolution: 480, allHours: false },
    HIGH: { response: 240, resolution: 540, allHours: false },
    MEDIUM: { response: 480, resolution: 1620, allHours: false },
    LOW: { response: 540, resolution: 2700, allHours: false }
  },
  businessHours: { days: [1, 2, 3, 4, 5, 6], start: '09:00', end: '18:00' },
  warnPercent: 75,
  autoCloseDays: 7,
  pauseOnHold: true,
  defaultWarrantyMonths: 12,
  defaultPriority: { INSTALLATION: 'MEDIUM', SUPPORT: 'MEDIUM', AMC_CALL: 'HIGH', PPM: 'LOW', SITE_VISIT: 'MEDIUM', POC: 'LOW' },
  categories: { INSTALLATION: [], SUPPORT: ['Hardware', 'Software', 'Network'], AMC_CALL: [], PPM: [], SITE_VISIT: [], POC: [] },
  autoAssign: { INSTALLATION: [], SUPPORT: [], AMC_CALL: [], PPM: [], SITE_VISIT: [], POC: [] },
  // AMC contracts
  amc: { reminderDays: [60, 30, 7], expiringDays: 30, ppmLeadDays: 7, usageAlertPercent: 80 }
});

const clone = v => JSON.parse(JSON.stringify(v));

function merge(saved) {
  const base = clone(DEFAULTS);
  if (!saved || typeof saved !== 'object') return base;
  for (const p of PRIORITIES) if (saved.sla?.[p]) base.sla[p] = { ...base.sla[p], ...saved.sla[p] };
  if (saved.businessHours) base.businessHours = { ...base.businessHours, ...saved.businessHours };
  for (const k of ['warnPercent', 'autoCloseDays', 'pauseOnHold', 'defaultWarrantyMonths']) if (saved[k] !== undefined) base[k] = saved[k];
  for (const k of ['defaultPriority', 'categories', 'autoAssign']) for (const t of TYPES) if (saved[k]?.[t] !== undefined) base[k][t] = saved[k][t];
  if (saved.amc && typeof saved.amc === 'object') base.amc = { ...base.amc, ...saved.amc };
  return base;
}

async function getSettings() {
  const row = await prisma.settings.findUnique({ where: { key: KEY } });
  let saved = null; try { saved = row ? JSON.parse(row.value) : null; } catch { saved = null; }
  return merge(saved);
}

const int = (v, min, max, label) => { if (!Number.isInteger(v) || v < min || v > max) fail(`${label} must be a whole number from ${min} to ${max}`); return v; };

function validate(input) {
  if (!input || typeof input !== 'object') fail('Service settings are required');
  const out = merge(input);
  for (const p of PRIORITIES) {
    const s = out.sla[p];
    int(s.response, 1, 43200, `${p} response time (minutes)`);
    int(s.resolution, 1, 86400, `${p} resolution time (minutes)`);
    if (s.resolution < s.response) fail(`${p}: resolution time must not be shorter than response time`);
    s.allHours = !!s.allHours;
    out.sla[p] = { response: s.response, resolution: s.resolution, allHours: s.allHours };
  }
  const h = out.businessHours;
  if (!Array.isArray(h.days) || !h.days.length || h.days.some(d => !Number.isInteger(d) || d < 0 || d > 6)) fail('Choose at least one working day');
  h.days = [...new Set(h.days)].sort();
  const time = /^([01]\d|2[0-3]):[0-5]\d$/;
  if (!time.test(h.start) || !time.test(h.end) || h.start >= h.end) fail('Working hours need a start before the end (HH:MM)');
  out.businessHours = { days: h.days, start: h.start, end: h.end };
  int(out.warnPercent, 50, 95, 'SLA warning point (%)');
  int(out.autoCloseDays, 0, 60, 'Auto-close days');
  out.pauseOnHold = !!out.pauseOnHold;
  int(out.defaultWarrantyMonths, 0, 120, 'Default warranty (months)');
  for (const t of TYPES) {
    if (!PRIORITIES.includes(out.defaultPriority[t])) fail(`Choose a default priority for ${t}`);
    const cats = out.categories[t];
    if (!Array.isArray(cats) || cats.length > 50 || cats.some(c => typeof c !== 'string' || !c.trim() || c.length > 100)) fail(`Categories for ${t} must be up to 50 names of up to 100 characters`);
    out.categories[t] = [...new Set(cats.map(c => c.trim()))];
    const ids = out.autoAssign[t];
    if (!Array.isArray(ids) || ids.length > 50 || ids.some(id => typeof id !== 'string' || !id)) fail(`Auto-assign list for ${t} is invalid`);
    out.autoAssign[t] = [...new Set(ids)];
  }
  const a = out.amc;
  if (!Array.isArray(a.reminderDays) || a.reminderDays.length > 5 || a.reminderDays.some(d => !Number.isInteger(d) || d < 1 || d > 180)) fail('Renewal reminders must be up to 5 day counts from 1 to 180');
  out.amc = { reminderDays: [...new Set(a.reminderDays)].sort((x, y) => y - x), expiringDays: int(a.expiringDays, 1, 180, 'Expiring window (days)'),
    ppmLeadDays: int(a.ppmLeadDays, 0, 60, 'Create preventive visit tickets (days ahead)'), usageAlertPercent: int(a.usageAlertPercent, 50, 100, 'Usage alert (%)') };
  return out;
}

async function updateSettings(input) {
  const value = validate(input);
  const ids = [...new Set(Object.values(value.autoAssign).flat())];
  if (ids.length) {
    const found = await prisma.user.count({ where: { id: { in: ids }, isActive: true } });
    if (found !== ids.length) fail('Auto-assign lists may only contain active users');
  }
  await prisma.settings.upsert({ where: { key: KEY }, create: { key: KEY, value: JSON.stringify(value) }, update: { value: JSON.stringify(value) } });
  return value;
}

// Next user in a type's round-robin list who passes `eligible` (branch and permission checks).
async function nextRoundRobin(type, eligible) {
  const settings = await getSettings();
  const list = settings.autoAssign[type] || [];
  if (!list.length) return null;
  const row = await prisma.settings.findUnique({ where: { key: RR_KEY } });
  let pointers = {}; try { pointers = row ? JSON.parse(row.value) || {} : {}; } catch { pointers = {}; }
  const start = Number.isInteger(pointers[type]) ? pointers[type] : -1;
  for (let i = 1; i <= list.length; i++) {
    const index = (start + i) % list.length;
    if (await eligible(list[index])) {
      pointers[type] = index;
      await prisma.settings.upsert({ where: { key: RR_KEY }, create: { key: RR_KEY, value: JSON.stringify(pointers) }, update: { value: JSON.stringify(pointers) } });
      return list[index];
    }
  }
  return null;
}

module.exports = { getSettings, updateSettings, validate, nextRoundRobin, DEFAULTS, TYPES, ACTIVE_TYPES, PRIORITIES };
