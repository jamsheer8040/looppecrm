// Service reports — phase 5. One call returns every section for a date range and the user's branch view.
// Who can see it: SUPER, anyone with Reports → view, or anyone who can assign tickets (dispatchers / managers).
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const { branchFilter, resolveActiveBranchId } = require('../utils/branchScope');
const { loadMoney } = require('../utils/branchCurrency');
const { getUserPermissions } = require('./privilege.service');
const amc = require('../utils/amc');

const fail = (message, statusCode = 400) => { throw { statusCode, message }; };
const OPEN = ['NEW', 'ASSIGNED', 'SCHEDULED', 'IN_PROGRESS', 'ON_HOLD', 'REOPENED'];
const minutes = (a, b) => (new Date(b) - new Date(a)) / 60000;
const avg = list => list.length ? Math.round(list.reduce((s, v) => s + v, 0) / list.length) : null;
const median = list => { if (!list.length) return null; const s = [...list].sort((x, y) => x - y); const m = Math.floor(s.length / 2); return Math.round(s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2); };
const countBy = (items, key) => Object.entries(items.reduce((m, i) => { const k = (typeof key === 'function' ? key(i) : i[key]) ?? 'None'; m[k] = (m[k] || 0) + 1; return m; }, {})).map(([k, v]) => ({ key: k, count: v })).sort((a, b) => b.count - a.count);

async function access(user) {
  if (user.role === 'SUPER') return;
  if (user.role === 'EXTERNAL_ENGINEER') fail('Not allowed', 403);
  const p = (await getUserPermissions(user.id)).effectivePermissions;
  if (!p.reports?.view && !p.tickets?.assign) fail('Report permission required', 403);
}

function range(query) {
  const to = query.to ? new Date(query.to) : new Date();
  const from = query.from ? new Date(query.from) : new Date(to.getTime() - 30 * 86400000);
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || to <= from || to - from > 400 * 86400000) fail('Choose a date range of up to 400 days');
  return { from, to };
}

// Pure: builds every section from rows already loaded (kept separate so it can be tested without a database).
// total: adds up amounts of rows that may belong to different branches (utils/branchCurrency)
function build({ created, resolved, open, visits, contracts, now = new Date(), total = (rows, pick) => rows.reduce((s, r) => s + pick(r), 0) }) {
  const respond = created.filter(t => t.firstRespondedAt).map(t => minutes(t.createdAt, t.firstRespondedAt));
  const resolve = resolved.map(t => minutes(t.createdAt, t.resolvedAt));
  const withSla = resolved.filter(t => t.resolutionDueAt);
  const responseTracked = created.filter(t => t.responseDueAt && (t.firstRespondedAt || t.responseBreached));
  const rated = resolved.filter(t => t.csatRating != null);
  const ageDays = t => (now - new Date(t.createdAt)) / 86400000;
  const buckets = [['Under 1 day', 0, 1], ['1–3 days', 1, 3], ['3–7 days', 3, 7], ['7–30 days', 7, 30], ['Over 30 days', 30, Infinity]];

  // Engineers: open work now, and what they finished in the period.
  const engineers = new Map();
  const eng = (id, name) => { if (!engineers.has(id)) engineers.set(id, { id, name, open: 0, resolved: 0, visits: 0, minutesOnSite: 0, ratings: [] }); return engineers.get(id); };
  for (const t of open) if (t.assignedTo) eng(t.assignedTo.id, t.assignedTo.name).open++;
  for (const t of resolved) if (t.assignedTo) { const e = eng(t.assignedTo.id, t.assignedTo.name); e.resolved++; if (t.csatRating != null) e.ratings.push(t.csatRating); }
  for (const v of visits) { const e = eng(v.engineer.id, `${v.engineer.name}${v.engineer.companyName ? ` (${v.engineer.companyName})` : ''}`); e.visits++; if (v.checkInAt && v.checkOutAt) e.minutesOnSite += Math.max(0, minutes(v.checkInAt, v.checkOutAt)); }

  // Repeat faults: the same customer or serial number with two or more tickets in the period.
  const repeatCustomers = countBy(created.filter(t => t.customer), t => t.customer.name).filter(r => r.count >= 2).slice(0, 15);
  const repeatSerials = countBy(created.filter(t => t.serialNumber || t.contractAsset?.serialNumber), t => t.contractAsset?.serialNumber || t.serialNumber).filter(r => r.count >= 2).slice(0, 15);

  const today = amc.dubaiToday(now);
  const contractRows = contracts.map(c => {
    const usage = amc.usageSummary(c, { ...c._usage, schedule: c.schedule });
    return { id: c.id, branchId: c.branchId, contractNumber: c.contractNumber, customer: c.customer?.name, status: amc.displayStatus(c, 30, now), endDate: c.endDate,
      callsAllowed: c.callsAllowed, callsUsed: usage.callsUsed, callsOpen: usage.callsOpen, callsBillable: usage.callsBillable, remote: usage.remote, onsite: usage.onsite, callsPercent: usage.limitPercent, ppmPlanned: usage.ppmPlanned, ppmDone: usage.ppmDone, ppmOverdue: usage.ppmOverdue, value: Number(c.contractValue) };
  });
  const ended = contracts.filter(c => amc.key(c.endDate) < today && ['EXPIRED', 'RENEWED'].includes(c.status));

  return {
    volume: { created: created.length, resolved: resolved.length, open: open.length,
      byType: countBy(created, 'type'), bySource: countBy(created, 'source'), byCategory: countBy(created, 'category'), byPriority: countBy(created, 'priority') },
    speed: { avgFirstResponseMins: avg(respond), medianFirstResponseMins: median(respond), avgResolutionMins: avg(resolve), medianResolutionMins: median(resolve) },
    sla: { resolutionMet: withSla.filter(t => !t.resolutionBreached).length, resolutionTracked: withSla.length,
      resolutionPercent: withSla.length ? Math.round(withSla.filter(t => !t.resolutionBreached).length * 100 / withSla.length) : null,
      responseMet: responseTracked.filter(t => !t.responseBreached).length, responseTracked: responseTracked.length,
      responsePercent: responseTracked.length ? Math.round(responseTracked.filter(t => !t.responseBreached).length * 100 / responseTracked.length) : null,
      openBreached: open.filter(t => t.resolutionBreached || (t.resolutionDueAt && new Date(t.resolutionDueAt) < now)).length },
    backlog: buckets.map(([label, lo, hi]) => ({ label, count: open.filter(t => ageDays(t) >= lo && ageDays(t) < hi).length })),
    engineers: [...engineers.values()].map(e => ({ ...e, hoursOnSite: Math.round(e.minutesOnSite / 6) / 10, avgRating: e.ratings.length ? Math.round(e.ratings.reduce((s, r) => s + r, 0) * 10 / e.ratings.length) / 10 : null, ratings: undefined, minutesOnSite: undefined }))
      .sort((a, b) => b.open + b.resolved - (a.open + a.resolved)),
    repeats: { customers: repeatCustomers, serials: repeatSerials },
    csat: { count: rated.length, average: rated.length ? Math.round(rated.reduce((s, t) => s + t.csatRating, 0) * 10 / rated.length) / 10 : null,
      distribution: [5, 4, 3, 2, 1].map(r => ({ rating: r, count: rated.filter(t => t.csatRating === r).length })) },
    contracts: { active: contractRows.filter(c => ['ACTIVE', 'EXPIRING'].includes(c.status)).length, expiring: contractRows.filter(c => c.status === 'EXPIRING').length,
      overduePpm: contractRows.reduce((s, c) => s + c.ppmOverdue, 0), activeValue: total(contractRows.filter(c => ['ACTIVE', 'EXPIRING'].includes(c.status)), c => c.value),
      renewalRate: ended.length ? Math.round(ended.filter(c => c.status === 'RENEWED').length * 100 / ended.length) : null, ended: ended.length,
      rows: contractRows.filter(c => ['ACTIVE', 'EXPIRING'].includes(c.status)).sort((a, b) => (b.callsPercent ?? -1) - (a.callsPercent ?? -1)) }
  };
}

async function report(query, user, req) {
  await access(user);
  const { from, to } = range(query);
  const branch = branchFilter(user, req);
  const view = (await loadMoney(prisma)).view(resolveActiveBranchId(user, req)); // all branches: in the company currency
  const pick = { id: true, type: true, source: true, category: true, priority: true, status: true, createdAt: true, firstRespondedAt: true, resolvedAt: true, responseDueAt: true, resolutionDueAt: true,
    responseBreached: true, resolutionBreached: true, csatRating: true, serialNumber: true, assignedTo: { select: { id: true, name: true } }, customer: { select: { name: true } }, contractAsset: { select: { serialNumber: true } } };
  const [created, resolved, open, visits, contracts] = await Promise.all([
    prisma.ticket.findMany({ where: { ...branch, createdAt: { gte: from, lt: to }, status: { not: 'CANCELLED' } }, select: pick, take: 20000 }),
    prisma.ticket.findMany({ where: { ...branch, resolvedAt: { gte: from, lt: to } }, select: pick, take: 20000 }),
    prisma.ticket.findMany({ where: { ...branch, status: { in: OPEN } }, select: pick, take: 20000 }),
    prisma.ticketvisit.findMany({ where: { status: 'COMPLETED', checkOutAt: { gte: from, lt: to }, ticket: branch }, select: { checkInAt: true, checkOutAt: true, engineer: { select: { id: true, name: true, companyName: true } } } }),
    prisma.amccontract.findMany({ where: { ...branch, status: { in: ['ACTIVE', 'EXPIRED', 'RENEWED'] } }, include: { customer: { select: { name: true } }, schedule: { select: { dueDate: true, doneAt: true } } } })
  ]);
  for (const c of contracts) c._usage = await require('./contract.service').usageFor(c.id);
  return { from, to, ...build({ created, resolved, open, visits, contracts, total: view.sum }) };
}

module.exports = { report, build };
