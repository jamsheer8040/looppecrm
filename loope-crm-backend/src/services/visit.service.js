// Field visits — phase 3 of docs/TICKET-MANAGEMENT-PLAN.md.
// A visit is one engineer trip for a ticket: scheduled → checked in → completed (or cancelled).
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const tickets = require('./ticket.service');
const files = require('../utils/ticketFiles');
const { branchFilter } = require('../utils/branchScope');

const fail = (message, statusCode = 400) => { throw { statusCode, message }; };
const person = { select: { id: true, name: true, role: true, companyName: true } };
const OPEN = ['NEW', 'ASSIGNED', 'SCHEDULED', 'IN_PROGRESS', 'ON_HOLD', 'REOPENED'];
const text = (v, max, label, required = false) => {
  if (v == null || v === '') { if (required) fail(`${label} is required`); return null; }
  if (typeof v !== 'string' || v.trim().length > max) fail(`${label} must be text up to ${max} characters`);
  const t = v.trim(); if (required && !t) fail(`${label} is required`); return t || null;
};
const coord = (v, max) => { if (v == null || v === '') return null; const n = Number(v); if (!Number.isFinite(n) || Math.abs(n) > max) fail('Location is invalid'); return Math.round(n * 1e6) / 1e6; };
const when = v => { const d = new Date(v); if (!v || Number.isNaN(d.getTime())) fail('Choose the visit date and time'); return d; };
const isManager = user => ['SUPER', 'ADMIN', 'MANAGER'].includes(user.role);

// The visit, after checking the user can see its ticket.
async function loadVisit(visitId, user, action = 'view') {
  const visit = await prisma.ticketvisit.findUnique({ where: { id: String(visitId || '') } });
  if (!visit) fail('Visit not found', 404);
  const { ticket, permissions } = await tickets.load(visit.ticketId, user, action, {});
  return { visit, ticket, permissions };
}
// Check-in, parts, photos and check-out are done by the visit's engineer (managers may help).
function assertEngineer(visit, user) { if (visit.engineerId !== user.id && !isManager(user)) fail('Only the engineer on this visit can update it', 403); }

// ─── Scheduling ──────────────────────────────────────────────────────────────
async function scheduleVisit(ticketId, input, user) {
  const { ticket, permissions } = await tickets.load(ticketId, user, 'edit', {});
  if (!OPEN.includes(ticket.status)) fail('Only open tickets can be scheduled', 409);
  const engineerId = input?.engineerId || user.id;
  if (engineerId !== user.id && !permissions.assign) fail('Ticket assignment permission required', 403);
  if (!await tickets.canWorkTicket(engineerId, ticket.branchId, ticket.contractId)) fail('This engineer cannot work tickets for this branch or contract');
  const scheduledAt = when(input?.scheduledAt);
  const durationMins = Number(input?.durationMins ?? 60);
  if (!Number.isInteger(durationMins) || durationMins < 15 || durationMins > 1440) fail('Duration must be 15 minutes to 24 hours');
  const engineer = await prisma.user.findUnique({ where: { id: engineerId }, select: { name: true } });
  const visit = await prisma.ticketvisit.create({ data: { ticketId, engineerId, createdById: user.id, scheduledAt, durationMins, notes: text(input?.notes, 2000, 'Notes') } });
  // The engineer becomes the ticket's assignee when it has none.
  const data = { scheduledAt, ...(ticket.assignedToId ? {} : { assignedToId: engineerId }), ...(['NEW', 'ASSIGNED', 'REOPENED'].includes(ticket.status) ? { status: 'SCHEDULED' } : {}), revision: { increment: 1 } };
  await prisma.ticket.update({ where: { id: ticketId }, data });
  await prisma.ticketevent.create({ data: { ticketId, actorId: user.id, kind: 'VISIT', message: `Visit scheduled for ${scheduledAt.toISOString()} with ${engineer?.name}` } });
  if (engineerId !== user.id) await tickets.notify(engineerId, 'Visit scheduled', `${ticket.ticketNumber} · ${ticket.title}`, ticketId);
  return visit;
}

async function rescheduleVisit(visitId, input, user) {
  const { visit, ticket, permissions } = await loadVisit(visitId, user, 'edit');
  if (visit.status !== 'SCHEDULED') fail('Only a scheduled visit can be changed', 409);
  const data = {};
  if (input?.scheduledAt) data.scheduledAt = when(input.scheduledAt);
  if (input?.durationMins != null) { const d = Number(input.durationMins); if (!Number.isInteger(d) || d < 15 || d > 1440) fail('Duration must be 15 minutes to 24 hours'); data.durationMins = d; }
  if (input?.engineerId && input.engineerId !== visit.engineerId) {
    if (!permissions.assign) fail('Ticket assignment permission required', 403);
    if (!await tickets.canWorkTicket(input.engineerId, ticket.branchId, ticket.contractId)) fail('This engineer cannot work tickets for this branch or contract');
    data.engineerId = input.engineerId;
  }
  if (!Object.keys(data).length) return visit;
  const saved = await prisma.ticketvisit.updateMany({ where: { id: visit.id, revision: visit.revision, status: 'SCHEDULED' }, data: { ...data, revision: { increment: 1 } } });
  if (saved.count !== 1) fail('This visit changed. Refresh it before saving.', 409);
  if (data.scheduledAt) await prisma.ticket.update({ where: { id: ticket.id }, data: { scheduledAt: data.scheduledAt } });
  await prisma.ticketevent.create({ data: { ticketId: ticket.id, actorId: user.id, kind: 'VISIT', message: `Visit rescheduled${data.scheduledAt ? ` to ${data.scheduledAt.toISOString()}` : ''}${data.engineerId ? ' with another engineer' : ''}` } });
  if (data.engineerId) await tickets.notify(data.engineerId, 'Visit assigned to you', `${ticket.ticketNumber} · ${ticket.title}`, ticket.id);
  return prisma.ticketvisit.findUnique({ where: { id: visit.id } });
}

async function cancelVisit(visitId, input, user) {
  const { visit, ticket } = await loadVisit(visitId, user, 'edit');
  if (visit.status !== 'SCHEDULED') fail('Only a scheduled visit can be cancelled', 409);
  const reason = text(input?.reason, 1000, 'Reason', true);
  await prisma.ticketvisit.update({ where: { id: visit.id }, data: { status: 'CANCELLED', notes: [visit.notes, `Cancelled: ${reason}`].filter(Boolean).join('\n'), revision: { increment: 1 } } });
  await prisma.ticketevent.create({ data: { ticketId: ticket.id, actorId: user.id, kind: 'VISIT', message: `Visit cancelled · ${reason}` } });
  return { cancelled: true };
}

// ─── On site ─────────────────────────────────────────────────────────────────
async function checkIn(visitId, input, user) {
  const { visit, ticket } = await loadVisit(visitId, user, 'edit');
  assertEngineer(visit, user);
  if (visit.status !== 'SCHEDULED') fail('This visit is not waiting for check-in', 409);
  if (['RESOLVED', 'CLOSED', 'CANCELLED'].includes(ticket.status)) fail('The ticket is already closed', 409);
  const r = await prisma.ticketvisit.updateMany({ where: { id: visit.id, status: 'SCHEDULED' }, data: { status: 'CHECKED_IN', checkInAt: new Date(), checkInLat: coord(input?.lat, 90), checkInLng: coord(input?.lng, 180), revision: { increment: 1 } } });
  if (r.count !== 1) fail('This visit changed. Refresh it.', 409);
  if (ticket.status !== 'IN_PROGRESS') await tickets.moveTicket(ticket.id, 'IN_PROGRESS', null, user);
  await prisma.ticketevent.create({ data: { ticketId: ticket.id, actorId: user.id, kind: 'VISIT', message: `Checked in on site${input?.lat != null ? ' (location recorded)' : ' (no location shared)'}` } });
  return prisma.ticketvisit.findUnique({ where: { id: visit.id } });
}

async function addPart(visitId, input, user) {
  const { visit, ticket } = await loadVisit(visitId, user, 'edit');
  assertEngineer(visit, user);
  if (visit.status !== 'CHECKED_IN') fail('Check in before recording parts', 409);
  const quantity = Number(input?.quantity ?? 1);
  if (!Number.isFinite(quantity) || quantity <= 0 || quantity > 100000) fail('Enter a quantity');
  if (input?.productId && !await prisma.product.findUnique({ where: { id: input.productId } })) fail('Select a valid product');
  return prisma.ticketpart.create({ data: { ticketId: ticket.id, visitId: visit.id, productId: input?.productId || null, description: text(input?.description, 300, 'Part description', true),
    quantity: Math.round(quantity * 100) / 100, billable: !!input?.billable, createdById: user.id } });
}

async function removePart(partId, user) {
  const part = await prisma.ticketpart.findUnique({ where: { id: String(partId || '') } });
  if (!part || !part.visitId) fail('Part not found', 404);
  const { visit } = await loadVisit(part.visitId, user, 'edit');
  assertEngineer(visit, user);
  if (visit.status !== 'CHECKED_IN') fail('Parts are locked after check-out', 409);
  await prisma.ticketpart.delete({ where: { id: part.id } });
  return { deleted: true };
}

async function addPhoto(visitId, file, kind, user) {
  const { visit, ticket } = await loadVisit(visitId, user, 'edit');
  assertEngineer(visit, user);
  if (!['SCHEDULED', 'CHECKED_IN'].includes(visit.status)) fail('Photos can be added until check-out', 409);
  if (!['BEFORE', 'AFTER', 'OTHER'].includes(kind)) fail('Choose before, after or other');
  if (await prisma.ticketattachment.count({ where: { visitId: visit.id } }) >= 20) fail('Up to 20 photos per visit');
  const info = files.inspectPhoto(file);
  const storedName = await files.store(file.buffer, info.ext);
  try {
    return await prisma.ticketattachment.create({ data: { ticketId: ticket.id, visitId: visit.id, kind, fileName: info.fileName, storedName, mimeType: info.mimeType, size: info.size, uploadedById: user.id },
      select: { id: true, visitId: true, kind: true, fileName: true, mimeType: true, size: true, createdAt: true } });
  } catch (err) { await files.remove(storedName); throw err; }
}

async function removePhoto(attachmentId, user) {
  const a = await prisma.ticketattachment.findUnique({ where: { id: String(attachmentId || '') } });
  if (!a || !a.visitId) fail('Photo not found', 404);
  const { visit } = await loadVisit(a.visitId, user, 'edit');
  if (a.uploadedById !== user.id && !isManager(user)) fail('Only the person who added the photo can remove it', 403);
  if (visit.status === 'COMPLETED') fail('Photos are locked after check-out', 409);
  await prisma.ticketattachment.delete({ where: { id: a.id } });
  await files.remove(a.storedName);
  return { deleted: true };
}

// Streams a photo after checking ticket access.
async function photoFile(attachmentId, user) {
  const a = await prisma.ticketattachment.findUnique({ where: { id: String(attachmentId || '') } });
  if (!a) fail('Photo not found', 404);
  await tickets.load(a.ticketId, user, 'view', {});
  return { path: files.filePath(a.storedName), mimeType: a.mimeType, fileName: a.fileName };
}

async function checkOut(visitId, input, user) {
  const { visit, ticket } = await loadVisit(visitId, user, 'edit');
  assertEngineer(visit, user);
  if (visit.status !== 'CHECKED_IN') fail('Check in before checking out', 409);
  const workDone = text(input?.workDone, 5000, 'Work done', true);
  const outcome = input?.outcome;
  if (!['RESOLVED', 'FOLLOW_UP'].includes(outcome)) fail('Say whether the issue is resolved or needs another visit');
  const signedByName = text(input?.signedByName, 150, 'Customer name');
  let signatureFile = null;
  if (input?.signature) {
    if (!signedByName) fail('Enter the name of the person signing');
    signatureFile = await files.store(files.signatureBuffer(input.signature), '.png');
  }
  try {
    const r = await prisma.ticketvisit.updateMany({ where: { id: visit.id, status: 'CHECKED_IN' }, data: { status: 'COMPLETED', checkOutAt: new Date(), checkOutLat: coord(input?.lat, 90), checkOutLng: coord(input?.lng, 180),
      workDone, outcome, signedByName, signatureFile, revision: { increment: 1 } } });
    if (r.count !== 1) fail('This visit changed. Refresh it.', 409);
  } catch (err) { await files.remove(signatureFile); throw err; }
  await prisma.ticketevent.create({ data: { ticketId: ticket.id, actorId: user.id, kind: 'VISIT', message: `Checked out · ${outcome === 'RESOLVED' ? 'issue resolved' : 'another visit needed'}${signedByName ? ` · signed by ${signedByName}` : ''}` } });
  // A resolved visit resolves the ticket (and counts AMC usage); otherwise it stays in progress for the next visit.
  if (outcome === 'RESOLVED') await tickets.moveTicket(ticket.id, 'RESOLVED', workDone, user);
  else if (ticket.createdById !== user.id) await tickets.notify(ticket.createdById, 'Another visit needed', `${ticket.ticketNumber} · ${workDone.slice(0, 100)}`, ticket.id);
  const stars = require('./incentiveStars.service');
  await stars.awardSafe({
    userId: visit.engineerId,
    branchId: ticket.branchId,
    ruleKey: 'VISIT_COMPLETED',
    title: `Visit completed for ${ticket.ticketNumber}`,
    sourceType: 'VISIT',
    sourceId: visit.id,
    dedupeKey: `VISIT_COMPLETED:${visit.id}`
  });
  if (signatureFile) {
    await stars.awardSafe({
      userId: visit.engineerId,
      branchId: ticket.branchId,
      ruleKey: 'VISIT_SIGNED',
      title: `Signed service report (${ticket.ticketNumber})`,
      sourceType: 'VISIT',
      sourceId: visit.id,
      dedupeKey: `VISIT_SIGNED:${visit.id}`
    });
  }
  return prisma.ticketvisit.findUnique({ where: { id: visit.id } });
}

// One visit with its ticket, parts and photos, for the engineer's job screen.
async function getVisit(visitId, user) {
  const { visit } = await loadVisit(visitId, user, 'view');
  const full = await prisma.ticketvisit.findUnique({ where: { id: visit.id }, include: { engineer: person,
    parts: { include: { product: { select: { id: true, name: true } } }, orderBy: { createdAt: 'asc' } },
    attachments: { select: { id: true, kind: true, fileName: true, mimeType: true, size: true, createdAt: true, uploadedById: true }, orderBy: { createdAt: 'asc' } } } });
  const ticket = await tickets.getTicket(visit.ticketId, user);
  const { comments, events, visits, parts, attachments, ...summary } = ticket;
  return { ...full, signatureFile: undefined, signed: !!full.signatureFile, ticket: summary, canWork: full.engineerId === user.id || isManager(user) };
}

// ─── Engineer app and dispatch ───────────────────────────────────────────────
const jobInclude = { ticket: { select: { id: true, ticketNumber: true, title: true, type: true, priority: true, status: true, siteAddress: true, contactName: true, contactPhone: true,
  resolutionDueAt: true, customer: { select: { name: true } }, contract: { select: { contractNumber: true } } } } };

async function myJobs(user) {
  await tickets.rules(user, 'view');
  const now = new Date();
  const dayStart = new Date(`${new Date(now.getTime() + 4 * 3600000).toISOString().slice(0, 10)}T00:00:00+04:00`);
  const [active, upcoming, recent, unscheduled] = await Promise.all([
    prisma.ticketvisit.findMany({ where: { engineerId: user.id, status: 'CHECKED_IN' }, include: jobInclude, orderBy: { checkInAt: 'asc' } }),
    prisma.ticketvisit.findMany({ where: { engineerId: user.id, status: 'SCHEDULED', scheduledAt: { gte: new Date(dayStart.getTime() - 7 * 86400000) } }, include: jobInclude, orderBy: { scheduledAt: 'asc' }, take: 50 }),
    prisma.ticketvisit.findMany({ where: { engineerId: user.id, status: 'COMPLETED', checkOutAt: { gte: new Date(dayStart.getTime() - 7 * 86400000) } }, include: jobInclude, orderBy: { checkOutAt: 'desc' }, take: 20 }),
    prisma.ticket.findMany({ where: { assignedToId: user.id, status: { in: OPEN }, visits: { none: { status: { in: ['SCHEDULED', 'CHECKED_IN'] } } } },
      select: jobInclude.ticket.select, orderBy: { resolutionDueAt: 'asc' }, take: 50 })
  ]);
  const visible = async list => { const out = []; for (const v of list) { try { await tickets.load(v.ticket.id, user, 'view', {}); out.push(v); } catch { /* lost access, e.g. contract expired */ } } return out; };
  return { active: await visible(active), upcoming: await visible(upcoming), recent: await visible(recent), unscheduled };
}

async function dispatch(query, user, req) {
  const permissions = await tickets.rules(user, 'view');
  if (!permissions.assign && user.role !== 'SUPER') fail('Ticket assignment permission required', 403);
  const from = new Date(query.from), to = new Date(query.to);
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || to <= from || to - from > 42 * 86400000) fail('Choose a date range of up to six weeks');
  const branch = branchFilter(user, req);
  const [visits, engineers, unscheduled] = await Promise.all([
    prisma.ticketvisit.findMany({ where: { scheduledAt: { gte: from, lt: to }, status: { not: 'CANCELLED' }, ticket: branch }, include: { ...jobInclude, engineer: person }, orderBy: { scheduledAt: 'asc' } }),
    tickets.assignees(user, req),
    prisma.ticket.findMany({ where: { ...branch, status: { in: OPEN }, visits: { none: { status: { in: ['SCHEDULED', 'CHECKED_IN'] } } } },
      select: { id: true, ticketNumber: true, title: true, type: true, priority: true, status: true, resolutionDueAt: true, branchId: true, contractId: true, assignedToId: true, assignedTo: person, customer: { select: { name: true } } }, orderBy: { resolutionDueAt: 'asc' }, take: 100 })
  ]);
  return { visits, engineers, unscheduled };
}

// ─── Service report ──────────────────────────────────────────────────────────
async function reportPdf(visitId, user) {
  const { visit } = await loadVisit(visitId, user, 'view');
  const full = await prisma.ticketvisit.findUnique({ where: { id: visit.id }, include: {
    engineer: person, parts: { include: { product: { select: { name: true } } }, orderBy: { createdAt: 'asc' } },
    attachments: { where: { mimeType: { in: ['image/jpeg', 'image/png'] } }, orderBy: { createdAt: 'asc' }, take: 6 },
    ticket: { include: { customer: { select: { name: true, company: true } }, contract: { select: { contractNumber: true, title: true } }, contractAsset: true, product: { select: { name: true } } } } } });
  const company = require('./companyProfile.service');
  const issuer = await company.getProfile();
  const { render } = await require('./documentTemplates.service').resolveRenderer('service_report');
  const buffer = await render({ visit: full, ticket: full.ticket, issuer, logo: await company.logoPath(issuer),
    photoPath: name => files.filePath(name), signaturePath: full.signatureFile ? files.filePath(full.signatureFile) : null });
  return { number: `${full.ticket.ticketNumber}`, buffer };
}

module.exports = { getVisit, scheduleVisit, rescheduleVisit, cancelVisit, checkIn, addPart, removePart, addPhoto, removePhoto, photoFile, checkOut, myJobs, dispatch, reportPdf };
