// Flag Center: one prioritised list of what needs a person's attention, and what they can do about it.
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const { allowedBranchIds, branchFilter, getBranchId } = require('../utils/branchScope');
const { canOwn } = require('../utils/accountOwner');
const { dubaiDay, dateKey } = require('../utils/leadLifecycle');
const { ownedFlags, managerFlags, band, score, addDays, daysBetween, RETURN_DAYS, MODULE } = require('../utils/flagRules');
const fail = (message, statusCode = 400) => { throw { statusCode, message }; };

const isManager = user => ['SUPER', 'ADMIN', 'MANAGER'].includes(user.role);
const TEAM = { SUPER: ['ADMIN', 'MANAGER', 'AGENT', 'ENGINEER'], ADMIN: ['MANAGER', 'AGENT', 'ENGINEER'], MANAGER: ['AGENT', 'ENGINEER'] };
const SNOOZE_LIMIT = 3;   // snoozed this often: the manager sees it
const LATE_LIMIT = 1;     // more than this many days late: the manager sees it
const MAX_SNOOZE_DAYS = 90;
const DIGEST_HOUR = 8;    // Dubai
const NO_HANDOVER = ['TRANSFER', 'LEAD_NEW', 'FLAG_LATE', 'FLAG_CONFIRM'];
const CAN_FINISH = ['TASK', 'MANUAL', ...Object.keys(RETURN_DAYS)];
const at = day => new Date(`${day}T00:00:00Z`);

// Record types a flag can point to, and the text shown for them.
const who = r => r.customer?.name || r.lead?.company;
const RECORDS = {
  lead: { label: r => r.company }, customer: { label: r => r.name },
  deal: { include: { lead: true }, label: r => [r.title, who(r)] }, quote: { include: { lead: true }, label: r => [r.quoteNumber, who(r)] },
  order: { table: 'salesorder', include: { customer: true }, label: r => [r.orderNumber, who(r)] }, contract: { table: 'amccontract', include: { customer: true }, label: r => [r.contractNumber, who(r)] },
  ticket: { label: r => [r.ticketNumber, r.title] }, poc: { label: r => r.title }, task: { label: r => r.title }, purchase: { table: 'purchaseorder', label: r => r.number }
};

const text = (value, max, message = null) => {
  if (value !== undefined && value !== null && typeof value !== 'string') fail('Invalid text');
  const t = (value || '').trim();
  if (!t && message) fail(message);
  if (t.length > max) fail(`Keep this to ${max} characters`);
  return t || null;
};
function day(value, { min, max }) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(at(value).getTime()) || dateKey(at(value)) !== value) fail('Choose a valid date');
  if (value < min) fail(`Choose ${min} or later`);
  if (value > max) fail(`Choose a date up to ${max}`);
  return value;
}
async function notify(userId, actor, title, message, id = 'flags') {
  if (!userId || userId === actor?.id) return;
  // Already saved, so a notification problem must not fail it.
  try { await require('./notification.service').createNotification(userId, { title, message: (message || '').slice(0, 500), type: 'FLAG', referenceId: id, referenceType: 'FLAG' }); }
  catch (err) { console.error('[Flags] Could not notify:', err.message); }
}

async function permissionCheck(user) {
  if (user.role === 'SUPER') return () => true;
  const { effectivePermissions: p } = await require('./privilege.service').getUserPermissions(user.id);
  return (module, action = 'view') => p[module]?.[action] === true;
}

const PEOPLE = { createdBy: { select: { id: true, name: true } }, assignee: { select: { id: true, name: true } } };
const manualFlag = (row, ownerId, extra = {}) => ({ key: `MANUAL:${row.id}`, kind: 'MANUAL', ownerId, id: row.id, title: row.title, note: row.note, detail: row.label, due: dateKey(row.dueDate), urgent: row.isUrgent, response: row.response,
  from: row.createdBy, to: row.assignee, createdAt: row.createdAt, personal: row.createdById === row.assigneeId && !row.recordId, record: row.recordId ? { type: row.recordType, id: row.recordId, branchId: row.branchId } : null, ...extra });

/** Adds what each person already did: hidden until a day, how often it was snoozed, and the priority. */
async function withActions(flags, today) {
  if (!flags.length) return [];
  const rows = await prisma.flagaction.findMany({ where: { userId: { in: [...new Set(flags.map(f => f.ownerId))] }, flagKey: { in: [...new Set(flags.map(f => f.key))] } }, orderBy: { id: 'asc' } });
  const seen = new Map();
  for (const r of rows) {
    const id = `${r.userId}|${r.flagKey}`, s = seen.get(id) || { snoozes: 0 };
    s.last = r;
    if (r.action === 'SNOOZE') s.snoozes++;
    if (r.action === 'DONE') s.snoozes = 0;
    seen.set(id, s);
  }
  return flags.map(f => {
    const s = seen.get(`${f.ownerId}|${f.key}`), until = s?.last?.until ? dateKey(s.last.until) : null;
    const answered = s?.last?.action === 'DONE';
    // After "Yes, I did" the reminder starts again from the day it returns.
    const flag = { ...f, ...(answered && until > f.due ? { due: until, urgent: false } : {}), snoozes: s?.snoozes || 0, hiddenUntil: until && until > today ? until : null, answered };
    return { ...flag, band: band(flag, today), late: Math.max(daysBetween(flag.due, today), 0), score: score(flag, today) };
  });
}
const byPriority = (a, b) => ['NOW', 'TODAY', 'SOON'].indexOf(a.band) - ['NOW', 'TODAY', 'SOON'].indexOf(b.band) || b.score - a.score || a.due.localeCompare(b.due) || a.key.localeCompare(b.key);

function actions(f, user) {
  if (f.kind === 'FLAG_CONFIRM') return ['confirm', 'sendBack', 'snooze'];
  if (f.kind === 'FLAG_LATE') return ['nudge', 'takeBack', 'snooze'];
  if (f.kind === 'TRANSFER') return ['acceptTransfer', 'declineTransfer', 'snooze'];
  if (f.kind === 'LEAD_NEW') return ['acceptLead', 'refuseLead', 'snooze'];
  return [f.kind === 'FOLLOWUP' && 'followUp', CAN_FINISH.includes(f.kind) && 'done', 'snooze', 'handover', f.kind === 'MANUAL' && f.from.id !== user.id && 'giveBack'].filter(Boolean);
}

async function expiringDays() { return (await require('./ticketSettings.service').getSettings()).amc.expiringDays; }

/** Everything the Flag Center shows this person. */
async function list(user, req = null, { now = new Date(), team = true } = {}) {
  const today = dubaiDay(now), may = await permissionCheck(user), days = await expiringDays();
  const own = user.role === 'SUPER' ? {} : { branchId: { in: allowedBranchIds(user) } };
  const managed = user.role === 'SUPER' ? branchFilter(user, req) : own;
  const teamRoles = team ? TEAM[user.role] || [] : [];
  const active = teamRoles.length ? branchFilter(user, req) : null;
  const people = teamRoles.length ? await prisma.user.findMany({ where: { isActive: true, id: { not: user.id }, role: { in: teamRoles }, ...(active.branchId ? { OR: [{ branchId: active.branchId }, { allowedBranches: { some: { branchId: active.branchId } } }] } : {}) }, select: { id: true, name: true } }) : [];
  const ids = people.map(p => p.id), name = new Map(people.map(p => [p.id, p.name]));

  const [mineAuto, managerial, transfers, manual, teamAuto, handed] = await Promise.all([
    ownedFlags(prisma, { owners: [user.id], scope: own, now, expiringDays: days, may: m => may(m) }),
    isManager(user) ? managerFlags(prisma, { user, scope: managed, now, may }) : [],
    require('./transfer.service').waiting(user, req),
    prisma.flag.findMany({ where: { status: { in: ['OPEN', 'DONE'] }, OR: [{ assigneeId: user.id }, { createdById: user.id }, ...(ids.length ? [{ AND: [{ assigneeId: { in: ids } }, active] }] : [])] }, include: PEOPLE, orderBy: { createdAt: 'asc' } }),
    ownedFlags(prisma, { owners: ids, scope: active || {}, now, expiringDays: days }),
    ids.length ? prisma.flag.findMany({ where: { createdById: { in: ids }, sourceKey: { not: null }, status: { in: ['OPEN', 'DONE'] } }, select: { createdById: true, sourceKey: true } }) : []
  ]);

  // A flag handed to a colleague waits with them instead of staying in the list.
  const away = new Set([...manual, ...handed].filter(r => r.sourceKey && r.assigneeId !== r.createdById).map(r => `${r.createdById}|${r.sourceKey}`));
  const here = f => !away.has(`${f.ownerId}|${f.key}`);
  const mine = [...mineAuto, ...managerial], waiting = [], others = [...teamAuto];
  for (const t of transfers.incoming) mine.push({ key: `TRANSFER:${t.id}`, kind: 'TRANSFER', ownerId: user.id, id: t.id, title: `${t.from.name} wants to transfer a ${t.recordType === 'contract' ? 'AMC contract' : t.recordType} to you`, detail: t.label, note: t.reason, due: dubaiDay(t.createdAt), near: true });
  for (const r of manual) {
    const sent = r.createdById === user.id && r.assigneeId !== user.id;
    if (r.status === 'DONE') { if (sent) mine.push(manualFlag(r, user.id, { key: `FLAG_CONFIRM:${r.id}:${new Date(r.doneAt).getTime()}`, kind: 'FLAG_CONFIRM', title: `${r.assignee.name} says this is done: ${r.title}`, due: dubaiDay(r.doneAt), urgent: false, near: true })); }
    else if (r.assigneeId === user.id) mine.push(manualFlag(r, user.id));
    else if (sent) {
      if (dateKey(r.dueDate) < today) mine.push(manualFlag(r, user.id, { key: `FLAG_LATE:${r.id}`, kind: 'FLAG_LATE', title: `${r.assignee.name} has not finished: ${r.title}` }));
      else waiting.push(manualFlag(r, user.id, { can: ['nudge', 'takeBack'] }));
    } else if (ids.includes(r.assigneeId) && !(r.createdById === r.assigneeId && !r.recordId)) others.push(manualFlag(r, r.assigneeId)); // private reminders stay private
  }

  const all = (await withActions(mine.filter(here), today)).map(f => ({ ...f, can: actions(f, user) })).sort(byPriority);
  const problems = (await withActions(others.filter(here), today))
    .filter(f => f.assignedById !== user.id && (f.snoozes >= SNOOZE_LIMIT || (f.late > LATE_LIMIT && !(f.answered && f.hiddenUntil))))
    .map(f => ({ ...f, person: { id: f.ownerId, name: name.get(f.ownerId) }, can: ['nudgePerson'] })).sort(byPriority);
  const open = all.filter(f => !f.hiddenUntil), count = b => open.filter(f => f.band === b).length;
  const transferRow = (t, who, can) => ({ key: `TRANSFER:${t.id}`, kind: 'TRANSFER', id: t.id, title: `Transfer of ${t.label}`, detail: who, note: t.reason, due: dubaiDay(t.createdAt), from: t.from, to: t.to, record: { type: t.recordType, id: t.recordId }, can });
  return {
    today, mine: open, snoozed: all.filter(f => f.hiddenUntil).sort((a, b) => a.hiddenUntil.localeCompare(b.hiddenUntil)),
    waiting: [...waiting.map(f => ({ ...f, band: band(f, today) })), ...transfers.outgoing.map(t => transferRow(t, `Waiting for ${t.to.name} to accept`, ['cancelTransfer']))],
    team: [...problems, ...(team ? transfers.team : []).map(t => transferRow(t, `${t.from.name} to ${t.to.name}`, ['acceptTransferFor', 'cancelTransfer']))],
    isManager: teamRoles.length > 0, counts: { now: count('NOW'), today: count('TODAY'), soon: count('SOON') }
  };
}

const GONE = () => fail('This was already dealt with. Refresh the page.', 409);
async function mineByKey(key, user, req) {
  if (typeof key !== 'string' || !key) fail('Choose a flag');
  const data = await list(user, req, { team: false });
  return [...data.mine, ...data.snoozed].find(f => f.key === key) || GONE();
}
const log = (user, key, action, until = null, note = null) => prisma.flagaction.create({ data: { userId: user.id, flagKey: key, action, until: until ? at(until) : null, note } });

/** Hide it until another day. */
async function snooze(input, user, req) {
  const today = dubaiDay();
  const until = day(input?.until, { min: addDays(today, 1), max: addDays(today, MAX_SNOOZE_DAYS) });
  const flag = await mineByKey(input.key, user, req);
  await log(user, flag.key, 'SNOOZE', until, text(input.note, 1000));
  return { key: flag.key, until };
}
async function wake(input, user, req) {
  const flag = await mineByKey(input?.key, user, req);
  if (flag.hiddenUntil) await log(user, flag.key, 'WAKE');
  return { key: flag.key };
}

/** "Yes, I did": finishes a task or a raised flag, or restarts a reminder that returns when nothing changes. */
async function finish(flag, note, user) {
  if (!flag.can.includes('done')) fail('Open the record to finish this one');
  if (flag.kind === 'TASK') { await require('./task.service').completeTask(flag.record.id, user); return { finished: true }; }
  if (flag.kind === 'MANUAL') {
    const own = flag.from.id === user.id, now = new Date();
    const done = await prisma.flag.updateMany({ where: { id: flag.id, status: 'OPEN', assigneeId: user.id }, data: own ? { status: 'CLOSED', openKey: null, doneAt: now, closedAt: now, response: note } : { status: 'DONE', doneAt: now, response: note } });
    if (!done.count) GONE();
    if (!own) await notify(flag.from.id, user, `${user.name} says this is done`, [flag.title, note].filter(Boolean).join(' · '), flag.id);
    return { finished: true, confirmBy: own ? null : flag.from.name };
  }
  const until = addDays(dubaiDay(), RETURN_DAYS[flag.kind]);
  await log(user, flag.key, 'DONE', until, note);
  if (note && flag.kind === 'QUOTE') await prisma.activity.create({ data: { leadId: flag.leadId, userId: user.id, type: 'NOTE', title: 'Quotation Follow-up', description: note } });
  if (note && flag.kind === 'CONTRACT') await prisma.amcevent.create({ data: { contractId: flag.record.id, actorId: user.id, kind: 'UPDATED', message: `Renewal follow-up: ${note}`.slice(0, 500) } });
  return { finished: false, until };
}
const done = async (input, user, req) => finish(await mineByKey(input?.key, user, req), text(input.note, 1000), user);

/** Raise a flag for yourself or a colleague, on its own, on a record, or by handing over one of your flags. */
async function create(input, user, req) {
  const today = dubaiDay();
  const title = text(input?.title, 200, 'Write what needs to be done'), note = text(input.note, 1000);
  const dueDate = day(input.dueDate, { min: today, max: addDays(today, 366) });
  const assigneeId = input.assigneeId || user.id, forMe = assigneeId === user.id;
  if (typeof assigneeId !== 'string') fail('Choose a person');
  let type = null, id = null, label = null, branchId, source = null;
  if (input.sourceKey) {
    if (forMe) fail('Choose a colleague');
    source = await mineByKey(input.sourceKey, user, req);
    if (NO_HANDOVER.includes(source.kind)) fail('This one cannot be handed to someone else');
    type = source.record?.type || null; id = source.record?.id || null; branchId = source.record?.branchId;
    label = source.detail || null;
  } else if (input.recordType || input.recordId) {
    const def = Object.hasOwn(RECORDS, input.recordType) ? RECORDS[input.recordType] : fail('This cannot be flagged');
    const record = typeof input.recordId === 'string' ? await prisma[def.table || input.recordType].findUnique({ where: { id: input.recordId }, ...(def.include ? { include: def.include } : {}) }) : null;
    if (!record || !(user.role === 'SUPER' || allowedBranchIds(user).includes(record.branchId))) fail('Record not found', 404);
    type = input.recordType; id = record.id; branchId = record.branchId;
    label = [def.label(record)].flat().filter(Boolean).join(' · ');
  }
  branchId ||= getBranchId(user, req);
  const person = forMe ? null : await prisma.user.findUnique({ where: { id: assigneeId }, include: { allowedBranches: true } });
  if (!forMe && !canOwn(person, branchId)) fail('Choose an active colleague in this branch');
  const row = await prisma.flag.create({ data: { title, note, dueDate: at(dueDate), isUrgent: input.isUrgent === true, recordType: type, recordId: id, label: label?.slice(0, 250) || null, sourceKey: source?.key || null,
    openKey: source ? `${user.id}|${source.key}` : null, branchId, createdById: user.id, assigneeId } })
    .catch(err => { if (err.code === 'P2002') fail('This is already with a colleague', 409); throw err; });
  await notify(assigneeId, user, `${user.name} flagged something to you`, [title, note].filter(Boolean).join(' · '), row.id);
  return { id: row.id };
}

async function people(user, req) {
  if (user.role === 'EXTERNAL_ENGINEER') return [];
  const branch = branchFilter(user, req);
  return prisma.user.findMany({ where: { isActive: true, id: { not: user.id }, role: { in: ['SUPER', ...TEAM.SUPER] }, ...(branch.branchId ? { OR: [{ role: 'SUPER' }, { branchId: branch.branchId }, { allowedBranches: { some: { branchId: branch.branchId } } }] } : {}) },
    select: { id: true, name: true, role: true }, orderBy: { name: 'asc' } });
}

// Where the flag form looks for a record. Each list applies its own visibility rules; `module` is the permission to view it.
const SEARCH = [
  { type: 'customer', module: 'customers', find: (q, user, req) => require('./customer.service').getCustomers(q, user, req).then(r => r.customers), sub: r => r.company !== r.name && r.company },
  { type: 'lead', module: 'leads', find: (q, user, req) => require('./lead.service').getLeads(q, user, req).then(r => r.leads), sub: r => r.subject },
  { type: 'deal', module: 'deals', find: (q, user, req) => require('./deal.service').getDeals(q, user, req).then(r => r.deals) },
  { type: 'quote', module: 'quotes', find: (q, user, req) => require('./quote.service').getQuotes(q, user, req).then(r => r.quotes) },
  { type: 'order', module: 'orders', find: (q, user, req) => require('./order.service').getOrders(q, user, req).then(r => r.orders) },
  { type: 'contract', module: 'contracts', find: (q, user, req) => require('./contract.service').listContracts(q, user, req).then(r => r.items) },
  { type: 'ticket', module: 'tickets', find: (q, user, req) => require('./ticket.service').listTickets(q, user, req).then(r => r.items) },
  { type: 'poc', module: 'pocs', find: (q, user, req) => require('./poc.service').list(q, user, req).then(r => r.items), sub: r => r.lead?.company },
  { type: 'purchase', module: 'purchases', find: (q, user, req) => require('./purchase.service').list(q, user, req).then(r => r.items), sub: r => r.supplier?.name }
];
const PER_TYPE = 4;
/** Records the person may see that match the text, for linking a flag. */
async function search(query, user, req) {
  if (user.role === 'EXTERNAL_ENGINEER') return [];
  const term = text(query?.q, 100);
  if (!term || term.length < 2) return [];
  const may = await permissionCheck(user);
  const found = await Promise.all(SEARCH.filter(s => may(s.module)).map(async s => {
    const rows = await s.find({ search: term, page: 1, limit: PER_TYPE }, user, req);
    return rows.map(r => ({ type: s.type, id: r.id, label: [RECORDS[s.type].label(r), s.sub?.(r)].flat().filter(Boolean).join(' · ') }));
  }));
  // An exact number or name comes first, then the order above.
  const exact = r => r.label.toLowerCase().split(' · ').includes(term.toLowerCase());
  return found.flat().map((r, i) => ({ r, i })).sort((a, b) => exact(b.r) - exact(a.r) || a.i - b.i).map(x => x.r);
}

async function sentFlag(id, user) {
  const row = await prisma.flag.findUnique({ where: { id }, include: PEOPLE });
  if (!row || row.createdById !== user.id || row.assigneeId === user.id) fail('This flag was not found', 404);
  return row;
}
const change = async (row, status, data) => { if (!(await prisma.flag.updateMany({ where: { id: row.id, status, assigneeId: row.assigneeId }, data })).count) GONE(); };

/** The colleague finished it and the person who raised it agrees. */
async function confirm(id, user, req) {
  const row = await sentFlag(id, user);
  await change(row, 'DONE', { status: 'CLOSED', openKey: null, closedAt: new Date() });
  await notify(row.assigneeId, user, `${user.name} confirmed it is done`, row.title, row.id);
  if (!row.sourceKey) return { sourceOpen: false };
  // Finish the original as well when that is possible from here; otherwise it returns to the list.
  const data = await list(user, req, { team: false });
  const source = [...data.mine, ...data.snoozed].find(f => f.key === row.sourceKey);
  if (source?.can.includes('done')) { await finish(source, row.response, user); return { sourceOpen: false }; }
  return { sourceOpen: Boolean(source) };
}
async function sendBack(id, input, user) {
  const row = await sentFlag(id, user), reason = text(input?.reason, 1000, 'Write what is still missing');
  const today = dubaiDay();
  await change(row, 'DONE', { status: 'OPEN', doneAt: null, response: reason, ...(dateKey(row.dueDate) < today ? { dueDate: at(today) } : {}) });
  await notify(row.assigneeId, user, `${user.name} sent this back`, `${row.title} · ${reason}`, row.id);
  return { id };
}
/** The person who raised it takes it back. */
async function takeBack(id, user) {
  const row = await sentFlag(id, user);
  // A handed-over flag has its original, which returns by itself.
  await change(row, 'OPEN', row.sourceKey ? { status: 'CANCELLED', openKey: null, closedAt: new Date() } : { assigneeId: user.id });
  await notify(row.assigneeId, user, `${user.name} took this back`, row.title, row.id);
  return { id };
}
async function nudge(id, user) {
  const row = await sentFlag(id, user);
  if (row.status !== 'OPEN') GONE();
  await notify(row.assigneeId, user, `${user.name} is waiting for this`, row.title, row.id);
  return { id };
}
/** The colleague cannot do it: it returns to the person who raised it. */
async function giveBack(id, input, user) {
  const reason = text(input?.reason, 500, 'Write a short reason');
  const row = await prisma.flag.findUnique({ where: { id }, include: PEOPLE });
  if (!row || row.assigneeId !== user.id || row.createdById === user.id) fail('This flag was not found', 404);
  const response = `${user.name}: ${reason}`;
  await change(row, 'OPEN', row.sourceKey ? { status: 'CANCELLED', openKey: null, closedAt: new Date(), response } : { assigneeId: row.createdById, response });
  await notify(row.createdById, user, `${user.name} can't do this`, `${row.title} · ${reason}`, row.id);
  return { id };
}
/** A manager reminds someone about a problem in the team list. */
async function nudgePerson(input, user, req) {
  const flag = (await list(user, req)).team.find(f => f.key === input?.key && f.person?.id === input?.userId) || GONE();
  await notify(flag.person.id, user, `${user.name} asks about this`, [flag.title, flag.detail].filter(Boolean).join(' · '));
  return { key: flag.key };
}

// ─── Leads assigned by someone else ──────────────────────────────────────────
/** Called after a lead was given to someone. Never fails the assignment itself. */
async function askToAccept(leadId, userId, assignedById) {
  try {
    const fresh = { userId, assignedById, status: 'PENDING', reason: null, assignedAt: new Date(), answeredAt: null };
    await prisma.leadacceptance.upsert({ where: { leadId }, create: { leadId, ...fresh }, update: fresh });
  } catch (err) { console.error('[Flags] Could not ask for acceptance:', err.message); }
}
async function answerLead(leadId, accepted, input, user) {
  const reason = accepted ? null : text(input?.reason, 500, "Write why you can't take it");
  const row = await prisma.leadacceptance.findUnique({ where: { leadId }, include: { lead: true } });
  if (!row || row.userId !== user.id || row.lead.assignedToId !== user.id) fail('This lead is not waiting for your answer', 404);
  const saved = await prisma.leadacceptance.updateMany({ where: { leadId, userId: user.id, status: 'PENDING' }, data: { status: accepted ? 'ACCEPTED' : 'DECLINED', reason, answeredAt: new Date() } });
  if (!saved.count) GONE();
  await prisma.activity.create({ data: { leadId, userId: user.id, type: 'NOTE', title: accepted ? 'Lead Accepted' : 'Lead Refused', description: accepted ? `${user.name} accepted this lead` : `${user.name} can't take this lead: ${reason}` } });
  if (!accepted) await notify(row.assignedById, user, `${user.name} can't take a lead`, `${row.lead.company} · ${reason}`);
  return { leadId, status: accepted ? 'ACCEPTED' : 'DECLINED' };
}

// ─── Morning summary ─────────────────────────────────────────────────────────
const hour = now => Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Dubai', hour: '2-digit', hourCycle: 'h23' }).format(now));
/** Once a day per person, from 8:00 in Dubai: how many flags need them today. */
async function sendDigests(now = new Date()) {
  if (hour(now) < DIGEST_HOUR) return 0;
  const key = `DIGEST:${dubaiDay(now)}`; let sent = 0;
  const users = await prisma.user.findMany({ where: { isActive: true, role: { in: ['SUPER', ...TEAM.SUPER] }, flagActions: { none: { flagKey: key } } }, include: { allowedBranches: true } });
  for (const user of users) {
    // Recorded first, so a problem with one person is not repeated every minute.
    await log(user, key, 'DIGEST');
    try {
      const { counts } = await list(user, null, { now, team: false });
      if (!counts.now && !counts.today) continue;
      await notify(user.id, null, `${counts.now + counts.today} ${counts.now + counts.today === 1 ? 'flag needs' : 'flags need'} you today`, [counts.now && `${counts.now} to act on now`, counts.today && `${counts.today} for today`].filter(Boolean).join(' · '));
      sent++;
    } catch (err) { console.error('[Flags] Could not prepare a morning summary:', err.message); }
  }
  if (users.length) await prisma.flagaction.deleteMany({ where: { action: 'DIGEST', createdAt: { lt: new Date(now.getTime() - 7 * 86400000) } } });
  return sent;
}
function startDigests() {
  let busy = false;
  const tick = async () => { if (busy) return; busy = true; try { await sendDigests(); } catch { console.error('[Flags] Could not send morning summaries; will retry.'); } finally { busy = false; } };
  const timer = setInterval(tick, 60000); timer.unref(); tick();
  return () => clearInterval(timer);
}

module.exports = { list, people, search, create, snooze, wake, done, confirm, sendBack, takeBack, nudge, giveBack, nudgePerson, askToAccept, answerLead, sendDigests, startDigests };
