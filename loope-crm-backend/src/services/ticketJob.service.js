// Runs every minute: SLA warnings and breaches, and auto-closing resolved tickets.
// Each step claims its rows with a conditional update, so restarts or parallel workers never notify twice.
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const settingsService = require('./ticketSettings.service');
const { notify, notifyRef, createPpmTicket } = require('./ticket.service');
const amc = require('../utils/amc');

const ACTIVE = ['NEW', 'ASSIGNED', 'SCHEDULED', 'IN_PROGRESS', 'REOPENED']; // ON_HOLD is paused

async function managersFor(branchId) {
  const users = await prisma.user.findMany({ where: { isActive: true, role: { in: ['ADMIN', 'MANAGER'] }, OR: [{ branchId }, { allowedBranches: { some: { branchId } } }] }, select: { id: true } });
  return users.map(u => u.id);
}

async function processTickets(now = new Date()) {
  const settings = await settingsService.getSettings();
  const result = { warned: 0, responseBreached: 0, resolutionBreached: 0, autoClosed: 0 };

  // 1. Resolution at risk (warning point reached, not yet due).
  const atRisk = await prisma.ticket.findMany({ where: { status: { in: ACTIVE }, warningSentAt: null, resolutionWarnAt: { lte: now }, resolutionDueAt: { gt: now } }, take: 200 });
  for (const t of atRisk) {
    const claimed = await prisma.ticket.updateMany({ where: { id: t.id, warningSentAt: null }, data: { warningSentAt: now } });
    if (!claimed.count) continue;
    result.warned++;
    await notify(t.assignedToId || t.createdById, 'Ticket SLA at risk', `${t.ticketNumber} · due ${t.resolutionDueAt.toISOString()}`, t.id);
  }

  // 2. First response overdue.
  const noResponse = await prisma.ticket.findMany({ where: { status: { in: ACTIVE }, firstRespondedAt: null, responseBreached: false, responseDueAt: { lte: now } }, take: 200 });
  for (const t of noResponse) {
    const claimed = await prisma.ticket.updateMany({ where: { id: t.id, responseBreached: false, firstRespondedAt: null }, data: { responseBreached: true } });
    if (!claimed.count) continue;
    result.responseBreached++;
    await prisma.ticketevent.create({ data: { ticketId: t.id, kind: 'SLA', message: 'First response target missed' } });
    for (const u of new Set([t.assignedToId, t.createdById].filter(Boolean))) await notify(u, 'Ticket response overdue', `${t.ticketNumber} · ${t.title}`, t.id);
  }

  // 3. Resolution overdue: escalate to branch managers.
  const overdue = await prisma.ticket.findMany({ where: { status: { in: ACTIVE }, resolutionBreached: false, resolutionDueAt: { lte: now } }, take: 200 });
  for (const t of overdue) {
    const claimed = await prisma.ticket.updateMany({ where: { id: t.id, resolutionBreached: false }, data: { resolutionBreached: true } });
    if (!claimed.count) continue;
    result.resolutionBreached++;
    await prisma.ticketevent.create({ data: { ticketId: t.id, kind: 'SLA', message: 'Resolution target missed; escalated to branch managers' } });
    const people = new Set([t.assignedToId, t.createdById, ...(await managersFor(t.branchId))].filter(Boolean));
    for (const u of people) await notify(u, 'Ticket SLA breached', `${t.ticketNumber} · ${t.title}`, t.id);
  }

  // 4. Auto-close resolved tickets after the configured number of days (0 = never).
  if (settings.autoCloseDays > 0) {
    const cutoff = new Date(now.getTime() - settings.autoCloseDays * 86400000);
    const stale = await prisma.ticket.findMany({ where: { status: 'RESOLVED', resolvedAt: { lte: cutoff } }, take: 200 });
    for (const t of stale) {
      const claimed = await prisma.ticket.updateMany({ where: { id: t.id, status: 'RESOLVED' }, data: { status: 'CLOSED', closedAt: now, revision: { increment: 1 } } });
      if (!claimed.count) continue;
      result.autoClosed++;
      await prisma.ticketevent.create({ data: { ticketId: t.id, kind: 'STATUS', message: `Resolved → Closed automatically after ${settings.autoCloseDays} days` } });
    }
  }
  Object.assign(result, await processContracts(now, settings));
  // Email-to-ticket runs on its own interval (Settings → Service → Email intake).
  try { result.email = await require('./emailIntake.service').runIntake(); } catch (err) { result.email = { error: err.message }; }
  return result;
}

// AMC contracts: expiry, renewal reminders and preventive-visit tickets.
async function processContracts(now, settings) {
  const out = { expired: 0, reminders: 0, ppmTickets: 0 };
  const today = amc.dateOnly(amc.dubaiToday(now));

  // 1. Contracts past their end date expire.
  const ended = await prisma.amccontract.findMany({ where: { status: 'ACTIVE', endDate: { lt: today } }, take: 200 });
  for (const c of ended) {
    const claimed = await prisma.amccontract.updateMany({ where: { id: c.id, status: 'ACTIVE' }, data: { status: 'EXPIRED', revision: { increment: 1 } } });
    if (!claimed.count) continue;
    out.expired++;
    await prisma.amcevent.create({ data: { contractId: c.id, kind: 'EXPIRED', message: 'Contract expired' } });
    for (const u of c.ownerId ? [c.ownerId] : await require('./ticket.service').managersFor(c.branchId)) await notifyRef(u, 'AMC contract expired', `${c.contractNumber} · ${c.title}`, c.id, 'CONTRACT');
  }

  // 2. Renewal reminders (e.g. 60, 30 and 7 days before the end), each sent once.
  const horizon = new Date(today.getTime() + Math.max(...settings.amc.reminderDays, 0) * 86400000);
  const ending = await prisma.amccontract.findMany({ where: { status: 'ACTIVE', endDate: { gte: today, lte: horizon }, renewedTo: { is: null } }, take: 500 });
  for (const c of ending) {
    const left = amc.daysLeft(c, now);
    const d = amc.reminderDue(left, settings.amc.reminderDays);
    if (d == null) continue;
    try { await prisma.amcevent.create({ data: { contractId: c.id, kind: 'REMINDER', dedupeKey: `RENEWAL_${d}`, message: `Renewal reminder: ${left} day${left === 1 ? '' : 's'} left` } }); }
    catch (err) { if (err.code === 'P2002') continue; throw err; }
    out.reminders++;
    const people = new Set([c.ownerId, ...(await require('./ticket.service').managersFor(c.branchId))].filter(Boolean));
    for (const u of people) await notifyRef(u, 'AMC contract renewal due', `${c.contractNumber} · ends in ${left} day${left === 1 ? '' : 's'}`, c.id, 'CONTRACT');
  }

  // 3. Preventive visits due within the lead time get their ticket.
  const until = new Date(today.getTime() + settings.amc.ppmLeadDays * 86400000);
  const visits = await prisma.amcschedule.findMany({ where: { ticketId: null, doneAt: null, dueDate: { lte: until }, contract: { status: 'ACTIVE' } }, include: { contract: true }, take: 100 });
  for (const v of visits) {
    try { await createPpmTicket(v, v.contract, null); out.ppmTickets++; }
    catch (err) { if (err.statusCode !== 409) console.error('[AMC] Could not create preventive visit ticket', err.message); }
  }
  return out;
}

function startTicketJob() {
  let busy = false;
  const tick = async () => { if (busy) return; busy = true; try { await processTickets(); } catch (err) { console.error('[Tickets] SLA job failed; will retry.', err.message); } finally { busy = false; } };
  const timer = setInterval(tick, 60000); timer.unref(); tick();
  return () => clearInterval(timer);
}

module.exports = { processTickets, processContracts, startTicketJob };
