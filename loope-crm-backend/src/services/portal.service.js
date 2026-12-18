// Customer portal — what a signed-in customer contact can see and do.
// Every query is limited to the contact's own customer (req.portal.customerId).
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const tickets = require('./ticket.service');
const settingsService = require('./ticketSettings.service');
const contracts = require('./contract.service');
const files = require('../utils/ticketFiles');
const amc = require('../utils/amc');
const { slaDates } = require('../utils/ticketSla');

const fail = (message, statusCode = 400) => { throw { statusCode, message }; };
const OPEN = ['NEW', 'ASSIGNED', 'SCHEDULED', 'IN_PROGRESS', 'ON_HOLD', 'REOPENED'];
const PORTAL_TYPES = ['INSTALLATION', 'SUPPORT', 'AMC_CALL', 'PPM'];
const VISIBLE_CONTRACTS = ['ACTIVE', 'EXPIRED', 'RENEWED'];
const text = (v, max, label, required = false) => {
  if (v == null || v === '') { if (required) fail(`${label} is required`); return null; }
  if (typeof v !== 'string' || v.trim().length > max) fail(`${label} must be text up to ${max} characters`);
  const t = v.trim(); if (required && !t) fail(`${label} is required`); return t || null;
};
const firstName = n => String(n || '').split(' ')[0] || 'Engineer';

// Statuses in customer language.
const STATUS = { NEW: 'Received', ASSIGNED: 'Assigned to an engineer', SCHEDULED: 'Visit scheduled', IN_PROGRESS: 'In progress', ON_HOLD: 'On hold',
  REOPENED: 'Reopened', RESOLVED: 'Resolved — please confirm', CLOSED: 'Closed', CANCELLED: 'Cancelled' };

async function me(portal) {
  const c = portal.contact;
  return { id: c.id, name: c.name, email: c.email, customer: { name: c.customer.name, company: c.customer.company } };
}

// ─── Contracts ───────────────────────────────────────────────────────────────
async function listContracts(portal) {
  const list = await prisma.amccontract.findMany({ where: { customerId: portal.customerId, status: { in: VISIBLE_CONTRACTS } }, orderBy: [{ status: 'asc' }, { endDate: 'desc' }] });
  return Promise.all(list.map(async c => ({ id: c.id, contractNumber: c.contractNumber, title: c.title, status: amc.displayStatus(c), startDate: c.startDate, endDate: c.endDate,
    coverage: c.coverage, usage: amc.usageSummary(c, await contracts.usageFor(c.id)) })));
}

async function ownContract(portal, id) {
  const c = await prisma.amccontract.findFirst({ where: { id: String(id || ''), customerId: portal.customerId, status: { in: VISIBLE_CONTRACTS } } });
  if (!c) fail('Contract not found', 404);
  return c;
}

async function getContract(portal, id) {
  const c = await ownContract(portal, id);
  const [assets, schedule, calls, usage] = await Promise.all([
    prisma.amccontractasset.findMany({ where: { contractId: c.id }, select: { id: true, description: true, quantity: true, serialNumber: true, location: true }, orderBy: { createdAt: 'asc' } }),
    prisma.amcschedule.findMany({ where: { contractId: c.id }, select: { visitNo: true, dueDate: true, doneAt: true, ticket: { select: { id: true, ticketNumber: true, status: true } } }, orderBy: { visitNo: 'asc' } }),
    prisma.ticket.findMany({ where: { contractId: c.id, type: { in: ['AMC_CALL', 'PPM'] }, status: { not: 'CANCELLED' } }, orderBy: { createdAt: 'desc' },
      select: { id: true, ticketNumber: true, type: true, title: true, status: true, createdAt: true, resolvedAt: true, isBillable: true,
        visits: { where: { status: 'COMPLETED' }, select: { id: true, checkOutAt: true, engineer: { select: { name: true } } }, orderBy: { checkOutAt: 'desc' } } } }),
    contracts.usageFor(c.id)
  ]);
  return { id: c.id, contractNumber: c.contractNumber, title: c.title, status: amc.displayStatus(c), startDate: c.startDate, endDate: c.endDate, coverage: c.coverage,
    callsAllowed: c.callsAllowed, ppmVisits: c.ppmVisits, siteAddress: c.siteAddress, usage: amc.usageSummary(c, usage), assets,
    schedule: schedule.map(v => ({ visitNo: v.visitNo, dueDate: v.dueDate, doneAt: v.doneAt, ticket: v.ticket })),
    calls: calls.map(t => ({ id: t.id, ticketNumber: t.ticketNumber, type: t.type, title: t.title, status: t.status, statusLabel: STATUS[t.status], createdAt: t.createdAt, resolvedAt: t.resolvedAt, billable: t.isBillable,
      visits: t.visits.map(v => ({ id: v.id, at: v.checkOutAt, engineer: firstName(v.engineer?.name) })) })) };
}

async function contractPdf(portal, id, kind) {
  const c = await ownContract(portal, id);
  return contracts.contractPdfFor(c.id, kind);
}

// ─── Tickets ─────────────────────────────────────────────────────────────────
async function ownTicket(portal, id, include = {}) {
  const t = await prisma.ticket.findFirst({ where: { id: String(id || ''), customerId: portal.customerId, type: { in: PORTAL_TYPES } }, include });
  if (!t) fail('Ticket not found', 404);
  return t;
}

async function listTickets(portal, query) {
  const where = { customerId: portal.customerId, type: { in: PORTAL_TYPES } };
  if (query.state === 'open') where.status = { in: [...OPEN, 'RESOLVED'] };
  if (query.state === 'closed') where.status = { in: ['CLOSED', 'CANCELLED'] };
  const items = await prisma.ticket.findMany({ where, orderBy: { updatedAt: 'desc' }, take: 100,
    select: { id: true, ticketNumber: true, type: true, title: true, status: true, priority: true, createdAt: true, updatedAt: true, resolvedAt: true,
      contract: { select: { contractNumber: true } }, visits: { where: { status: { in: ['SCHEDULED', 'CHECKED_IN'] } }, select: { scheduledAt: true, status: true }, orderBy: { scheduledAt: 'asc' }, take: 1 } } });
  return items.map(t => ({ ...t, statusLabel: STATUS[t.status], nextVisit: t.visits[0] || null, visits: undefined }));
}

async function getTicket(portal, id) {
  const t = await ownTicket(portal, id, {
    contract: { select: { id: true, contractNumber: true, title: true } }, contractAsset: { select: { description: true, serialNumber: true, location: true } },
    comments: { where: { isInternal: false }, include: { author: { select: { name: true } }, portalContact: { select: { name: true } } }, orderBy: { createdAt: 'asc' } },
    visits: { where: { status: { not: 'CANCELLED' } }, include: { engineer: { select: { name: true } } }, orderBy: { scheduledAt: 'asc' } },
    attachments: { select: { id: true, kind: true, fileName: true, createdAt: true, portalContactId: true }, orderBy: { createdAt: 'asc' } },
    portalContact: { select: { name: true } }
  });
  const settings = await settingsService.getSettings();
  const closedRecently = t.status === 'CLOSED' && t.closedAt && Date.now() - new Date(t.closedAt).getTime() <= Math.max(settings.autoCloseDays, 7) * 86400000;
  return {
    id: t.id, ticketNumber: t.ticketNumber, type: t.type, title: t.title, description: t.description, status: t.status, statusLabel: STATUS[t.status], priority: t.priority,
    createdAt: t.createdAt, resolvedAt: t.resolvedAt, closedAt: t.closedAt, siteAddress: t.siteAddress, contract: t.contract, equipment: t.contractAsset, raisedBy: t.portalContact?.name || null,
    isBillable: t.isBillable, csatRating: t.csatRating, csatComment: t.csatComment,
    comments: t.comments.map(c => ({ id: c.id, body: c.body, createdAt: c.createdAt, from: c.portalContactId ? 'customer' : 'staff', name: c.portalContact?.name || c.author?.name || 'Looppe' })),
    visits: t.visits.map(v => ({ id: v.id, scheduledAt: v.scheduledAt, status: v.status, engineer: firstName(v.engineer?.name), checkInAt: v.checkInAt, checkOutAt: v.checkOutAt,
      outcome: v.outcome, workDone: v.status === 'COMPLETED' ? v.workDone : null, report: v.status === 'COMPLETED' })),
    photos: t.attachments.map(a => ({ id: a.id, kind: a.kind, fileName: a.fileName, createdAt: a.createdAt, mine: !!a.portalContactId })),
    can: { reply: !['CLOSED', 'CANCELLED'].includes(t.status), confirm: t.status === 'RESOLVED', reopen: t.status === 'RESOLVED' || closedRecently,
      rate: ['RESOLVED', 'CLOSED'].includes(t.status) && t.csatRating == null }
  };
}

// The staff member who owns a portal ticket: the account manager, the contract owner, or a branch admin.
async function ownerFor(customer, contract) {
  for (const id of [customer.accountManagerId, contract?.ownerId]) {
    if (id && (await prisma.user.findUnique({ where: { id }, select: { isActive: true } }))?.isActive) return id;
  }
  const admin = await prisma.user.findFirst({ where: { isActive: true, role: { in: ['ADMIN', 'SUPER'] }, OR: [{ branchId: customer.branchId }, { role: 'SUPER' }] }, orderBy: { role: 'asc' }, select: { id: true } });
  if (!admin) fail('We could not route your request. Please call us.', 503);
  return admin.id;
}

async function createTicket(portal, input) {
  if (!input || Object.keys(input).some(k => !['type', 'contractId', 'contractAssetId', 'title', 'description', 'priority'].includes(k))) fail('Invalid request');
  if (!['SUPPORT', 'AMC_CALL'].includes(input.type)) fail('Choose support or an AMC call');
  const customer = await prisma.customer.findUnique({ where: { id: portal.customerId } });
  const title = text(input.title, 200, 'Subject', true);
  const description = text(input.description, 5000, 'Description', true);
  let priority = input.priority || 'MEDIUM';
  if (!['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'].includes(priority)) fail('Choose how urgent it is');
  let contract = null, asset = null, billable = false, note = null;
  if (input.type === 'AMC_CALL') {
    contract = await ownContract(portal, input.contractId);
    const today = amc.dubaiToday();
    if (contract.status !== 'ACTIVE' || amc.key(contract.startDate) > today || amc.key(contract.endDate) < today) fail('This contract is not active. Please contact us to renew it.', 409);
    if (input.contractAssetId) {
      asset = await prisma.amccontractasset.findFirst({ where: { id: input.contractAssetId, contractId: contract.id } });
      if (!asset) fail('That equipment is not on this contract');
    }
    // Calls beyond the allowance are accepted as billable; staff can still override.
    if (contract.callsAllowed != null) {
      const [used, open] = await Promise.all([
        prisma.amcusage.count({ where: { contractId: contract.id, kind: 'CALL', billable: false } }),
        prisma.ticket.count({ where: { contractId: contract.id, type: 'AMC_CALL', isBillable: false, status: { in: OPEN } } })
      ]);
      if (used + open >= contract.callsAllowed) { billable = true; note = `Raised from the portal after the ${contract.callsAllowed} included calls were used; billable${contract.extraCallRate != null ? ` at ${Number(contract.extraCallRate).toFixed(2)}` : ''}`; }
    }
  }
  const ruled = await require('./serviceRule.service').evaluate({ type: input.type, source: 'PORTAL', priority, category: null, customerId: customer.id, contractId: contract?.id || null, title, description, assignedToId: null });
  priority = ruled.draft.priority;
  const settings = await settingsService.getSettings();
  const sc = tickets.slaConfig(settings, contract, priority);
  const now = new Date();
  const due = slaDates(now, sc.target, sc.hours, settings.warnPercent);
  const branchId = contract?.branchId || customer.branchId;
  let assignedToId = null;
  if (ruled.draft.ruleAssignee && await tickets.canWorkTicket(ruled.draft.ruleAssignee, branchId, contract?.id || null)) assignedToId = ruled.draft.ruleAssignee;
  else if (contract?.defaultEngineerId && await tickets.canWorkTicket(contract.defaultEngineerId, branchId, contract.id)) assignedToId = contract.defaultEngineerId;
  else assignedToId = await settingsService.nextRoundRobin(input.type, id => tickets.canWorkTicket(id, branchId, contract?.id || null));
  const createdById = await ownerFor(customer, contract);
  const c = portal.contact;
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      const ticket = await prisma.$transaction(async tx => tx.ticket.create({ data: {
        ticketNumber: await tickets.nextNumber(tx, now), type: input.type, title, description, priority, source: 'PORTAL', status: assignedToId ? 'ASSIGNED' : 'NEW',
        category: ruled.draft.category || null, branchId, customerId: customer.id, leadId: customer.leadId || null, contractId: contract?.id || null, contractAssetId: asset?.id || null,
        serialNumber: asset?.serialNumber || null, siteAddress: contract?.siteAddress || customer.shippingAddress || null,
        contactName: c.name, contactPhone: c.phone || null, contactEmail: c.email, portalContactId: c.id, assignedToId, createdById,
        isBillable: billable, warrantyStatus: contract ? 'AMC' : null, ...due,
        events: { create: [{ kind: 'CREATED', message: `Raised by ${c.name} in the customer portal` }, ...(note ? [{ kind: 'ALLOWANCE', message: note }] : []),
          ...(assignedToId ? [{ kind: 'ASSIGNED', message: contract?.defaultEngineerId === assignedToId ? "Assigned to the contract's default engineer" : 'Assigned automatically (round-robin)' }] : [])] } } }));
      await require('./serviceRule.service').record(ticket, ruled);
      const people = new Set([createdById, assignedToId, ...(await tickets.managersFor(branchId))].filter(Boolean));
      for (const u of people) await tickets.notify(u, 'New request from the customer portal', `${ticket.ticketNumber} · ${customer.name} · ${title}`, ticket.id);
      return { id: ticket.id, ticketNumber: ticket.ticketNumber, billable };
    } catch (err) { if (err.code !== 'P2002') throw err; }
  }
  fail('Please try again.', 409);
}

async function addComment(portal, id, input) {
  const t = await ownTicket(portal, id);
  if (['CLOSED', 'CANCELLED'].includes(t.status)) fail('This ticket is closed. Reopen it or raise a new one.', 409);
  const body = text(input?.body, 5000, 'Message', true);
  const comment = await prisma.ticketcomment.create({ data: { ticketId: t.id, portalContactId: portal.contact.id, body, isInternal: false } });
  await prisma.ticket.update({ where: { id: t.id }, data: { updatedAt: new Date() } });
  for (const u of new Set([t.assignedToId, t.createdById].filter(Boolean))) await tickets.notify(u, 'Customer replied', `${t.ticketNumber} · ${body.slice(0, 100)}`, t.id);
  return { id: comment.id };
}

async function addPhoto(portal, id, file) {
  const t = await ownTicket(portal, id);
  if (['CLOSED', 'CANCELLED'].includes(t.status)) fail('This ticket is closed', 409);
  if (await prisma.ticketattachment.count({ where: { ticketId: t.id, portalContactId: { not: null } } }) >= 10) fail('Up to 10 photos per request');
  const info = files.inspectPhoto(file);
  const storedName = await files.store(file.buffer, info.ext);
  try {
    const a = await prisma.ticketattachment.create({ data: { ticketId: t.id, kind: 'CUSTOMER', fileName: info.fileName, storedName, mimeType: info.mimeType, size: info.size, portalContactId: portal.contact.id } });
    return { id: a.id };
  } catch (err) { await files.remove(storedName); throw err; }
}

async function photoFile(portal, attachmentId) {
  const a = await prisma.ticketattachment.findUnique({ where: { id: String(attachmentId || '') }, include: { ticket: { select: { customerId: true, type: true } } } });
  if (!a || a.ticket.customerId !== portal.customerId || !PORTAL_TYPES.includes(a.ticket.type)) fail('Photo not found', 404);
  return { path: files.filePath(a.storedName), mimeType: a.mimeType, fileName: a.fileName };
}

async function visitReport(portal, visitId) {
  const v = await prisma.ticketvisit.findUnique({ where: { id: String(visitId || '') }, include: { ticket: { select: { customerId: true, type: true } } } });
  if (!v || v.ticket.customerId !== portal.customerId || !PORTAL_TYPES.includes(v.ticket.type) || v.status !== 'COMPLETED') fail('Report not found', 404);
  // Rendered as a staff-independent document: same content the engineer handed over.
  const full = await prisma.ticketvisit.findUnique({ where: { id: v.id }, include: {
    engineer: { select: { name: true, companyName: true } }, parts: { orderBy: { createdAt: 'asc' } },
    attachments: { where: { mimeType: { in: ['image/jpeg', 'image/png'] } }, orderBy: { createdAt: 'asc' }, take: 6 },
    ticket: { include: { customer: { select: { name: true, company: true } }, contract: { select: { contractNumber: true, title: true } }, contractAsset: true, product: { select: { name: true } } } } } });
  const company = require('./companyProfile.service');
  const issuer = await company.getProfile();
  const { render } = await require('./documentTemplates.service').resolveRenderer('service_report');
  const buffer = await render({ visit: full, ticket: full.ticket, issuer, logo: await company.logoPath(issuer), photoPath: n => files.filePath(n), signaturePath: full.signatureFile ? files.filePath(full.signatureFile) : null });
  return { number: full.ticket.ticketNumber, buffer };
}

function rating(input) {
  if (input?.rating == null) return null;
  const r = Number(input.rating);
  if (!Number.isInteger(r) || r < 1 || r > 5) fail('Rate from 1 to 5 stars');
  return r;
}

// The customer confirms the fix (closing the ticket) and may rate the service.
async function confirmTicket(portal, id, input) {
  const t = await ownTicket(portal, id);
  if (t.status !== 'RESOLVED') fail('Only a resolved ticket can be confirmed', 409);
  const r = rating(input); const comment = text(input?.comment, 2000, 'Comment');
  const now = new Date();
  const saved = await prisma.ticket.updateMany({ where: { id: t.id, status: 'RESOLVED' }, data: { status: 'CLOSED', closedAt: now, customerConfirmedAt: now, revision: { increment: 1 },
    ...(r != null && t.csatRating == null ? { csatRating: r, csatComment: comment, csatAt: now } : {}) } });
  if (saved.count !== 1) fail('This ticket changed. Refresh the page.', 409);
  await prisma.ticketevent.create({ data: { ticketId: t.id, kind: 'STATUS', message: `Resolved → Closed · confirmed by ${portal.contact.name} in the portal${r ? ` · rated ${r}/5` : ''}` } });
  for (const u of new Set([t.assignedToId, t.createdById].filter(Boolean))) await tickets.notify(u, 'Customer confirmed the fix', `${t.ticketNumber}${r ? ` · rated ${r}/5` : ''}`, t.id);
  return getTicket(portal, t.id);
}

async function rateTicket(portal, id, input) {
  const t = await ownTicket(portal, id);
  if (!['RESOLVED', 'CLOSED'].includes(t.status)) fail('You can rate once the work is done', 409);
  if (t.csatRating != null) fail('You have already rated this ticket', 409);
  const r = rating(input); if (r == null) fail('Rate from 1 to 5 stars');
  await prisma.ticket.update({ where: { id: t.id }, data: { csatRating: r, csatComment: text(input?.comment, 2000, 'Comment'), csatAt: new Date() } });
  await prisma.ticketevent.create({ data: { ticketId: t.id, kind: 'CSAT', message: `${portal.contact.name} rated the service ${r}/5` } });
  return getTicket(portal, t.id);
}

async function reopenTicket(portal, id, input) {
  const t = await ownTicket(portal, id);
  const settings = await settingsService.getSettings();
  const recent = t.status === 'CLOSED' && t.closedAt && Date.now() - new Date(t.closedAt).getTime() <= Math.max(settings.autoCloseDays, 7) * 86400000;
  if (t.status !== 'RESOLVED' && !recent) fail('This ticket can no longer be reopened. Please raise a new one.', 409);
  const reason = text(input?.reason, 2000, 'What is still wrong', true);
  const saved = await prisma.ticket.updateMany({ where: { id: t.id, status: t.status }, data: { status: 'REOPENED', resolvedAt: null, closedAt: null, customerConfirmedAt: null, revision: { increment: 1 } } });
  if (saved.count !== 1) fail('This ticket changed. Refresh the page.', 409);
  await prisma.ticketcomment.create({ data: { ticketId: t.id, portalContactId: portal.contact.id, body: `Reopened: ${reason}`, isInternal: false } });
  await prisma.ticketevent.create({ data: { ticketId: t.id, kind: 'STATUS', message: `${t.status === 'CLOSED' ? 'Closed' : 'Resolved'} → Reopened by ${portal.contact.name} in the portal · ${reason}` } });
  for (const u of new Set([t.assignedToId, t.createdById, ...(await tickets.managersFor(t.branchId))].filter(Boolean))) await tickets.notify(u, 'Customer reopened a ticket', `${t.ticketNumber} · ${reason.slice(0, 100)}`, t.id);
  return getTicket(portal, t.id);
}

module.exports = { me, listContracts, getContract, contractPdf, listTickets, getTicket, createTicket, addComment, addPhoto, photoFile, visitReport, confirmTicket, rateTicket, reopenTicket, STATUS };
