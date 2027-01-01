// Every flag the CRM works out from its own records, with the day it is due. Nothing here is stored:
// when the work is done, the flag is gone. Days are Dubai calendar days (YYYY-MM-DD).
const { dubaiDay, dateKey } = require('./leadLifecycle');

const DAY = 86400000;
const addDays = (day, n) => dateKey(new Date(new Date(`${day}T00:00:00Z`).getTime() + n * DAY));
const daysBetween = (from, to) => Math.round((new Date(`${to}T00:00:00Z`) - new Date(`${from}T00:00:00Z`)) / DAY);
const at = day => new Date(`${day}T00:00:00Z`);

const QUOTE_DAYS = 3;      // no answer this many days after sending
const QUOTE_EXPIRY = 3;    // validity ends within this many days
const ORDER_DAYS = 5;      // no progress for this many days
const AHEAD = 2;           // follow-ups and tasks appear this many days early
const VISIT_DAYS = 3;      // a preventive visit without a ticket this many days before
const CONTRACT_NEAR = 7;   // an expiring contract moves from Coming up to Today
const LEAD_HOURS = 24;     // a lead not accepted within this time goes back to whoever assigned it
// Reminders that come back when nothing changed: "Yes, I did" hides them for this many days.
const RETURN_DAYS = { QUOTE: 3, CONTRACT: 7, ORDER: 3 };

const MODULE = { FOLLOWUP: 'leads', LEAD_NEW: 'leads', QUOTE: 'quotes', TASK: 'tasks', TICKET: 'tickets', CONTRACT: 'contracts', VISIT: 'contracts', POC: 'pocs', ORDER: 'orders' };
const WEIGHT = { TICKET: 9, TICKET_UNASSIGNED: 9, LEAD_REFUSED: 9, FOLLOWUP: 8, LEAD_NEW: 8, LEAD_UNANSWERED: 7, FLAG_CONFIRM: 7, FLAG_LATE: 7, MANUAL: 7, QUOTE_APPROVAL: 7, PURCHASE_APPROVAL: 6, TRANSFER: 6, QUOTE: 6, CONTRACT: 5, VISIT: 5, TASK: 5, POC: 4, ORDER: 4 };

const leadName = l => l?.company || [l?.firstName, l?.lastName].filter(Boolean).join(' ') || 'Lead';
const LEAD = { select: { id: true, company: true, firstName: true, lastName: true } };
const CUSTOMER = { select: { name: true } };
const join = (...parts) => parts.filter(Boolean).join(' · ');
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** NOW: late or urgent. TODAY: due today, or someone waits for an answer. SOON: coming up. */
function band(flag, today) {
  if (flag.urgent || flag.due < today) return 'NOW';
  return flag.due === today || flag.near ? 'TODAY' : 'SOON';
}
const score = (flag, today) => (flag.urgent ? 1000 : 0) + Math.min(Math.max(daysBetween(flag.due, today), 0), 30) * 10 + (WEIGHT[flag.kind] || 0);

/** Flags about the records these people own. scope: a branch filter for the records. */
async function ownedFlags(db, { owners, scope = {}, now = new Date(), expiringDays = 30, may = () => true }) {
  if (!owners.length) return [];
  const today = dubaiDay(now), mine = { in: owners }, out = [];
  const add = (ownerId, kind, id, state, flag) => out.push({ key: [kind, id, state].filter(Boolean).join(':'), kind, ownerId, ...flag });
  const list = (module, table, args) => may(module) ? db[table].findMany({ take: 500, ...args }) : [];

  const [followUps, newLeads, quotes, tasks, tickets, contracts, visits, pocs, orders] = await Promise.all([
    list('leads', 'lead', { where: { AND: [scope, { assignedToId: mine, status: 'FOLLOW_UP', convertedAt: null, nextFollowUpDate: { lte: at(addDays(today, AHEAD)) } }] },
      select: { id: true, company: true, firstName: true, lastName: true, subject: true, phone: true, assignedToId: true, nextFollowUpDate: true, branchId: true }, orderBy: { nextFollowUpDate: 'asc' } }),
    list('leads', 'leadacceptance', { where: { userId: mine, status: 'PENDING', lead: { AND: [scope, { assignedToId: mine, status: { notIn: ['LOST', 'ARCHIVED'] }, convertedAt: null }] } },
      include: { lead: true, assignedBy: { select: { id: true, name: true } } }, orderBy: { assignedAt: 'asc' } }),
    list('quotes', 'quote', { where: { AND: [scope, { assignedToId: mine, status: { in: ['DRAFT', 'APPROVED'] }, orderedAt: null, sentAt: { not: null } },
      { OR: [{ sentAt: { lte: new Date(now.getTime() - (QUOTE_DAYS - 1) * DAY) } }, { validUntil: { lte: at(addDays(today, QUOTE_EXPIRY + 1)) } }] }] },
      select: { id: true, quoteNumber: true, sentAt: true, validUntil: true, assignedToId: true, branchId: true, leadId: true, lead: LEAD }, orderBy: { sentAt: 'asc' } }),
    list('tasks', 'task', { where: { AND: [scope, { assignedToId: mine, status: { not: 'DONE' } }, { OR: [{ dueDate: { lt: at(addDays(today, AHEAD + 1)) } }, { dueDate: null, priority: 'HIGH' }] }] }, orderBy: { dueDate: 'asc' } }),
    list('tickets', 'ticket', { where: { AND: [scope, { assignedToId: mine, status: { in: ['NEW', 'ASSIGNED', 'SCHEDULED', 'IN_PROGRESS', 'REOPENED'] } }] }, include: { customer: CUSTOMER }, orderBy: { createdAt: 'asc' } }),
    list('contracts', 'amccontract', { where: { AND: [scope, { ownerId: mine, status: { in: ['ACTIVE', 'EXPIRED'] }, renewedTo: { is: null }, endDate: { lte: at(addDays(today, expiringDays)), gte: at(addDays(today, -60)) } }] }, include: { customer: CUSTOMER }, orderBy: { endDate: 'asc' } }),
    list('contracts', 'amcschedule', { where: { doneAt: null, dueDate: { lte: at(addDays(today, VISIT_DAYS)) }, contract: { AND: [scope, { ownerId: mine, status: 'ACTIVE' }] } }, include: { contract: { include: { customer: CUSTOMER } } }, orderBy: { dueDate: 'asc' } }),
    list('pocs', 'poc', { where: { AND: [scope, { assignedToId: mine, status: { in: ['PLANNED', 'IN_PROGRESS'] }, plannedEndDate: { lte: at(addDays(today, 1)) } }] }, include: { lead: LEAD }, orderBy: { plannedEndDate: 'asc' } }),
    list('orders', 'salesorder', { where: { AND: [scope, { assignedToId: mine, status: { in: ['NEW', 'PROCESSING', 'QUALITY_CHECK', 'SHIPPING'] }, updatedAt: { lte: new Date(now.getTime() - (ORDER_DAYS - 1) * DAY) } }] },
      include: { customer: CUSTOMER, executionStages: { select: { updatedAt: true } } }, orderBy: { updatedAt: 'asc' } })
  ]);

  for (const l of followUps) {
    const due = dateKey(l.nextFollowUpDate);
    add(l.assignedToId, 'FOLLOWUP', l.id, due, { title: `Follow up with ${leadName(l)}`, detail: join(l.subject, l.phone), due, record: { type: 'lead', id: l.id, branchId: l.branchId } });
  }
  for (const a of newLeads) {
    if (a.lead.assignedToId !== a.userId) continue; // moved on since
    add(a.userId, 'LEAD_NEW', a.leadId, String(new Date(a.assignedAt).getTime()), { title: `New lead: ${leadName(a.lead)}`, detail: join(a.lead.subject, `Assigned by ${a.assignedBy.name}`),
      due: dubaiDay(a.assignedAt), urgent: ['HIGH', 'URGENT', 'CRITICAL'].includes(a.lead.urgency), record: { type: 'lead', id: a.leadId, branchId: a.lead.branchId }, assignedById: a.assignedById });
  }
  for (const q of quotes) {
    const valid = q.validUntil ? dubaiDay(q.validUntil) : null, chase = addDays(dubaiDay(q.sentAt), QUOTE_DAYS);
    const ending = valid && valid <= addDays(today, QUOTE_EXPIRY);
    if (!ending && chase > today) continue;
    const left = ending ? daysBetween(today, valid) : 0;
    add(q.assignedToId, 'QUOTE', q.id, ending ? `valid-${valid}` : `sent-${dubaiDay(q.sentAt)}`, {
      title: `${ending ? (left < 0 ? 'Quotation expired' : left ? `Quotation expires in ${plural(left, 'day')}` : 'Quotation expires today') : 'No answer to quotation'}: ${q.quoteNumber}`,
      detail: join(leadName(q.lead), `Sent ${plural(daysBetween(dubaiDay(q.sentAt), today), 'day')} ago`), due: ending ? valid : chase, record: { type: 'quote', id: q.id, branchId: q.branchId }, leadId: q.leadId });
  }
  for (const t of tasks) {
    const due = t.dueDate ? dubaiDay(t.dueDate) : today;
    add(t.assignedToId, 'TASK', t.id, t.dueDate ? due : null, { title: t.title, detail: join('Task', t.priority === 'HIGH' && 'High priority'), due, near: t.priority === 'HIGH', record: { type: 'task', id: t.id, branchId: t.branchId } });
  }
  for (const t of tickets) {
    const state = ticketState(t, now, today);
    if (state) add(t.assignedToId, 'TICKET', t.id, state.id, { title: `${state.text}: ${t.ticketNumber}`, detail: join(t.title, t.customer?.name), due: state.due, urgent: state.urgent, near: true, record: { type: 'ticket', id: t.id, branchId: t.branchId } });
  }
  for (const c of contracts) {
    const due = dateKey(c.endDate), left = daysBetween(today, due);
    add(c.ownerId, 'CONTRACT', c.id, due, { title: `AMC ${left < 0 ? 'expired' : left ? `expires in ${plural(left, 'day')}` : 'expires today'}: ${c.contractNumber}`, detail: join(c.customer?.name, c.title), due, near: left <= CONTRACT_NEAR, record: { type: 'contract', id: c.id, branchId: c.branchId } });
  }
  for (const v of visits) {
    const due = dateKey(v.dueDate);
    if (due >= today && v.ticketId) continue; // already booked with the engineer
    add(v.contract.ownerId, 'VISIT', v.id, due, { title: `Preventive visit ${due < today ? 'overdue' : 'needs booking'}: ${v.contract.contractNumber}`, detail: join(`Visit ${v.visitNo}`, v.contract.customer?.name), due, record: { type: 'contract', id: v.contractId, branchId: v.contract.branchId } });
  }
  for (const p of pocs) {
    const due = dateKey(p.plannedEndDate);
    add(p.assignedToId, 'POC', p.id, due, { title: `POC ${due < today ? 'is past its end date' : due === today ? 'ends today' : 'ends tomorrow'}: ${p.title}`, detail: leadName(p.lead), due, record: { type: 'poc', id: p.id, branchId: p.branchId } });
  }
  for (const o of orders) {
    const last = dubaiDay(new Date(Math.max(...[o.createdAt, o.updatedAt, ...o.executionStages.map(s => s.updatedAt)].map(d => new Date(d).getTime()))));
    const due = addDays(last, ORDER_DAYS);
    if (due > today) continue;
    add(o.assignedToId, 'ORDER', o.id, last, { title: `Order not moving: ${o.orderNumber}`, detail: join(o.customer?.name, `No progress for ${plural(daysBetween(last, today), 'day')}`), due, record: { type: 'order', id: o.id, branchId: o.branchId } });
  }
  return out;
}

// The state is part of the flag's key, so a snoozed ticket comes back when it gets worse.
function ticketState(t, now, today) {
  const past = d => d && new Date(d) <= now;
  if (past(t.resolutionDueAt)) return { id: 'late', text: 'Ticket past its promised time', due: dubaiDay(t.resolutionDueAt), urgent: true };
  if (past(t.responseDueAt) && !t.firstRespondedAt) return { id: 'response', text: 'Ticket waiting for a first response', due: dubaiDay(t.responseDueAt), urgent: true };
  if (past(t.resolutionWarnAt)) return { id: 'risk', text: 'Ticket close to its promised time', due: today, urgent: true };
  if (t.scheduledAt && dubaiDay(t.scheduledAt) <= today && t.status !== 'IN_PROGRESS') return { id: `visit-${dubaiDay(t.scheduledAt)}`, text: 'Ticket scheduled for today', due: dubaiDay(t.scheduledAt) };
  if (['NEW', 'ASSIGNED', 'REOPENED'].includes(t.status)) return { id: t.status === 'REOPENED' ? 'reopened' : 'new', text: t.status === 'REOPENED' ? 'Ticket reopened' : 'New ticket for you', due: today };
  return null;
}

/** Decisions a manager is asked for: approvals, refused or unanswered leads, and tickets nobody has. */
async function managerFlags(db, { user, scope, now = new Date(), may }) {
  const today = dubaiDay(now), out = [];
  const add = (kind, id, flag) => out.push({ key: `${kind}:${id}`, kind, ownerId: user.id, ...flag });
  const [quotes, purchases, leads, tickets] = await Promise.all([
    may('quotes', 'approve_quote') ? db.quote.findMany({ where: { AND: [scope, { status: 'PENDING_APPROVAL' }] }, include: { lead: LEAD, createdBy: { select: { name: true } } }, orderBy: { updatedAt: 'asc' }, take: 200 }) : [],
    may('purchases', 'approve') ? db.purchaseorder.findMany({ where: { AND: [scope, { status: 'PENDING_APPROVAL' }] }, include: { supplier: { select: { name: true } }, createdBy: { select: { name: true } } }, orderBy: { updatedAt: 'asc' }, take: 200 }) : [],
    may('leads', 'view') ? db.leadacceptance.findMany({ where: { status: { in: ['PENDING', 'DECLINED'] }, userId: { not: user.id }, lead: { AND: [scope, { status: { notIn: ['LOST', 'ARCHIVED'] }, convertedAt: null }] },
      // Someone who cannot reassign, or has left, cannot act on it: branch managers see those too.
      OR: [{ assignedById: user.id }, { assignedBy: { OR: [{ isActive: false }, { role: { in: ['AGENT', 'ENGINEER'] } }] } }] },
      include: { lead: true, user: { select: { name: true } } }, orderBy: { assignedAt: 'asc' }, take: 200 }) : [],
    may('tickets', 'assign') ? db.ticket.findMany({ where: { AND: [scope, { assignedToId: null, status: { in: ['NEW', 'ASSIGNED', 'SCHEDULED', 'IN_PROGRESS', 'REOPENED'] } },
      { OR: [{ resolutionWarnAt: { lte: now } }, { resolutionDueAt: { lte: now } }, { responseDueAt: { lte: now }, firstRespondedAt: null }] }] }, include: { customer: CUSTOMER }, orderBy: { createdAt: 'asc' }, take: 200 }) : []
  ]);
  for (const q of quotes) add('QUOTE_APPROVAL', `${q.id}:${new Date(q.updatedAt).getTime()}`, { title: `Approve quotation ${q.quoteNumber}`, detail: join(leadName(q.lead), `From ${q.createdBy.name}`), amount: Number(q.totalAmount), due: dubaiDay(q.updatedAt), near: true, record: { type: 'quote', id: q.id, branchId: q.branchId } });
  for (const p of purchases) add('PURCHASE_APPROVAL', `${p.id}:${p.revision}`, { title: `Approve purchase ${p.number}`, detail: join(p.supplier?.name, `From ${p.createdBy.name}`), due: dubaiDay(p.updatedAt), near: true, record: { type: 'purchase', id: p.id, branchId: p.branchId } });
  for (const a of leads) {
    if (a.lead.assignedToId !== a.userId) continue; // already given to someone else
    const refused = a.status === 'DECLINED';
    if (!refused && new Date(a.assignedAt).getTime() > now.getTime() - LEAD_HOURS * 3600000) continue;
    add(refused ? 'LEAD_REFUSED' : 'LEAD_UNANSWERED', `${a.leadId}:${new Date(a.assignedAt).getTime()}`, { title: refused ? `${a.user.name} can't take ${leadName(a.lead)}` : `${a.user.name} has not accepted ${leadName(a.lead)}`,
      detail: refused ? a.reason : 'Assigned more than a day ago', due: refused ? dubaiDay(a.answeredAt) : addDays(dubaiDay(a.assignedAt), 1), urgent: refused, near: true, record: { type: 'lead', id: a.leadId, branchId: a.lead.branchId } });
  }
  for (const t of tickets) {
    const state = ticketState(t, now, today);
    if (state) add('TICKET_UNASSIGNED', `${t.id}:${state.id}`, { title: `Nobody has ticket ${t.ticketNumber}`, detail: join(state.text, t.title, t.customer?.name), due: state.due, urgent: true, record: { type: 'ticket', id: t.id, branchId: t.branchId } });
  }
  return out;
}

module.exports = { ownedFlags, managerFlags, band, score, addDays, daysBetween, RETURN_DAYS, MODULE };
