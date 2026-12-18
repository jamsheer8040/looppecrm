// Service tickets — phase 1 of docs/TICKET-MANAGEMENT-PLAN.md.
// Access: SUPER everything; scope ALL = every ticket in the user's branches; scope OWN = tickets the user is
// assigned to or created, plus (non-engineers) tickets on customers they manage and leads/deals they own.
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const { branchFilter, assertBranchAccess, allowedBranchIds } = require('../utils/branchScope');
const { getUserPermissions } = require('./privilege.service');
const settingsService = require('./ticketSettings.service');
const { slaDates, slaState, businessMinutesBetween, addBusinessMinutes, CLOSED_STATES } = require('../utils/ticketSla');

const fail = (message, statusCode = 400, extra) => { throw { statusCode, message, ...(extra || {}) }; };
const person = { select: { id: true, name: true, role: true } };
const listInclude = {
  customer: { select: { id: true, name: true, company: true } },
  lead: { select: { id: true, company: true, firstName: true, lastName: true } },
  assignedTo: person, createdBy: person
};
const detailInclude = {
  ...listInclude,
  customer: { select: { id: true, name: true, company: true, phone: true, email: true, shippingAddress: true, accountManagerId: true } },
  deal: { select: { id: true, title: true, ownerId: true } },
  salesOrder: { select: { id: true, orderNumber: true } },
  poc: { select: { id: true, title: true, status: true } },
  contract: { select: { id: true, contractNumber: true, title: true, status: true, callsAllowed: true, remoteCallUnit: true, remoteCallsLimit: true, onsiteCallUnit: true, onsiteCallsLimit: true, coverage: true } },
  contractAsset: { select: { id: true, description: true, serialNumber: true, location: true } },
  product: { select: { id: true, name: true, sku: true } },
  branch: { select: { id: true, name: true, code: true } },
  parent: { select: { id: true, ticketNumber: true, title: true } },
  children: { select: { id: true, ticketNumber: true, title: true, status: true } },
  comments: { include: { author: person, portalContact: { select: { id: true, name: true } } }, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] },
  portalContact: { select: { id: true, name: true, email: true } },
  chatThread: { select: { id: true, phone: true } },
  visits: { include: { engineer: { select: { id: true, name: true, role: true, companyName: true } } }, orderBy: [{ scheduledAt: 'asc' }, { id: 'asc' }] },
  parts: { include: { product: { select: { id: true, name: true } } }, orderBy: { createdAt: 'asc' } },
  attachments: { select: { id: true, visitId: true, kind: true, fileName: true, mimeType: true, size: true, createdAt: true, uploadedBy: person }, orderBy: { createdAt: 'asc' } },
  events: { include: { actor: person }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }] }
};

const OPEN_STATES = ['NEW', 'ASSIGNED', 'SCHEDULED', 'IN_PROGRESS', 'ON_HOLD', 'REOPENED'];
// Allowed status moves. Assignment (NEW → ASSIGNED) goes through assign().
const TRANSITIONS = {
  NEW: ['CANCELLED'],
  ASSIGNED: ['SCHEDULED', 'IN_PROGRESS', 'ON_HOLD', 'CANCELLED'],
  SCHEDULED: ['SCHEDULED', 'IN_PROGRESS', 'ON_HOLD', 'CANCELLED'],
  IN_PROGRESS: ['ON_HOLD', 'RESOLVED', 'CANCELLED'],
  ON_HOLD: ['IN_PROGRESS', 'CANCELLED'],
  REOPENED: ['IN_PROGRESS', 'ON_HOLD', 'RESOLVED', 'CANCELLED'],
  RESOLVED: ['CLOSED', 'REOPENED'],
  CLOSED: ['REOPENED'],
  CANCELLED: []
};
const NEEDS_CLOSE_PERMISSION = ['CLOSED', 'CANCELLED'];
const LABEL = { NEW: 'New', ASSIGNED: 'Assigned', SCHEDULED: 'Scheduled', IN_PROGRESS: 'In Progress', ON_HOLD: 'On Hold', RESOLVED: 'Resolved', CLOSED: 'Closed', REOPENED: 'Reopened', CANCELLED: 'Cancelled' };

// ─── Permissions and scope ───────────────────────────────────────────────────
async function rules(user, action = 'view') {
  if (user.role === 'SUPER') return { scope: 'ALL', view: true, create: true, edit: true, assign: true, close: true, configure: true };
  const entry = (await getUserPermissions(user.id)).effectivePermissions.tickets || {};
  if (!entry[action]) fail(`Ticket ${action} permission required`, 403);
  return entry;
}

function ownScope(user) {
  if (user.role === 'EXTERNAL_ENGINEER') return { contract: { status: 'ACTIVE', engineers: { some: { userId: user.id } } } };
  const mine = [{ assignedToId: user.id }, { createdById: user.id }];
  if (user.role === 'ENGINEER') return { OR: mine };
  return { OR: [...mine, { customer: { accountManagerId: user.id } }, { lead: { assignedToId: user.id } }, { deal: { ownerId: user.id } }] };
}

async function scopeWhere(user, permissions, req) {
  const where = [branchFilter(user, req)];
  if (user.role !== 'SUPER' && permissions.scope !== 'ALL') where.push(ownScope(user));
  return where;
}

function slaConfig(settings, contract, priority) {
  return { target: contract?.sla?.[priority] || settings.sla[priority], hours: contract?.coverageHours || settings.businessHours };
}
async function slaFor(settings, ticket, priority = ticket.priority) {
  const contract = ticket.contractId ? await prisma.amccontract.findUnique({ where: { id: ticket.contractId }, select: { sla: true, coverageHours: true } }) : null;
  return slaConfig(settings, contract, priority);
}

const dto = (t, now = new Date()) => t && ({ ...t, sla: slaState(t, now), statusLabel: LABEL[t.status] });

async function load(id, user, action = 'view', include = detailInclude) {
  const permissions = await rules(user, action);
  if (typeof id !== 'string' || !id) fail('Ticket not found', 404);
  const ticket = await prisma.ticket.findFirst({ where: { id, AND: await scopeWhere(user, permissions, null).then(w => w.slice(1)) }, include });
  if (!ticket) fail('Ticket not found', 404);
  assertBranchAccess(ticket, user);
  return { ticket, permissions };
}

function forViewer(t, user) {
  if (user.role !== 'EXTERNAL_ENGINEER' || !t) return t;
  const { customer, lead, deal, salesOrder, poc, contactEmail, createdBy, ...rest } = t;
  return { ...rest, customer: customer ? { id: customer.id, name: customer.name, company: customer.company } : null, lead: null, deal: null, salesOrder: null, poc: null, contactEmail: null,
    createdBy: createdBy ? { id: createdBy.id, name: createdBy.name } : null,
    comments: (t.comments || []).filter(c => !c.isInternal), events: (t.events || []).filter(e => !['ALLOWANCE'].includes(e.kind)) };
}

async function getTicket(id, user) {
  const { ticket, permissions } = await load(id, user);
  const settings = await settingsService.getSettings();
  return { ...forViewer(dto(ticket), user), external: user.role === 'EXTERNAL_ENGINEER', can: {
    edit: !!permissions.edit, assign: !!permissions.assign, close: !!permissions.close,
    next: (TRANSITIONS[ticket.status] || []).filter(s => !NEEDS_CLOSE_PERMISSION.includes(s) || permissions.close).filter(s => s !== 'REOPENED' || ticket.status !== 'CLOSED' || permissions.close)
  }, categories: settings.categories[ticket.type] || [] };
}

// ─── Eligible assignees ──────────────────────────────────────────────────────
async function canWorkTicket(userId, branchId, contractId = null) {
  const target = await prisma.user.findUnique({ where: { id: userId }, include: { allowedBranches: true } });
  if (!target?.isActive) return false;
  if (target.role === 'SUPER') return true;
  // contractId 'ANY' = being set as a contract's engineer (access is granted with it).
  if (target.role === 'EXTERNAL_ENGINEER') {
    if (!contractId) return false;
    if (contractId !== 'ANY' && !await prisma.amccontractengineer.findUnique({ where: { contractId_userId: { contractId, userId } } })) return false;
  }
  if (!allowedBranchIds(target).includes(branchId)) return false;
  const perms = (await getUserPermissions(target.id)).effectivePermissions.tickets;
  return !!perms?.view && !!perms?.edit;
}

async function assignees(user, req, branchId, contractId = null) {
  await rules(user, 'view');
  // External engineers do not see the staff list.
  if (user.role === 'EXTERNAL_ENGINEER') return [{ id: user.id, name: user.name, role: user.role, companyName: user.companyName || null }];
  const branch = branchId || branchFilter(user, req).branchId;
  const users = await prisma.user.findMany({ where: { isActive: true }, include: { allowedBranches: true }, orderBy: { name: 'asc' } });
  const out = [];
  for (const u of users) {
    if (branch && !(await canWorkTicket(u.id, branch, contractId))) continue;
    out.push({ id: u.id, name: u.name, role: u.role, companyName: u.companyName || null });
  }
  return out;
}

// ─── Create ──────────────────────────────────────────────────────────────────
const str = (v, max, label, required = false) => {
  if (v == null || v === '') { if (required) fail(`${label} is required`); return null; }
  if (typeof v !== 'string' || v.trim().length > max) fail(`${label} must be text up to ${max} characters`);
  const t = v.trim(); if (required && !t) fail(`${label} is required`); return t || null;
};

// Resolves the record a ticket belongs to (each module's own access rules apply) and the defaults it implies.
async function context(input, user) {
  const type = input.type;
  if (type === 'INSTALLATION') {
    if (!input.salesOrderId) fail('Select the sales order to install');
    const order = await require('./order.service').getOrderById(input.salesOrderId, user);
    const customer = order.customer || await prisma.customer.findUnique({ where: { id: order.customerId } });
    return { branchId: order.branchId, salesOrderId: order.id, customer, leadId: customer?.leadId || null, label: order.orderNumber };
  }
  if (type === 'SUPPORT') {
    if (!input.customerId) fail('Select the customer');
    const customer = await require('./customer.service').getCustomerById(input.customerId, user);
    let salesOrderId = null;
    if (input.salesOrderId) {
      const order = await require('./order.service').getOrderById(input.salesOrderId, user);
      if (order.customerId !== customer.id) fail('That sales order belongs to another customer');
      salesOrderId = order.id;
    }
    return { branchId: customer.branchId, customer, leadId: customer.leadId || null, salesOrderId };
  }
  if (type === 'SITE_VISIT') {
    if (input.dealId) {
      const deal = await require('./deal.service').getDealById(input.dealId, user);
      const lead = await require('./lead.service').getLeadById(deal.leadId, user);
      const customer = await prisma.customer.findUnique({ where: { leadId: lead.id } });
      return { branchId: deal.branchId || lead.branchId, dealId: deal.id, leadId: lead.id, lead, customer };
    }
    if (!input.leadId) fail('Select the lead or deal for the site visit');
    const lead = await require('./lead.service').getLeadById(input.leadId, user);
    const customer = await prisma.customer.findUnique({ where: { leadId: lead.id } });
    return { branchId: lead.branchId, leadId: lead.id, lead, customer };
  }
  if (type === 'POC') {
    if (!input.pocId) fail('Select the POC (create it under POC first)');
    const poc = await require('./poc.service').get(input.pocId, user);
    const customer = poc.customerId ? await prisma.customer.findUnique({ where: { id: poc.customerId } }) : null;
    const lead = await prisma.lead.findUnique({ where: { id: poc.leadId } });
    return { branchId: poc.branchId, pocId: poc.id, leadId: poc.leadId, lead, customer };
  }
  if (type === 'AMC_CALL') {
    if (!input.contractId) fail('Select the AMC contract');
    const contractService = require('./contract.service');
    await contractService.rules(user, 'view');
    const { contract } = await contractService.load(input.contractId, user, 'view', { customer: true, assets: true });
    const today = require('../utils/amc').dubaiToday();
    const key = require('../utils/amc').key;
    if (contract.status !== 'ACTIVE' || key(contract.startDate) > today || key(contract.endDate) < today) fail('This contract is not active today. Renew or activate it first.', 409);
    if (input.contractAssetId && !contract.assets.some(a => a.id === input.contractAssetId)) fail('That asset is not covered by this contract');
    return { branchId: contract.branchId, customer: contract.customer, leadId: contract.customer?.leadId || null, contract };
  }
  if (type === 'PPM') fail('Preventive maintenance tickets are created from the contract\'s visit schedule');
  fail('Choose a ticket type');
}

async function nextNumber(tx, now) {
  const prefix = `TKT-${now.getUTCFullYear()}-`;
  const last = await tx.ticket.findFirst({ where: { ticketNumber: { startsWith: prefix } }, orderBy: { ticketNumber: 'desc' }, select: { ticketNumber: true } });
  const n = last ? Number(last.ticketNumber.slice(prefix.length)) + 1 : 1;
  return `${prefix}${String(n).padStart(4, '0')}`;
}

const CREATE_FIELDS = ['type', 'title', 'description', 'priority', 'category', 'source', 'customerId', 'leadId', 'dealId', 'salesOrderId', 'pocId',
  'productId', 'serialNumber', 'siteAddress', 'contactName', 'contactPhone', 'contactEmail', 'assignedToId', 'isBillable', 'contractId', 'contractAssetId', 'callMode', 'overLimit', 'chatThreadId'];
const OPEN_FOR_ALLOWANCE = ['NEW', 'ASSIGNED', 'SCHEDULED', 'IN_PROGRESS', 'ON_HOLD', 'REOPENED'];

// Calls beyond a contract's allowance need a decision: bill them, or a manager override.
async function allowance(contract, input, user) {
  const mode = input.callMode === 'ONSITE' ? 'ONSITE' : 'REMOTE';
  const unit = mode === 'ONSITE' ? (contract.onsiteCallUnit || 'UNLIMITED') : (contract.remoteCallUnit || 'UNLIMITED');
  const limitRaw = mode === 'ONSITE' ? contract.onsiteCallsLimit : contract.remoteCallsLimit;
  const rate = contract.extraCallRate != null ? ` at the extra-call rate ${Number(contract.extraCallRate).toFixed(2)}` : '';

  if (unit === 'CALLS' && limitRaw != null) {
    const limit = Number(limitRaw);
    const [used, open] = await Promise.all([
      prisma.amcusage.count({ where: { contractId: contract.id, kind: 'CALL', callMode: mode, billable: false } }),
      prisma.ticket.count({ where: { contractId: contract.id, type: 'AMC_CALL', callMode: mode, isBillable: false, status: { in: OPEN_FOR_ALLOWANCE } } })
    ]);
    if (used + open < limit) return { billable: false, note: null };
    if (input.overLimit === 'BILLABLE') return { billable: true, note: `${mode.toLowerCase()} allowance used (${used + open}/${limit} calls); billable call${rate}` };
    if (input.overLimit === 'OVERRIDE') {
      await require('./contract.service').rules(user, 'override');
      return { billable: false, note: `${mode.toLowerCase()} allowance used (${used + open}/${limit} calls); covered by override` };
    }
    fail(`All ${limit} ${mode.toLowerCase()} calls on this contract are used or booked. Mark this call billable${rate}, or ask a manager to override.`, 409, { code: 'ALLOWANCE_USED' });
  }

  if (unit === 'HOURS' && limitRaw != null) {
    const limit = Number(limitRaw);
    const rows = await prisma.amcusage.findMany({ where: { contractId: contract.id, kind: 'CALL', callMode: mode, billable: false }, select: { hoursUsed: true } });
    const usedHours = rows.reduce((sum, r) => sum + Number(r.hoursUsed || 0), 0);
    if (usedHours < limit) return { billable: false, note: null };
    if (input.overLimit === 'BILLABLE') return { billable: true, note: `${mode.toLowerCase()} hours used (${usedHours.toFixed(1)}/${limit}h); billable call${rate}` };
    if (input.overLimit === 'OVERRIDE') {
      await require('./contract.service').rules(user, 'override');
      return { billable: false, note: `${mode.toLowerCase()} hours used (${usedHours.toFixed(1)}/${limit}h); covered by override` };
    }
    fail(`All ${limit} ${mode.toLowerCase()} hours on this contract are used. Mark this call billable${rate}, or ask a manager to override.`, 409, { code: 'ALLOWANCE_USED' });
  }

  if (contract.callsAllowed == null) return { billable: false, note: null };
  const [used, open] = await Promise.all([
    prisma.amcusage.count({ where: { contractId: contract.id, kind: 'CALL', billable: false } }),
    prisma.ticket.count({ where: { contractId: contract.id, type: 'AMC_CALL', isBillable: false, status: { in: OPEN_FOR_ALLOWANCE } } })
  ]);
  if (used + open < contract.callsAllowed) return { billable: false, note: null };
  if (input.overLimit === 'BILLABLE') return { billable: true, note: `Allowance used (${used + open}/${contract.callsAllowed}); billable call${rate}` };
  if (input.overLimit === 'OVERRIDE') {
    await require('./contract.service').rules(user, 'override');
    return { billable: false, note: `Allowance used (${used + open}/${contract.callsAllowed}); covered by override` };
  }
  fail(`All ${contract.callsAllowed} calls on this contract are used or booked. Mark this call billable${rate}, or ask a manager to override.`, 409, { code: 'ALLOWANCE_USED' });
}

async function createTicket(input, user) {
  const permissions = await rules(user, 'create');
  if (!input || typeof input !== 'object' || Object.keys(input).some(k => !CREATE_FIELDS.includes(k))) fail('Invalid ticket fields');
  const settings = await settingsService.getSettings();
  if (!settingsService.TYPES.includes(input.type)) fail('Choose a ticket type');
  const ctx = await context(input, user);
  assertBranchAccess({ branchId: ctx.branchId }, user);

  const title = str(input.title, 200, 'Title', true);
  let priority = input.priority || settings.defaultPriority[input.type] || 'MEDIUM';
  if (!settingsService.PRIORITIES.includes(priority)) fail('Choose a valid priority');
  const source = input.source || 'INTERNAL';
  if (!['PHONE', 'EMAIL', 'WHATSAPP', 'WALK_IN', 'INTERNAL'].includes(source)) fail('Choose a valid source');
  let category = str(input.category, 100, 'Category');
  if (category && !(settings.categories[input.type] || []).includes(category)) fail('Choose a category from Settings → Service');
  // Routing rules (Settings → Service → Rules) may raise the priority, fill the category or suggest an assignee.
  const ruled = await require('./serviceRule.service').evaluate({ type: input.type, source, priority, category, customerId: ctx.customer?.id || null, contractId: ctx.contract?.id || null,
    title, description: input.description || '', assignedToId: input.assignedToId || null });
  priority = ruled.draft.priority; category = ruled.draft.category;
  if (input.productId && !await prisma.product.findUnique({ where: { id: input.productId } })) fail('Select a valid product');

  // Optional WhatsApp chat: it must belong to the same lead, and later customer messages are added to the ticket.
  let chatThreadId = null;
  if (input.chatThreadId) {
    const thread = await prisma.chatthread.findUnique({ where: { id: String(input.chatThreadId) } });
    if (!thread || (ctx.leadId && thread.leadId !== ctx.leadId)) fail('That WhatsApp chat belongs to someone else');
    chatThreadId = thread.id;
  }
  const callMode = input.type === 'AMC_CALL' ? (input.callMode === 'ONSITE' ? 'ONSITE' : 'REMOTE') : null;
  if (input.type === 'AMC_CALL' && input.callMode && !['REMOTE', 'ONSITE'].includes(input.callMode)) fail('Choose Remote or Onsite call mode');
  const over = ctx.contract ? await allowance(ctx.contract, { ...input, callMode }, user) : { billable: false, note: null };
  if (input.overLimit && !ctx.contract) fail('Invalid ticket fields');
  let assignedToId = null;
  if (input.assignedToId) {
    if (input.assignedToId !== user.id && !permissions.assign) fail('Ticket assignment permission required', 403);
    if (!await canWorkTicket(input.assignedToId, ctx.branchId, ctx.contract?.id)) fail('Select an active user who can work tickets in this branch');
    assignedToId = input.assignedToId;
  } else if (ruled.draft.ruleAssignee && await canWorkTicket(ruled.draft.ruleAssignee, ctx.branchId, ctx.contract?.id || null)) {
    assignedToId = ruled.draft.ruleAssignee;
  } else if (ctx.contract?.defaultEngineerId && await canWorkTicket(ctx.contract.defaultEngineerId, ctx.branchId, ctx.contract.id)) {
    assignedToId = ctx.contract.defaultEngineerId;
  } else {
    assignedToId = await settingsService.nextRoundRobin(input.type, id => canWorkTicket(id, ctx.branchId));
  }

  const c = ctx.customer, l = ctx.lead;
  const k = ctx.contract;
  const warranty = await warrantyFor(input.type, ctx, input.productId, settings);
  const contactName = str(input.contactName, 150, 'Contact name') || k?.siteContactName || (c ? c.name : l ? [l.firstName, l.lastName].filter(Boolean).join(' ') || null : null);
  const contactPhone = str(input.contactPhone, 50, 'Contact phone') || k?.siteContactPhone || c?.phone || l?.phone || null;
  const contactEmail = str(input.contactEmail, 150, 'Contact email') || c?.email || l?.email || null;
  const siteAddress = str(input.siteAddress, 2000, 'Site address') || k?.siteAddress || c?.shippingAddress || (l ? [l.city, l.country].filter(Boolean).join(', ') || null : null);

  const now = new Date();
  const sc = slaConfig(settings, ctx.contract, priority);
  const due = slaDates(now, sc.target, sc.hours, settings.warnPercent);
  const asset = k && input.contractAssetId ? k.assets.find(a => a.id === input.contractAssetId) : null;
  const data = {
    type: input.type, title, description: str(input.description, 10000, 'Description'), priority, category, source,
    branchId: ctx.branchId, customerId: c?.id || null, leadId: ctx.leadId || null, dealId: ctx.dealId || null,
    salesOrderId: ctx.salesOrderId || null, pocId: ctx.pocId || null, productId: input.productId || asset?.productId || null,
    contractId: k?.id || null, contractAssetId: asset?.id || null, callMode, chatThreadId,
    serialNumber: str(input.serialNumber, 100, 'Serial number') || asset?.serialNumber || null, siteAddress, contactName, contactPhone, contactEmail,
    isBillable: !!input.isBillable || over.billable || (input.type === 'SUPPORT' && warranty.status === 'OUT_OF_WARRANTY'),
    warrantyStatus: warranty.status, warrantyUntil: warranty.until, assignedToId, status: assignedToId ? 'ASSIGNED' : 'NEW', createdById: user.id, ...due
  };
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      const ticket = await prisma.$transaction(async tx => tx.ticket.create({ data: { ...data, ticketNumber: await nextNumber(tx, now),
        events: { create: [{ actorId: user.id, kind: 'CREATED', message: `Ticket created (${input.type.replace('_', ' ').toLowerCase()}, ${priority.toLowerCase()} priority)` },
          ...(over.note ? [{ actorId: user.id, kind: 'ALLOWANCE', message: over.note }] : []),
          ...(assignedToId ? [{ actorId: user.id, kind: 'ASSIGNED', message: input.assignedToId ? 'Assigned on creation' : k?.defaultEngineerId === assignedToId ? 'Assigned to the contract\'s default engineer' : 'Assigned automatically (round-robin)' }] : [])] } } }));
      if (assignedToId && assignedToId !== user.id) await notify(assignedToId, 'Ticket assigned to you', `${ticket.ticketNumber} · ${title}`, ticket.id);
      await require('./serviceRule.service').record(ticket, ruled);
      return getTicket(ticket.id, user);
    } catch (err) { if (err.code !== 'P2002') throw err; }
  }
  fail('Could not allocate a ticket number. Try again.', 409);
}

// Warranty runs from the installation (or the order date when not installed yet) for the product's
// warranty period, or the default in Settings → Service. AMC tickets are covered by the contract.
async function warrantyFor(type, ctx, productId, settings) {
  if (['AMC_CALL', 'PPM'].includes(type)) return { status: 'AMC', until: null };
  if (!['SUPPORT', 'INSTALLATION'].includes(type) || !ctx.salesOrderId) return { status: null, until: null };
  const order = await prisma.salesorder.findUnique({ where: { id: ctx.salesOrderId }, select: { createdAt: true } });
  if (!order) return { status: null, until: null };
  const installed = await prisma.ticket.findFirst({ where: { salesOrderId: ctx.salesOrderId, type: 'INSTALLATION', resolvedAt: { not: null } }, orderBy: { resolvedAt: 'asc' }, select: { resolvedAt: true } });
  const product = productId ? await prisma.product.findUnique({ where: { id: productId }, select: { warrantyMonths: true } }) : null;
  const months = product?.warrantyMonths ?? settings.defaultWarrantyMonths ?? 12;
  const start = new Date(installed?.resolvedAt || order.createdAt);
  const until = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + months, start.getUTCDate()));
  if (type === 'INSTALLATION') return { status: null, until };
  return { status: until >= new Date() ? 'IN_WARRANTY' : 'OUT_OF_WARRANTY', until };
}

// ─── List and stats ──────────────────────────────────────────────────────────
async function listTickets(query, user, req) {
  const permissions = await rules(user);
  const page = Number(query.page || 1), limit = Number(query.limit || 25);
  if (!Number.isSafeInteger(page) || page < 1 || !Number.isSafeInteger(limit) || limit < 1 || limit > 200) fail('Use a positive page and a limit between 1 and 200');
  const where = { AND: await scopeWhere(user, permissions, req) };
  const now = new Date();
  const statuses = query.status ? String(query.status).split(',') : null;
  if (statuses) { if (statuses.some(s => !LABEL[s])) fail('Invalid ticket status'); where.AND.push({ status: { in: statuses } }); }
  if (query.type) { if (!settingsService.TYPES.includes(query.type)) fail('Invalid ticket type'); where.AND.push({ type: query.type }); }
  if (query.priority) { if (!settingsService.PRIORITIES.includes(query.priority)) fail('Invalid priority'); where.AND.push({ priority: query.priority }); }
  if (query.assignedToId === 'me') where.AND.push({ assignedToId: user.id });
  else if (query.assignedToId === 'unassigned') where.AND.push({ assignedToId: null });
  else if (query.assignedToId) where.AND.push({ assignedToId: String(query.assignedToId) });
  for (const k of ['customerId', 'leadId', 'dealId', 'salesOrderId', 'pocId', 'contractId']) if (query[k]) where.AND.push({ [k]: String(query[k]) });
  if (query.view === 'open') where.AND.push({ status: { in: OPEN_STATES } });
  if (query.view === 'mine') where.AND.push({ assignedToId: user.id, status: { in: OPEN_STATES } });
  if (query.view === 'unassigned') where.AND.push({ assignedToId: null, status: { in: OPEN_STATES } });
  if (query.view === 'breached') where.AND.push({ status: { in: OPEN_STATES }, OR: [{ resolutionBreached: true }, { resolutionDueAt: { lte: now } }, { responseBreached: true, firstRespondedAt: null }] });
  if (query.search) {
    const q = String(query.search).slice(0, 100);
    where.AND.push({ OR: [{ ticketNumber: { contains: q } }, { title: { contains: q } }, { serialNumber: { contains: q } }, { contactName: { contains: q } },
      { customer: { name: { contains: q } } }, { customer: { company: { contains: q } } }, { lead: { company: { contains: q } } }] });
  }
  const [items, total] = await Promise.all([
    prisma.ticket.findMany({ where, include: listInclude, skip: (page - 1) * limit, take: limit, orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }] }),
    prisma.ticket.count({ where })
  ]);
  return { items: items.map(t => forViewer(dto(t, now), user)), pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } };
}

async function stats(user, req) {
  const permissions = await rules(user);
  const base = await scopeWhere(user, permissions, req);
  const now = new Date();
  const dubaiToday = new Date(now.getTime() + 4 * 3600000).toISOString().slice(0, 10);
  const dayStart = new Date(`${dubaiToday}T00:00:00+04:00`), dayEnd = new Date(dayStart.getTime() + 86400000);
  const open = { status: { in: OPEN_STATES } };
  const count = extra => prisma.ticket.count({ where: { AND: [...base, open, ...extra] } });
  const [openCount, dueToday, breached, unassigned, byStatus, byType] = await Promise.all([
    count([]),
    count([{ resolutionDueAt: { gte: dayStart, lt: dayEnd } }]),
    count([{ OR: [{ resolutionBreached: true }, { resolutionDueAt: { lte: now } }, { responseBreached: true, firstRespondedAt: null }] }]),
    count([{ assignedToId: null }]),
    prisma.ticket.groupBy({ by: ['status'], where: { AND: base }, _count: { _all: true } }),
    prisma.ticket.groupBy({ by: ['type'], where: { AND: [...base, open] }, _count: { _all: true } })
  ]);
  return { open: openCount, dueToday, breached, unassigned,
    byStatus: byStatus.map(r => ({ status: r.status, label: LABEL[r.status], count: r._count._all })),
    byType: byType.map(r => ({ type: r.type, count: r._count._all })) };
}

// ─── Updates ─────────────────────────────────────────────────────────────────
function checkRevision(ticket, input) {
  if (!Number.isSafeInteger(input?.expectedRevision) || input.expectedRevision !== ticket.revision) fail('This ticket changed. Refresh it before saving.', 409);
}

async function save(ticket, data, events, user) {
  await prisma.$transaction(async tx => {
    const r = await tx.ticket.updateMany({ where: { id: ticket.id, revision: ticket.revision }, data: { ...data, revision: { increment: 1 } } });
    if (r.count !== 1) fail('This ticket changed. Refresh it before saving.', 409);
    for (const e of events) await tx.ticketevent.create({ data: { ticketId: ticket.id, actorId: user?.id || null, ...e } });
  });
}

const EDIT_FIELDS = ['title', 'description', 'priority', 'category', 'productId', 'serialNumber', 'siteAddress', 'contactName', 'contactPhone', 'contactEmail', 'isBillable', 'callMode', 'hoursSpent', 'expectedRevision'];

async function updateTicket(id, input, user) {
  if (user.role === 'EXTERNAL_ENGINEER') fail('External engineers cannot edit ticket details', 403);
  const { ticket } = await load(id, user, 'edit', {});
  if (!input || Object.keys(input).some(k => !EDIT_FIELDS.includes(k))) fail('Invalid ticket fields');
  checkRevision(ticket, input);
  if (['CLOSED', 'CANCELLED'].includes(ticket.status)) fail('Closed or cancelled tickets cannot be edited', 409);
  const settings = await settingsService.getSettings();
  const data = {}; const changes = [];
  const set = (field, value, label) => { if (value !== undefined && value !== ticket[field]) { data[field] = value; changes.push(label); } };
  if ('title' in input) set('title', str(input.title, 200, 'Title', true), 'title');
  if ('description' in input) set('description', str(input.description, 10000, 'Description'), 'description');
  if ('category' in input) {
    const category = str(input.category, 100, 'Category');
    if (category && !(settings.categories[ticket.type] || []).includes(category)) fail('Choose a category from Settings → Service');
    set('category', category, 'category');
  }
  if ('productId' in input) {
    if (input.productId && !await prisma.product.findUnique({ where: { id: input.productId } })) fail('Select a valid product');
    set('productId', input.productId || null, 'product');
  }
  for (const [f, max, label] of [['serialNumber', 100, 'Serial number'], ['siteAddress', 2000, 'Site address'], ['contactName', 150, 'Contact name'], ['contactPhone', 50, 'Contact phone'], ['contactEmail', 150, 'Contact email']])
    if (f in input) set(f, str(input[f], max, label), label.toLowerCase());
  if ('isBillable' in input) set('isBillable', !!input.isBillable, 'billable');
  if ('callMode' in input && ticket.type === 'AMC_CALL') {
    if (!['REMOTE', 'ONSITE'].includes(input.callMode)) fail('Choose Remote or Onsite call mode');
    set('callMode', input.callMode, 'support mode');
  }
  if ('hoursSpent' in input && ticket.type === 'AMC_CALL') {
    if (input.hoursSpent == null || input.hoursSpent === '') set('hoursSpent', null, 'hours spent');
    else {
      const hrs = Number(input.hoursSpent);
      if (!Number.isFinite(hrs) || hrs < 0 || hrs > 1000) fail('Hours spent must be between 0 and 1000');
      set('hoursSpent', Math.round(hrs * 100) / 100, 'hours spent');
    }
  }
  const events = [];
  if ('priority' in input && input.priority !== ticket.priority) {
    if (!settingsService.PRIORITIES.includes(input.priority)) fail('Choose a valid priority');
    data.priority = input.priority;
    // New targets are measured from when the ticket was raised, plus any time already spent on hold.
    if (!CLOSED_STATES.includes(ticket.status)) {
      const sc = await slaFor(settings, ticket, input.priority);
      const due = slaDates(ticket.createdAt, sc.target, sc.hours, settings.warnPercent);
      Object.assign(data, due, { responseBreached: false, resolutionBreached: false, warningSentAt: null });
    }
    events.push({ kind: 'PRIORITY', message: `Priority changed from ${ticket.priority.toLowerCase()} to ${input.priority.toLowerCase()}; SLA targets recalculated` });
  }
  if (changes.length) events.push({ kind: 'UPDATED', message: `Updated ${changes.join(', ')}` });
  if (!events.length) return getTicket(id, user);
  await save(ticket, data, events, user);
  return getTicket(id, user);
}

async function assignTicket(id, input, user) {
  const { ticket, permissions } = await load(id, user, 'edit', {});
  checkRevision(ticket, input);
  const target = input.assignedToId;
  if (typeof target !== 'string' || !target) fail('Choose who to assign');
  if (target !== user.id && !permissions.assign) fail('Ticket assignment permission required', 403);
  if (['CLOSED', 'CANCELLED'].includes(ticket.status)) fail('Closed or cancelled tickets cannot be reassigned', 409);
  if (target === ticket.assignedToId) return getTicket(id, user);
  if (!await canWorkTicket(target, ticket.branchId, ticket.contractId)) fail('Select an active user who can work tickets in this branch');
  const name = (await prisma.user.findUnique({ where: { id: target }, select: { name: true } }))?.name || 'user';
  await save(ticket, { assignedToId: target, ...(ticket.status === 'NEW' ? { status: 'ASSIGNED' } : {}) },
    [{ kind: 'ASSIGNED', message: `${target === user.id ? 'Taken by' : 'Assigned to'} ${name}` }], user);
  if (target !== user.id) await notify(target, 'Ticket assigned to you', `${ticket.ticketNumber} · ${ticket.title}`, ticket.id);
  return getTicket(id, user);
}

async function changeStatus(id, input, user) {
  const { ticket, permissions } = await load(id, user, 'edit', {});
  checkRevision(ticket, input);
  if (!input || Object.keys(input).some(k => !['status', 'reason', 'scheduledAt', 'hoursSpent', 'expectedRevision'].includes(k))) fail('Invalid status fields');
  return transition(ticket, input, user, permissions);
}

// Moves a ticket the caller has already been authorised to work on (used by field visits).
async function moveTicket(ticketId, to, reason, user) {
  const ticket = await prisma.ticket.findUnique({ where: { id: ticketId } });
  if (!ticket) fail('Ticket not found', 404);
  if (ticket.status === to) return ticket;
  return transition(ticket, { status: to, reason }, user, { close: false });
}

async function transition(ticket, input, user, permissions) {
  const id = ticket.id;
  const to = input.status;
  if (!(TRANSITIONS[ticket.status] || []).includes(to)) fail(`A ${LABEL[ticket.status].toLowerCase()} ticket cannot move to ${LABEL[to]?.toLowerCase() || 'that status'}`, 409);
  if ((NEEDS_CLOSE_PERMISSION.includes(to) || (to === 'REOPENED' && ticket.status === 'CLOSED')) && !permissions.close) fail('Ticket close permission required', 403);
  const reason = str(input.reason, 2000, 'Reason');
  const now = new Date();
  const settings = await settingsService.getSettings();
  const data = { status: to };
  let message = `${LABEL[ticket.status]} → ${LABEL[to]}`;

  if (['SCHEDULED', 'IN_PROGRESS', 'RESOLVED'].includes(to) && !ticket.assignedToId) fail('Assign the ticket first');
  if (to === 'SCHEDULED') {
    const at = new Date(input.scheduledAt);
    if (!input.scheduledAt || Number.isNaN(at.getTime())) fail('Choose the visit date and time');
    data.scheduledAt = at; message += ` for ${at.toISOString()}`;
  }
  if (['ON_HOLD', 'CANCELLED', 'REOPENED', 'RESOLVED'].includes(to) && !reason) fail({ ON_HOLD: 'Say why the ticket is on hold', CANCELLED: 'Give the reason for cancelling', REOPENED: 'Say why the ticket is reopened', RESOLVED: 'Describe the resolution' }[to]);
  if (to === 'IN_PROGRESS' && !ticket.firstRespondedAt) data.firstRespondedAt = now;
  if (to === 'ON_HOLD') { data.holdStartedAt = now; data.holdReason = reason; }
  if (ticket.status === 'ON_HOLD' && to !== 'ON_HOLD') {
    data.holdStartedAt = null; data.holdReason = null;
    // Time on hold does not count against the SLA.
    if (settings.pauseOnHold && ticket.holdStartedAt) {
      const { target, hours } = await slaFor(settings, ticket);
      const paused = businessMinutesBetween(ticket.holdStartedAt, now, hours, target.allHours);
      if (paused > 0) for (const f of ['responseDueAt', 'resolutionDueAt', 'resolutionWarnAt'])
        if (ticket[f] && !(f === 'responseDueAt' && ticket.firstRespondedAt)) data[f] = addBusinessMinutes(ticket[f], paused, hours, target.allHours);
      if (paused > 0) message += ` (SLA paused ${paused} working min)`;
    }
  }
  let resolvedHours = null;
  if (to === 'RESOLVED') {
    if (input.hoursSpent != null && input.hoursSpent !== '') {
      const h = Number(input.hoursSpent);
      if (!Number.isFinite(h) || h < 0 || h > 1000) fail('Hours spent must be between 0 and 1000');
      resolvedHours = Math.round(h * 100) / 100;
      data.hoursSpent = resolvedHours;
    }
    data.resolvedAt = now;
    if (ticket.resolutionDueAt && now > ticket.resolutionDueAt) data.resolutionBreached = true;
    if (!ticket.firstRespondedAt) data.firstRespondedAt = now;
  }
  if (to === 'CLOSED') data.closedAt = now;
  if (to === 'CANCELLED') data.cancelledAt = now;
  if (to === 'REOPENED') { data.resolvedAt = null; data.closedAt = null; }
  if (reason) message += ` · ${reason}`;
  await save(ticket, data, [{ kind: 'STATUS', message }], user);
  // The resolution summary is also a customer-visible reply.
  if (to === 'RESOLVED' && ticket.contractId && ['AMC_CALL', 'PPM'].includes(ticket.type)) await recordUsage(ticket, now, resolvedHours);
  if (to === 'RESOLVED') {
    await prisma.ticketcomment.create({ data: { ticketId: id, authorId: user.id, body: `Resolution: ${reason}`, isInternal: false } });
    const stars = require('./incentiveStars.service');
    const recipientId = ticket.assignedToId || user.id;
    await stars.awardSafe({
      userId: recipientId,
      branchId: ticket.branchId,
      ruleKey: 'TICKET_RESOLVED',
      title: `Ticket resolved: ${ticket.ticketNumber}`,
      sourceType: 'TICKET',
      sourceId: id,
      dedupeKey: `TICKET_RESOLVED:${id}`
    });
    if (!data.resolutionBreached) {
      await stars.awardSafe({
        userId: recipientId,
        branchId: ticket.branchId,
        ruleKey: 'TICKET_RESOLVED_SLA',
        title: `Resolved within SLA: ${ticket.ticketNumber}`,
        sourceType: 'TICKET',
        sourceId: id,
        dedupeKey: `TICKET_RESOLVED_SLA:${id}`
      });
    }
  }
  const watchers = [ticket.assignedToId, ticket.createdById].filter(u => u && u !== user.id);
  for (const u of new Set(watchers)) await notify(u, `Ticket ${LABEL[to].toLowerCase()}`, `${ticket.ticketNumber} · ${ticket.title}`, id);
  return getTicket(id, user);
}

async function addComment(id, input, user) {
  const { ticket } = await load(id, user, 'edit', {});
  if (!input || Object.keys(input).some(k => !['body', 'isInternal', 'requestKey', 'sendWhatsApp'].includes(k))) fail('Invalid comment fields');
  if (input.sendWhatsApp && (input.isInternal || !ticket.chatThreadId)) fail('Only replies on a ticket linked to a WhatsApp chat can be sent by WhatsApp');
  const body = typeof input.body === 'string' ? input.body.trim() : '';
  if (!body || body.length > 10000) fail('Enter a reply up to 10,000 characters');
  if (!/^[a-zA-Z0-9_-]{16,80}$/.test(input.requestKey || '')) fail('A valid request key is required');
  const isInternal = !!input.isInternal;
  const key = { ticketId_requestKey: { ticketId: id, requestKey: input.requestKey } };
  const replay = saved => { if (saved.authorId !== user.id || saved.body !== body || saved.isInternal !== isInternal) fail('This request key was used for another reply', 409); return saved; };
  const existing = await prisma.ticketcomment.findUnique({ where: key });
  if (existing) return replay(existing);
  let comment;
  try { comment = await prisma.ticketcomment.create({ data: { ticketId: id, authorId: user.id, body, isInternal, requestKey: input.requestKey }, include: { author: person } }); }
  catch (err) { if (err.code === 'P2002') { const saved = await prisma.ticketcomment.findUnique({ where: key }); if (saved) return replay(saved); } throw err; }
  // The first customer-visible reply from staff counts as the first response.
  if (!isInternal && !ticket.firstRespondedAt) await prisma.ticket.updateMany({ where: { id, firstRespondedAt: null }, data: { firstRespondedAt: new Date() } });
  await prisma.ticket.update({ where: { id }, data: { updatedAt: new Date() } });
  for (const u of new Set([ticket.assignedToId, ticket.createdById].filter(x => x && x !== user.id)))
    await notify(u, isInternal ? 'New internal note' : 'New reply on ticket', `${ticket.ticketNumber} · ${body.slice(0, 120)}`, id);
  // Optionally also send the reply to the customer on WhatsApp (needs the chat permission; a failure keeps the reply).
  if (input.sendWhatsApp) {
    try {
      if (user.role !== 'SUPER' && !(await getUserPermissions(user.id)).effectivePermissions.chat?.send_message) fail('WhatsApp send permission required', 403);
      await require('./whatsapp.service').sendChatMessage(ticket.chatThreadId, body, user.id);
      await prisma.ticketcomment.update({ where: { id: comment.id }, data: { channel: 'WHATSAPP' } });
      comment.channel = 'WHATSAPP';
    } catch (err) {
      comment.whatsappError = err.statusCode ? err.message : 'The reply was saved but could not be sent on WhatsApp';
    }
  }
  return comment;
}

async function mergeTicket(id, input, user) {
  if (user.role === 'EXTERNAL_ENGINEER') fail('Not allowed', 403);
  const { ticket } = await load(id, user, 'close', {});
  checkRevision(ticket, input);
  if (!input?.targetId || input.targetId === id) fail('Choose the ticket to merge into');
  const { ticket: target } = await load(input.targetId, user, 'edit', {});
  if (['CLOSED', 'CANCELLED'].includes(ticket.status)) fail('This ticket is already closed or cancelled', 409);
  if (target.status === 'CANCELLED') fail('Cannot merge into a cancelled ticket', 409);
  if (target.branchId !== ticket.branchId) fail('Tickets must be in the same branch');
  const reason = str(input.reason, 2000, 'Reason');
  await save(ticket, { status: 'CANCELLED', cancelledAt: new Date(), parentTicketId: target.id },
    [{ kind: 'MERGED', message: `Merged into ${target.ticketNumber}${reason ? ` · ${reason}` : ''}` }], user);
  await prisma.ticketevent.create({ data: { ticketId: target.id, actorId: user.id, kind: 'MERGED', message: `${ticket.ticketNumber} merged into this ticket` } });
  return getTicket(target.id, user);
}

// ─── AMC usage and preventive visits ─────────────────────────────────────────
// A resolved AMC call or preventive visit is counted once on the contract (reopening does not count it again).
async function recordUsage(ticket, now = new Date(), resolvedHours = null) {
  let hoursUsed = resolvedHours != null ? Number(resolvedHours) : (ticket.hoursSpent != null ? Number(ticket.hoursSpent) : 0);
  if (!hoursUsed && ticket.type === 'AMC_CALL') {
    const visits = await prisma.ticketvisit.findMany({
      where: { ticketId: ticket.id, status: 'COMPLETED' },
      select: { checkInAt: true, checkOutAt: true, durationMins: true }
    });
    if (visits.length) {
      hoursUsed = visits.reduce((sum, v) => {
        if (v.checkInAt && v.checkOutAt) return sum + Math.max(0, (new Date(v.checkOutAt) - new Date(v.checkInAt)) / 3600000);
        return sum + (Number(v.durationMins || 0) / 60);
      }, 0);
      hoursUsed = Math.round(hoursUsed * 100) / 100;
    }
  }
  const mode = ticket.type === 'AMC_CALL' ? (ticket.callMode === 'ONSITE' ? 'ONSITE' : 'REMOTE') : null;
  try {
    await prisma.amcusage.create({
      data: {
        contractId: ticket.contractId,
        ticketId: ticket.id,
        kind: ticket.type === 'PPM' ? 'PPM' : 'CALL',
        callMode: mode,
        hoursUsed,
        billable: !!ticket.isBillable,
        usedAt: now
      }
    });
  } catch (err) { if (err.code !== 'P2002') throw err; return; }
  if (ticket.type === 'PPM') await prisma.amcschedule.updateMany({ where: { ticketId: ticket.id, doneAt: null }, data: { doneAt: now } });
  const contract = await prisma.amccontract.findUnique({ where: { id: ticket.contractId } });
  if (!contract) return;
  const modeText = mode ? ` (${mode.toLowerCase()}${hoursUsed ? ` · ${hoursUsed}h` : ''})` : '';
  await prisma.amcevent.create({ data: { contractId: contract.id, kind: 'USAGE', message: `${ticket.ticketNumber} resolved; ${ticket.type === 'PPM' ? 'preventive visit done' : `call counted${modeText}`}${ticket.isBillable ? ' (billable)' : ''}` } });
  if (ticket.type !== 'AMC_CALL' || ticket.isBillable || contract.usageAlertSentAt) return;
  const settings = await settingsService.getSettings();
  let alertMsg = '';
  const unit = mode === 'ONSITE' ? (contract.onsiteCallUnit || 'UNLIMITED') : (contract.remoteCallUnit || 'UNLIMITED');
  const limitRaw = mode === 'ONSITE' ? contract.onsiteCallsLimit : contract.remoteCallsLimit;
  if (unit === 'CALLS' && Number(limitRaw) > 0) {
    const used = await prisma.amcusage.count({ where: { contractId: contract.id, kind: 'CALL', callMode: mode, billable: false } });
    if (used * 100 / Number(limitRaw) >= settings.amc.usageAlertPercent) alertMsg = `${used} of ${Number(limitRaw)} ${mode.toLowerCase()} calls used`;
  } else if (unit === 'HOURS' && Number(limitRaw) > 0) {
    const rows = await prisma.amcusage.findMany({ where: { contractId: contract.id, kind: 'CALL', callMode: mode, billable: false }, select: { hoursUsed: true } });
    const usedHrs = rows.reduce((s, r) => s + Number(r.hoursUsed || 0), 0);
    if (usedHrs * 100 / Number(limitRaw) >= settings.amc.usageAlertPercent) alertMsg = `${Number(usedHrs.toFixed(1))} of ${Number(limitRaw)} ${mode.toLowerCase()} hours used`;
  } else if (contract.callsAllowed) {
    const used = await prisma.amcusage.count({ where: { contractId: contract.id, kind: 'CALL', billable: false } });
    if (used * 100 / contract.callsAllowed >= settings.amc.usageAlertPercent) alertMsg = `${used} of ${contract.callsAllowed} calls used`;
  }
  if (!alertMsg) return;
  const claimed = await prisma.amccontract.updateMany({ where: { id: contract.id, usageAlertSentAt: null }, data: { usageAlertSentAt: now } });
  if (!claimed.count) return;
  await prisma.amcevent.create({ data: { contractId: contract.id, kind: 'USAGE_ALERT', message: alertMsg } });
  const people = new Set([contract.ownerId, ...(await managersFor(contract.branchId))]);
  for (const u of people) await notifyRef(u, 'AMC allowance nearly used', `${contract.contractNumber} · ${alertMsg}`, contract.id, 'CONTRACT');
}

async function managersFor(branchId) {
  const users = await prisma.user.findMany({ where: { isActive: true, role: { in: ['ADMIN', 'MANAGER'] }, OR: [{ branchId }, { allowedBranches: { some: { branchId } } }] }, select: { id: true } });
  return users.map(u => u.id);
}

// Ticket for one scheduled preventive visit. actor = the staff member, or null when the scheduler creates it.
async function createPpmTicket(visit, contract, actor = null) {
  const settings = await settingsService.getSettings();
  const total = await prisma.amcschedule.count({ where: { contractId: contract.id } });
  const customer = await prisma.customer.findUnique({ where: { id: contract.customerId } });
  const priority = settings.defaultPriority.PPM || 'LOW';
  const sc = slaConfig(settings, contract, priority);
  const now = new Date();
  // The SLA runs from the visit's due date when that is still ahead.
  const start = visit.dueDate > now ? visit.dueDate : now;
  const due = slaDates(start, sc.target, sc.hours, settings.warnPercent);
  const assignedToId = contract.defaultEngineerId && await canWorkTicket(contract.defaultEngineerId, contract.branchId, contract.id) ? contract.defaultEngineerId : null;
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      const ticket = await prisma.$transaction(async tx => {
        const t = await tx.ticket.create({ data: {
          ticketNumber: await nextNumber(tx, now), type: 'PPM', title: `Preventive visit ${visit.visitNo} of ${total} · ${contract.title}`.slice(0, 200), priority, source: 'AUTO',
          status: assignedToId ? 'ASSIGNED' : 'NEW', branchId: contract.branchId, customerId: contract.customerId, leadId: customer?.leadId || null, contractId: contract.id,
          siteAddress: contract.siteAddress || customer?.shippingAddress || null, contactName: contract.siteContactName || customer?.name || null, contactPhone: contract.siteContactPhone || customer?.phone || null,
          contactEmail: customer?.email || null, assignedToId, createdById: actor?.id || contract.ownerId, ...due,
          description: `Planned preventive maintenance due ${visit.dueDate.toISOString().slice(0, 10)} under ${contract.contractNumber}.`,
          events: { create: [{ actorId: actor?.id || null, kind: 'CREATED', message: actor ? 'Preventive visit ticket created from the contract schedule' : 'Preventive visit ticket created automatically from the contract schedule' }] } } });
        const claimed = await tx.amcschedule.updateMany({ where: { id: visit.id, ticketId: null }, data: { ticketId: t.id } });
        if (claimed.count !== 1) throw { statusCode: 409, message: 'This visit already has a ticket' };
        await tx.amcevent.create({ data: { contractId: contract.id, actorId: actor?.id || null, kind: 'PPM_TICKET', message: `Visit ${visit.visitNo}: ${t.ticketNumber} created` } });
        return t;
      });
      if (assignedToId && assignedToId !== actor?.id) await notify(assignedToId, 'Preventive visit assigned to you', `${ticket.ticketNumber} · ${ticket.title}`, ticket.id);
      return ticket;
    } catch (err) { if (err.code !== 'P2002') throw err; }
  }
  fail('Could not allocate a ticket number. Try again.', 409);
}

// ─── Canned replies ──────────────────────────────────────────────────────────
async function listCannedReplies(user) { await rules(user, 'view'); return prisma.cannedreply.findMany({ orderBy: { title: 'asc' } }); }
function cannedInput(input) {
  const title = str(input?.title, 150, 'Title', true), body = str(input?.body, 5000, 'Reply text', true);
  return { title, body };
}
async function createCannedReply(input, user) { await rules(user, 'configure'); return prisma.cannedreply.create({ data: { ...cannedInput(input), createdById: user.id } }); }
async function updateCannedReply(id, input, user) {
  await rules(user, 'configure');
  if (!await prisma.cannedreply.findUnique({ where: { id } })) fail('Saved reply not found', 404);
  return prisma.cannedreply.update({ where: { id }, data: cannedInput(input) });
}
async function deleteCannedReply(id, user) {
  await rules(user, 'configure');
  const r = await prisma.cannedreply.deleteMany({ where: { id } });
  if (!r.count) fail('Saved reply not found', 404);
  return { deleted: true };
}

// ─── Notifications ───────────────────────────────────────────────────────────
async function notify(userId, title, message, ticketId) { return notifyRef(userId, title, message, ticketId, 'TICKET'); }
async function notifyRef(userId, title, message, referenceId, referenceType) {
  try {
    const n = await prisma.notification.create({ data: { userId, title, message, type: referenceType, referenceId, referenceType } });
    try { require('../socket').emitToUser(userId, 'notification:new', n); } catch { /* socket not running (tests) */ }
  } catch (err) { console.error('[Tickets] Could not send notification', err.message); }
}

module.exports = {
  rules, ownScope, getTicket, listTickets, stats, createTicket, updateTicket, assignTicket, changeStatus, addComment, mergeTicket,
  assignees, canWorkTicket, listCannedReplies, createCannedReply, updateCannedReply, deleteCannedReply, notify, notifyRef, managersFor,
  createPpmTicket, recordUsage, slaConfig, moveTicket, forViewer, warrantyFor, load, nextNumber,
  TRANSITIONS, OPEN_STATES, LABEL
};
