// Transfer requests: the owner asks a colleague to take a record over. It stays with the owner until it is accepted.
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const { allowedBranchIds, branchFilter } = require('../utils/branchScope');
const { claimOwner, setAccountManager, moveVouchers, currentManager, canOwn, leadCustomerId } = require('../utils/accountOwner');
const { notifyAssigned } = require('../utils/assignee');
const fail = (message, statusCode = 400) => { throw { statusCode, message }; };

const SALES = ['SUPER', 'ADMIN', 'MANAGER', 'AGENT'];
const isManager = user => ['SUPER', 'ADMIN', 'MANAGER'].includes(user.role);
const inBranch = (user, branchId) => user.role === 'SUPER' || allowedBranchIds(user).includes(branchId);
const customerName = r => r.customer?.name || r.lead?.company || [r.lead?.firstName, r.lead?.lastName].filter(Boolean).join(' ');
const LEAD_NAME = { lead: { select: { company: true, firstName: true, lastName: true } } };
const CUSTOMER_NAME = { customer: { select: { name: true } } };

// open: finished records keep the owner they had, so they cannot be transferred.
const TYPES = {
  lead: { table: 'lead', field: 'assignedToId', name: 'lead', open: { status: { notIn: ['LOST', 'ARCHIVED'] }, convertedAt: null }, revision: true,
    label: r => r.company || [r.firstName, r.lastName].filter(Boolean).join(' ') || 'Lead' },
  customer: { table: 'customer', field: 'accountManagerId', name: 'customer', open: {}, label: r => r.name },
  deal: { table: 'deal', field: 'ownerId', name: 'deal', open: { status: 'OPEN' }, include: LEAD_NAME, label: r => [r.title, customerName(r)].filter(Boolean).join(' · ') },
  quote: { table: 'quote', field: 'assignedToId', name: 'quotation', open: { status: { notIn: ['REJECTED', 'EXPIRED'] }, orderedAt: null }, include: LEAD_NAME, label: r => [r.quoteNumber, customerName(r)].filter(Boolean).join(' · ') },
  order: { table: 'salesorder', field: 'assignedToId', name: 'order', open: { status: { notIn: ['COMPLETED', 'CANCELLED'] } }, include: CUSTOMER_NAME, label: r => [r.orderNumber, customerName(r)].filter(Boolean).join(' · ') },
  contract: { table: 'amccontract', field: 'ownerId', name: 'contract', revision: true, include: CUSTOMER_NAME,
    open: { OR: [{ status: { in: ['DRAFT', 'ACTIVE'] } }, { status: 'EXPIRED', renewedTo: { is: null } }] }, label: r => [r.contractNumber, customerName(r)].filter(Boolean).join(' · ') }
};
const typeOf = name => (Object.hasOwn(TYPES, name) ? TYPES[name] : fail('This cannot be transferred', 404));

const PEOPLE = { from: { select: { id: true, name: true } }, to: { select: { id: true, name: true } }, decidedBy: { select: { id: true, name: true } } };
const view = r => ({ id: r.id, recordType: r.recordType, recordId: r.recordId, label: r.label, reason: r.reason, status: r.status, response: r.response,
  from: r.from, to: r.to, decidedBy: r.decidedBy, decidedAt: r.decidedAt, createdAt: r.createdAt });

const text = (value, message) => {
  const t = typeof value === 'string' ? value.trim() : '';
  if (!t) fail(message);
  if (t.length > 500) fail('Keep this to 500 characters');
  return t;
};

async function mayRequest(user) {
  if (!SALES.includes(user.role)) return false;
  if (user.role === 'SUPER') return true;
  const { effectivePermissions } = await require('./privilege.service').getUserPermissions(user.id);
  return effectivePermissions.transfers?.request === true;
}

// The record, when this person still owns it and it is still open.
const owned = (db, type, id, ownerId, include = undefined) => db[type.table].findFirst({ where: { id, [type.field]: ownerId, ...type.open }, ...(include ? { include } : {}) });

// A lead brings its customer's account along, unless a different person manages that account.
async function leadAccount(db, lead, ownerId) {
  const customerId = await leadCustomerId(db, lead);
  if (!customerId) return null;
  const manager = await currentManager(db, customerId);
  return !manager || manager.id === ownerId ? customerId : null;
}

/** What the record's page shows: whether it can be transferred, to whom, what is waiting and what happened before. */
async function recordTransfers(typeName, id, user) {
  const type = typeOf(typeName);
  const none = { canRequest: false, people: [], pending: null, history: [], movesAccount: false };
  const record = await prisma[type.table].findUnique({ where: { id } });
  if (!record || !inBranch(user, record.branchId)) return none;
  const mine = record[type.field] === user.id;
  if (!mine && !isManager(user)) return none;
  const rows = await prisma.transferrequest.findMany({ where: { recordType: typeName, recordId: id }, include: PEOPLE, orderBy: { createdAt: 'desc' }, take: 10 });
  const waiting = await dropStale(rows.filter(r => r.status === 'PENDING'));
  const history = rows.filter(r => r.status !== 'PENDING').map(view);
  const canRequest = Boolean(mine && await mayRequest(user) && await owned(prisma, type, id, user.id));
  if (!canRequest) return { ...none, pending: waiting[0] ? view(waiting[0]) : null, history };
  const people = await prisma.user.findMany({
    where: { isActive: true, id: { not: user.id }, role: { in: SALES }, OR: [{ role: 'SUPER' }, { branchId: record.branchId }, { allowedBranches: { some: { branchId: record.branchId } } }] },
    select: { id: true, name: true }, orderBy: { name: 'asc' }
  });
  return { canRequest, people, pending: waiting[0] ? view(waiting[0]) : null, history, movesAccount: typeName === 'customer' || (typeName === 'lead' && Boolean(await leadAccount(prisma, record, user.id))) };
}

/** Ask a colleague to take the record over. */
async function request(typeName, id, input, user) {
  const type = typeOf(typeName);
  if (!await mayRequest(user)) fail('Your role cannot send transfer requests', 403);
  const reason = text(input?.reason, 'Write a short reason');
  if (typeof input?.toId !== 'string' || !input.toId) fail('Choose who should take over');
  if (input.toId === user.id) fail('This is already yours');
  const record = await owned(prisma, type, id, user.id, type.include);
  if (!record || !inBranch(user, record.branchId)) fail(`Only an open ${type.name} that belongs to you can be transferred`, 403);
  const to = await prisma.user.findUnique({ where: { id: input.toId }, include: { allowedBranches: true } });
  if (!canOwn(to, record.branchId) || !SALES.includes(to.role)) fail('Choose an active salesperson in this branch');
  const created = await prisma.transferrequest.create({
    data: { recordType: typeName, recordId: id, label: String(type.label(record)).slice(0, 250), branchId: record.branchId, fromId: user.id, toId: to.id, reason, openKey: `${typeName}:${id}` }, include: PEOPLE
  }).catch(err => { if (err.code === 'P2002') fail('A transfer request for this is already waiting. Cancel it first.', 409); throw err; });
  await notifyAssigned(to.id, user, `${user.name || 'A colleague'} wants to transfer a ${type.name} to you`, `${created.label} · ${reason}`.slice(0, 500), created.id, 'TRANSFER');
  return view(created);
}

const close = (status, extra = {}) => ({ status, openKey: null, decidedAt: new Date(), ...extra });
const OUTDATED = 'The owner changed or it was closed before this was answered';

// Requests that no longer apply (a manager moved the record, or it was finished) are closed and left out.
async function dropStale(rows) {
  const live = [];
  for (const row of rows) {
    if (await owned(prisma, TYPES[row.recordType], row.recordId, row.fromId)) live.push(row);
    else await prisma.transferrequest.updateMany({ where: { id: row.id, status: 'PENDING' }, data: close('CANCELLED', { response: OUTDATED }) });
  }
  return live;
}

/** Waiting requests for the dashboard. Managers also see those between other people in their branch. */
async function waiting(user, req = null) {
  if (!SALES.includes(user.role)) return { incoming: [], outgoing: [], team: [] };
  const rows = await dropStale(await prisma.transferrequest.findMany({
    where: { status: 'PENDING', OR: [{ toId: user.id }, { fromId: user.id }, ...(isManager(user) ? [branchFilter(user, req)] : [])] },
    include: PEOPLE, orderBy: { createdAt: 'asc' }, take: 100
  }));
  const incoming = rows.filter(r => r.toId === user.id), outgoing = rows.filter(r => r.fromId === user.id);
  return { incoming: incoming.map(view), outgoing: outgoing.map(view), team: rows.filter(r => r.toId !== user.id && r.fromId !== user.id).map(view) };
}

// Changes the owner, following the same rules as when a manager changes it. False when it no longer belongs to the sender.
async function move(tx, row, actorId) {
  const type = TYPES[row.recordType], { recordId: id, fromId: from, toId: to } = row;
  const record = await owned(tx, type, id, from);
  if (!record) return false;
  const changed = await tx[type.table].updateMany({ where: { id, [type.field]: from, ...type.open }, data: { [type.field]: to, ...(type.revision ? { revision: { increment: 1 } } : {}) } });
  if (!changed.count) return false;
  if (row.recordType === 'customer') {
    await setAccountManager(tx, { customerId: id, userId: to, actorId, previousId: from });
    return true;
  }
  const note = `${type.name[0].toUpperCase()}${type.name.slice(1)} ${row.recordType === 'lead' ? '' : `${row.label} `}moved from ${row.from.name} to ${row.to.name}. Reason: ${row.reason}`;
  if (row.recordType === 'lead') {
    const customerId = await leadAccount(tx, record, from);
    await moveVouchers(tx, { lead: { id }, from, to });
    if (customerId) await setAccountManager(tx, { customerId, userId: to, actorId, exceptLeadId: id });
  } else await claimOwner(tx, { leadId: record.leadId || null, customerId: record.customerId || null, userId: to, actorId });
  if (row.recordType === 'contract') await tx.amcevent.create({ data: { contractId: id, actorId, kind: 'UPDATED', message: note.slice(0, 500) } });
  const leadId = row.recordType === 'lead' ? id : record.leadId;
  if (leadId) await tx.activity.createMany({ data: [{ leadId, userId: actorId, type: 'NOTE', title: 'Transfer Accepted', description: note }] });
  return true;
}

async function find(id, user) {
  const row = await prisma.transferrequest.findUnique({ where: { id }, include: PEOPLE });
  const manages = row && isManager(user) && inBranch(user, row.branchId);
  if (!row || !(manages || [row.fromId, row.toId].includes(user.id))) fail('This transfer request was not found', 404);
  if (row.status !== 'PENDING') fail('This request was already answered or cancelled. Refresh the page.', 409);
  return { row, manages };
}
const ALREADY = () => fail('This request was already answered or cancelled. Refresh the page.', 409);

/** The person asked, or a manager for them, takes the record over. */
async function accept(id, user) {
  const { row, manages } = await find(id, user);
  if (row.toId !== user.id && !manages) fail('Only the person asked can accept this', 403);
  const to = await prisma.user.findUnique({ where: { id: row.toId }, include: { allowedBranches: true } });
  if (!canOwn(to, row.branchId) || !SALES.includes(to.role)) fail(`${row.to.name} can no longer take records in this branch`, 409);
  const moved = await prisma.$transaction(async tx => {
    // Claimed first, so two people answering at once cannot both succeed.
    const claimed = await tx.transferrequest.updateMany({ where: { id, status: 'PENDING' }, data: close('ACCEPTED', { decidedById: user.id }) });
    if (!claimed.count) ALREADY();
    if (await move(tx, row, user.id)) return true;
    await tx.transferrequest.updateMany({ where: { id }, data: close('CANCELLED', { response: OUTDATED, decidedById: null }) });
    return false;
  });
  if (!moved) fail(`${OUTDATED}. The request is closed.`, 409);
  const kind = row.recordType.toUpperCase();
  await notifyAssigned(row.fromId, user, 'Transfer accepted', `${row.label} now belongs to ${row.to.name}`, row.recordId, kind);
  await notifyAssigned(row.toId, user, `A ${TYPES[row.recordType].name} was transferred to you`, row.label, row.recordId, kind);
  return { id, status: 'ACCEPTED' };
}

/** The person asked says no, with a reason. Nothing changes. */
async function decline(id, input, user) {
  const { row } = await find(id, user);
  if (row.toId !== user.id) fail('Only the person asked can decline this', 403);
  const response = text(input?.reason, 'Write a short reason for declining');
  const done = await prisma.transferrequest.updateMany({ where: { id, status: 'PENDING' }, data: close('DECLINED', { response, decidedById: user.id }) });
  if (!done.count) ALREADY();
  await notifyAssigned(row.fromId, user, 'Transfer declined', `${row.label} stays with you · ${response}`.slice(0, 500), row.recordId, row.recordType.toUpperCase());
  return { id, status: 'DECLINED' };
}

/** The sender, or a manager, withdraws a waiting request. */
async function cancel(id, user) {
  const { row, manages } = await find(id, user);
  if (row.fromId !== user.id && !manages) fail('Only the sender or a manager can cancel this', 403);
  const done = await prisma.transferrequest.updateMany({ where: { id, status: 'PENDING' }, data: close('CANCELLED', { decidedById: user.id }) });
  if (!done.count) ALREADY();
  await notifyAssigned(row.toId, user, 'Transfer request cancelled', row.label, id, 'TRANSFER');
  await notifyAssigned(row.fromId, user, 'Transfer request cancelled', `${row.label} stays with you`, row.recordId, row.recordType.toUpperCase());
  return { id, status: 'CANCELLED' };
}

module.exports = { recordTransfers, request, waiting, accept, decline, cancel };
