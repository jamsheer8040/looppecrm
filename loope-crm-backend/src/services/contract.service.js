// AMC contracts — phase 2 of docs/TICKET-MANAGEMENT-PLAN.md.
// Scope OWN: contracts the user owns, created or is the default engineer for, or on customers they manage.
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const { branchFilter, assertBranchAccess } = require('../utils/branchScope');
const { loadMoney } = require('../utils/branchCurrency');
const { roundTo } = require('../utils/quoteDiscount');
const { getUserPermissions } = require('./privilege.service');
const settingsService = require('./ticketSettings.service');
const amc = require('../utils/amc');
const { currentManager, setFirstOwner } = require('../utils/accountOwner');
const { newAssignee, changeAssignee, notifyAssigned } = require('../utils/assignee');

const fail = (message, statusCode = 400, extra) => { throw { statusCode, message, ...(extra || {}) }; };
const person = { select: { id: true, name: true, role: true } };
const COVERAGE = ['COMPREHENSIVE', 'NON_COMPREHENSIVE'];
const CALL_UNITS = ['UNLIMITED', 'CALLS', 'HOURS'];
const BILLING = ['ONE_TIME', 'MONTHLY', 'QUARTERLY', 'HALF_YEARLY', 'YEARLY'];
const PRIORITIES = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];
const OPEN_TICKET = ['NEW', 'ASSIGNED', 'SCHEDULED', 'IN_PROGRESS', 'ON_HOLD', 'REOPENED'];

const listInclude = { customer: { select: { id: true, name: true, company: true } }, owner: person, defaultEngineer: person };
const detailInclude = {
  ...listInclude,
  customer: { select: { id: true, name: true, company: true, phone: true, email: true, shippingAddress: true, accountManagerId: true } },
  branch: { select: { id: true, name: true, code: true } },
  createdBy: person,
  assets: { include: { product: { select: { id: true, name: true, sku: true } }, salesOrder: { select: { id: true, orderNumber: true } } }, orderBy: { createdAt: 'asc' } },
  schedule: { include: { ticket: { select: { id: true, ticketNumber: true, status: true, assignedTo: person } } }, orderBy: { visitNo: 'asc' } },
  events: { include: { actor: person }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }] },
  renewedFrom: { select: { id: true, contractNumber: true, status: true } },
  renewedTo: { select: { id: true, contractNumber: true, status: true } },
  engineers: { include: { user: { select: { id: true, name: true, role: true, companyName: true, isActive: true } } }, orderBy: { createdAt: 'asc' } }
};

// ─── Permissions and scope ───────────────────────────────────────────────────
async function rules(user, action = 'view') {
  if (user.role === 'SUPER') return { scope: 'ALL', view: true, create: true, edit: true, manage: true, override: true };
  const entry = (await getUserPermissions(user.id)).effectivePermissions.contracts || {};
  if (!entry[action]) fail(`Contract ${action} permission required`, 403);
  return entry;
}
// Sales agents also see unassigned contracts, which they can take.
const ownScope = user => ({ OR: [...(user.role === 'AGENT' ? [{ ownerId: null }] : []), { ownerId: user.id }, { createdById: user.id }, { defaultEngineerId: user.id }, { customer: { accountManagerId: user.id } }] });
const scoped = (user, permissions) => (user.role !== 'SUPER' && permissions.scope !== 'ALL') ? [ownScope(user)] : [];

async function load(id, user, action = 'view', include = detailInclude) {
  const permissions = await rules(user, action);
  if (typeof id !== 'string' || !id) fail('Contract not found', 404);
  const contract = await prisma.amccontract.findFirst({ where: { id, AND: scoped(user, permissions) }, include });
  if (!contract) fail('Contract not found', 404);
  assertBranchAccess(contract, user);
  return { contract, permissions };
}

async function usageFor(contractId) {
  const [usageRows, openRows, callsBillable, schedule] = await Promise.all([
    prisma.amcusage.findMany({ where: { contractId, kind: 'CALL', billable: false }, select: { callMode: true, hoursUsed: true } }),
    prisma.ticket.findMany({ where: { contractId, type: 'AMC_CALL', isBillable: false, status: { in: OPEN_TICKET } }, select: { callMode: true } }),
    prisma.ticket.count({ where: { contractId, type: 'AMC_CALL', isBillable: true, status: { not: 'CANCELLED' } } }),
    prisma.amcschedule.findMany({ where: { contractId }, select: { dueDate: true, doneAt: true } })
  ]);
  let remoteCallsUsed = 0, remoteHoursUsed = 0, onsiteCallsUsed = 0, onsiteHoursUsed = 0;
  for (const r of usageRows) {
    const hrs = Number(r.hoursUsed || 0);
    if (r.callMode === 'ONSITE') { onsiteCallsUsed++; onsiteHoursUsed += hrs; }
    else { remoteCallsUsed++; remoteHoursUsed += hrs; }
  }
  let remoteOpen = 0, onsiteOpen = 0;
  for (const o of openRows) {
    if (o.callMode === 'ONSITE') onsiteOpen++;
    else remoteOpen++;
  }
  return {
    callsUsed: usageRows.length,
    callsOpen: openRows.length,
    callsBillable,
    remoteCallsUsed,
    remoteHoursUsed,
    onsiteCallsUsed,
    onsiteHoursUsed,
    remoteOpen,
    onsiteOpen,
    schedule
  };
}

async function getContract(id, user) {
  const { contract, permissions } = await load(id, user);
  const settings = await settingsService.getSettings();
  const usage = amc.usageSummary(contract, await usageFor(id));
  return {
    ...contract, usage, displayStatus: amc.displayStatus(contract, settings.amc.expiringDays), daysLeft: amc.daysLeft(contract),
    can: {
      editDraft: contract.status === 'DRAFT' && !!permissions.create,
      edit: ['DRAFT', 'ACTIVE'].includes(contract.status) && !!(contract.status === 'DRAFT' ? permissions.create : permissions.edit),
      activate: contract.status === 'DRAFT' && !!permissions.manage,
      cancel: ['DRAFT', 'ACTIVE'].includes(contract.status) && !!permissions.manage,
      renew: ['ACTIVE', 'EXPIRED'].includes(contract.status) && !contract.renewedTo && !!permissions.manage,
      schedule: contract.status === 'ACTIVE' && !!permissions.edit
    }
  };
}

// ─── List and stats ──────────────────────────────────────────────────────────
async function listContracts(query, user, req) {
  const permissions = await rules(user);
  const page = Number(query.page || 1), limit = Number(query.limit || 25);
  if (!Number.isSafeInteger(page) || page < 1 || !Number.isSafeInteger(limit) || limit < 1 || limit > 200) fail('Use a positive page and a limit between 1 and 200');
  const settings = await settingsService.getSettings();
  const today = amc.dateOnly(amc.dubaiToday());
  const where = { AND: [branchFilter(user, req), ...scoped(user, permissions)] };
  if (query.status === 'EXPIRING') where.AND.push({ status: 'ACTIVE', endDate: { gte: today, lte: new Date(today.getTime() + settings.amc.expiringDays * 86400000) } });
  else if (query.status) { if (!['DRAFT', 'ACTIVE', 'EXPIRED', 'RENEWED', 'CANCELLED'].includes(query.status)) fail('Invalid contract status'); where.AND.push({ status: query.status }); }
  if (query.customerId) where.AND.push({ customerId: String(query.customerId) });
  if (query.activeOnly === 'true') where.AND.push({ status: 'ACTIVE', startDate: { lte: today }, endDate: { gte: today } });
  if (query.search) {
    const q = String(query.search).slice(0, 100);
    where.AND.push({ OR: [{ contractNumber: { contains: q } }, { title: { contains: q } }, { customer: { name: { contains: q } } }, { customer: { company: { contains: q } } }] });
  }
  const [items, total] = await Promise.all([
    prisma.amccontract.findMany({ where, include: listInclude, skip: (page - 1) * limit, take: limit, orderBy: [{ endDate: 'asc' }, { id: 'asc' }] }),
    prisma.amccontract.count({ where })
  ]);
  const withUsage = await Promise.all(items.map(async c => ({ ...c, usage: amc.usageSummary(c, await usageFor(c.id)), displayStatus: amc.displayStatus(c, settings.amc.expiringDays), daysLeft: amc.daysLeft(c) })));
  return { items: withUsage, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } };
}

async function stats(user, req) {
  const permissions = await rules(user);
  const settings = await settingsService.getSettings();
  const base = [branchFilter(user, req), ...scoped(user, permissions)];
  const today = amc.dateOnly(amc.dubaiToday());
  const soon = new Date(today.getTime() + settings.amc.expiringDays * 86400000);
  const [active, expiring, overduePpm, drafts] = await Promise.all([
    prisma.amccontract.count({ where: { AND: [...base, { status: 'ACTIVE' }] } }),
    prisma.amccontract.count({ where: { AND: [...base, { status: 'ACTIVE', endDate: { gte: today, lte: soon } }] } }),
    prisma.amcschedule.count({ where: { doneAt: null, dueDate: { lt: today }, contract: { AND: [...base, { status: 'ACTIVE' }] } } }),
    prisma.amccontract.count({ where: { AND: [...base, { status: 'DRAFT' }] } })
  ]);
  return { active, expiring, overduePpm, drafts, expiringDays: settings.amc.expiringDays };
}

// ─── Validation ──────────────────────────────────────────────────────────────
const text = (v, max, label, required = false) => {
  if (v == null || v === '') { if (required) fail(`${label} is required`); return null; }
  if (typeof v !== 'string' || v.trim().length > max) fail(`${label} must be text up to ${max} characters`);
  const t = v.trim(); if (required && !t) fail(`${label} is required`); return t || null;
};
// decimals: of the branch's base currency
const money = (v, label, decimals, required = false) => {
  if (v == null || v === '') { if (required) fail(`${label} is required`); return null; }
  const n = Number(v); if (!Number.isFinite(n) || n < 0 || n > 1e11) fail(`${label} must be a positive amount`);
  return roundTo(n, decimals);
};

function slaInput(v) {
  if (v == null) return null;
  if (typeof v !== 'object') fail('Contract SLA is invalid');
  const out = {};
  for (const p of PRIORITIES) {
    if (!v[p]) continue;
    const { response, resolution } = v[p];
    if (!Number.isInteger(response) || response < 1 || response > 43200 || !Number.isInteger(resolution) || resolution < response || resolution > 86400) fail(`${p}: enter response and resolution minutes (resolution not shorter than response)`);
    out[p] = { response, resolution, allHours: !!v[p].allHours };
  }
  return Object.keys(out).length ? out : null;
}
function hoursInput(v) {
  if (v == null) return null;
  const time = /^([01]\d|2[0-3]):[0-5]\d$/;
  if (!Array.isArray(v.days) || !v.days.length || v.days.some(d => !Number.isInteger(d) || d < 0 || d > 6) || !time.test(v.start) || !time.test(v.end) || v.start >= v.end) fail('Coverage hours need working days and a start before the end');
  return { days: [...new Set(v.days)].sort(), start: v.start, end: v.end };
}

async function assetsInput(list, customerId) {
  if (list == null) return null;
  if (!Array.isArray(list) || list.length > 200) fail('Covered assets must be a list of up to 200 items');
  const out = [];
  for (const a of list) {
    if (!a || typeof a !== 'object') fail('Covered asset is invalid');
    const row = { description: text(a.description, 300, 'Asset description', true), quantity: Number(a.quantity ?? 1),
      serialNumber: text(a.serialNumber, 100, 'Serial number'), location: text(a.location, 200, 'Location'), productId: a.productId || null, salesOrderId: a.salesOrderId || null };
    if (!Number.isInteger(row.quantity) || row.quantity < 1 || row.quantity > 100000) fail('Asset quantity must be a whole number');
    if (row.productId && !await prisma.product.findUnique({ where: { id: row.productId } })) fail('Select a valid product for each asset');
    if (row.salesOrderId) {
      const order = await prisma.salesorder.findUnique({ where: { id: row.salesOrderId }, select: { customerId: true } });
      if (!order || order.customerId !== customerId) fail('Covered assets can only come from this customer\'s sales orders');
    }
    if (typeof a.id === 'string') row.id = a.id;
    out.push(row);
  }
  return out;
}

async function canBeEngineer(userId, branchId) { return require('./ticket.service').canWorkTicket(userId, branchId, 'ANY'); }

// The default engineer always has access to the contract's tickets.
async function grantDefaultEngineer(contractId, actor) {
  const c = await prisma.amccontract.findUnique({ where: { id: contractId }, select: { defaultEngineerId: true } });
  if (!c?.defaultEngineerId) return;
  try { await prisma.amccontractengineer.create({ data: { contractId, userId: c.defaultEngineerId } }); }
  catch (err) { if (err.code !== 'P2002') throw err; }
}

// ─── Engineers with access (internal and external) ───────────────────────────
async function addEngineer(id, input, user) {
  const { contract } = await load(id, user, 'edit', {});
  if (['CANCELLED', 'RENEWED', 'EXPIRED'].includes(contract.status)) fail('This contract is closed', 409);
  const target = await prisma.user.findUnique({ where: { id: input?.userId || '' } });
  if (!target || !['ENGINEER', 'EXTERNAL_ENGINEER'].includes(target.role)) fail('Choose an engineer or external engineer');
  if (!await canBeEngineer(target.id, contract.branchId)) fail("This engineer is inactive or not assigned to the contract's branch");
  try { await prisma.amccontractengineer.create({ data: { contractId: id, userId: target.id } }); }
  catch (err) { if (err.code === 'P2002') fail('This engineer already has access', 409); throw err; }
  await prisma.amcevent.create({ data: { contractId: id, actorId: user.id, kind: 'ENGINEER', message: `${target.name}${target.companyName ? ` (${target.companyName})` : ''} given access` } });
  return getContract(id, user);
}
async function removeEngineer(id, userId, user) {
  const { contract } = await load(id, user, 'edit', {});
  if (contract.defaultEngineerId === userId) fail('Change the default engineer first', 409);
  const r = await prisma.amccontractengineer.deleteMany({ where: { contractId: id, userId } });
  if (!r.count) fail('Engineer not found on this contract', 404);
  const target = await prisma.user.findUnique({ where: { id: userId }, select: { name: true } });
  await prisma.amcevent.create({ data: { contractId: id, actorId: user.id, kind: 'ENGINEER', message: `${target?.name || 'Engineer'} access removed` } });
  return getContract(id, user);
}
async function eligibleEngineers(id, user) {
  const { contract } = await load(id, user, 'edit', {});
  const users = await prisma.user.findMany({ where: { isActive: true, role: { in: ['ENGINEER', 'EXTERNAL_ENGINEER'] } }, select: { id: true, name: true, role: true, companyName: true }, orderBy: { name: 'asc' } });
  const out = [];
  for (const u of users) if (await canBeEngineer(u.id, contract.branchId)) out.push(u);
  return out;
}

const LABELS = { title: 'title', coverage: 'coverage', startDate: 'start date', endDate: 'end date', callsAllowed: 'calls allowed',
  remoteCallUnit: 'remote support type', remoteCallsLimit: 'remote limit', onsiteCallUnit: 'onsite support type', onsiteCallsLimit: 'onsite limit',
  ppmVisits: 'preventive visits', contractValue: 'value',
  billingPlan: 'billing', extraCallRate: 'extra call rate', sla: 'service levels', coverageHours: 'coverage hours', siteAddress: 'site address', siteContactName: 'site contact',
  siteContactPhone: 'site phone', terms: 'terms', notes: 'notes', paymentStatus: 'payment status', invoiceRef: 'invoice reference', ownerId: 'account owner', defaultEngineerId: 'default engineer' };
const FIELDS = ['customerId', 'title', 'coverage', 'startDate', 'endDate', 'callsAllowed', 'remoteCallUnit', 'remoteCallsLimit', 'onsiteCallUnit', 'onsiteCallsLimit',
  'ppmVisits', 'contractValue', 'billingPlan', 'extraCallRate', 'sla', 'coverageHours',
  'siteAddress', 'siteContactName', 'siteContactPhone', 'terms', 'notes', 'paymentStatus', 'invoiceRef', 'ownerId', 'defaultEngineerId', 'assets', 'expectedRevision'];
// Once active, the entitlement and period are fixed (renew to change them).
const ACTIVE_EDITABLE = ['title', 'siteAddress', 'siteContactName', 'siteContactPhone', 'terms', 'notes', 'paymentStatus', 'invoiceRef', 'ownerId', 'defaultEngineerId', 'assets', 'expectedRevision'];

async function fields(input, { customer, branchId, partial }) {
  const data = {};
  const has = k => !partial || k in input;
  if (has('title')) data.title = text(input.title, 200, 'Title', true);
  if (has('coverage')) { if (!COVERAGE.includes(input.coverage)) fail('Choose comprehensive or non-comprehensive'); data.coverage = input.coverage; }
  if (has('startDate') || has('endDate')) {
    const start = amc.dateOnly(input.startDate), end = amc.dateOnly(input.endDate);
    if (!start || !end) fail('Enter the start and end dates (YYYY-MM-DD)');
    if (end < start) fail('The end date must be after the start date');
    if (amc.daysBetween(start, end) > 366 * 5) fail('A contract period can be at most 5 years');
    data.startDate = start; data.endDate = end;
  }
  if (has('callsAllowed')) {
    if (input.callsAllowed == null || input.callsAllowed === '') data.callsAllowed = null;
    else { const n = Number(input.callsAllowed); if (!Number.isInteger(n) || n < 0 || n > 10000) fail('Calls allowed must be a whole number (blank = unlimited)'); data.callsAllowed = n; }
  }
  const parseModeEntitlement = (unitKey, limitKey, label) => {
    const unit = has(unitKey) ? String(input[unitKey] || 'UNLIMITED').toUpperCase() : null;
    if (unit != null) {
      if (!CALL_UNITS.includes(unit)) fail(`${label} type must be Unlimited, Calls, or Hours`);
      data[unitKey] = unit;
      if (unit === 'UNLIMITED') data[limitKey] = null;
    }
    if (has(limitKey) && unit !== 'UNLIMITED') {
      const raw = input[limitKey];
      if (raw == null || raw === '') {
        data[limitKey] = null;
        if (!unit) data[unitKey] = 'UNLIMITED';
      } else {
        const n = Number(raw);
        if (!Number.isFinite(n) || n < 0 || n > 10000) fail(`${label} limit must be between 0 and 10,000`);
        if ((unit === 'CALLS') && !Number.isInteger(n)) fail(`${label} call limit must be a whole number`);
        data[limitKey] = Math.round(n * 100) / 100;
      }
    }
  };
  parseModeEntitlement('remoteCallUnit', 'remoteCallsLimit', 'Remote support');
  parseModeEntitlement('onsiteCallUnit', 'onsiteCallsLimit', 'Onsite support');
  if (has('ppmVisits')) { const n = Number(input.ppmVisits ?? 0); if (!Number.isInteger(n) || n < 0 || n > 52) fail('Preventive visits must be 0 to 52'); data.ppmVisits = n; }
  const decimals = has('contractValue') || has('extraCallRate') ? (await loadMoney(prisma)).decimalsFor(branchId) : 2;
  if (has('contractValue')) data.contractValue = money(input.contractValue, 'Contract value', decimals, true);
  if (has('billingPlan')) { if (!BILLING.includes(input.billingPlan)) fail('Choose a billing plan'); data.billingPlan = input.billingPlan; }
  if (has('extraCallRate')) data.extraCallRate = money(input.extraCallRate, 'Extra call rate', decimals);
  if (has('sla')) data.sla = slaInput(input.sla);
  if (has('coverageHours')) data.coverageHours = hoursInput(input.coverageHours);
  for (const [k, max, label] of [['siteAddress', 2000, 'Site address'], ['siteContactName', 150, 'Site contact'], ['siteContactPhone', 50, 'Site contact phone'], ['terms', 20000, 'Terms'], ['notes', 5000, 'Notes'], ['paymentStatus', 50, 'Payment status'], ['invoiceRef', 100, 'Invoice reference']])
    if (has(k)) data[k] = text(input[k], max, label);
  if (has('defaultEngineerId')) {
    if (input.defaultEngineerId && !await canBeEngineer(input.defaultEngineerId, branchId)) fail('Select an engineer who can work tickets in this branch');
    data.defaultEngineerId = input.defaultEngineerId || null;
  }
  // JSON columns: Prisma needs DbNull to clear them.
  const { Prisma } = require('@prisma/client');
  for (const k of ['sla', 'coverageHours']) if (k in data && data[k] === null) data[k] = Prisma.DbNull;
  return data;
}

async function nextNumber(tx, now = new Date()) {
  const prefix = `AMC-${now.getUTCFullYear()}-`;
  const last = await tx.amccontract.findFirst({ where: { contractNumber: { startsWith: prefix } }, orderBy: { contractNumber: 'desc' }, select: { contractNumber: true } });
  return `${prefix}${String(last ? Number(last.contractNumber.slice(prefix.length)) + 1 : 1).padStart(4, '0')}`;
}

// ─── Create / update ─────────────────────────────────────────────────────────
async function createContract(input, user) {
  await rules(user, 'create');
  if (!input || Object.keys(input).some(k => !FIELDS.includes(k) || k === 'expectedRevision')) fail('Invalid contract fields');
  if (!input.customerId) fail('Select the customer');
  const customer = await require('./customer.service').getCustomerById(input.customerId, user);
  assertBranchAccess({ branchId: customer.branchId }, user);
  const data = await fields({ coverage: 'COMPREHENSIVE', billingPlan: 'ONE_TIME', contractValue: 0, ppmVisits: 0, ...input }, { customer, branchId: customer.branchId, partial: false });
  const assets = await assetsInput(input.assets || [], customer.id);
  // Starts with the customer's owner; without one, the signed-in user. null leaves it unassigned.
  const ownerId = await newAssignee(prisma, input.ownerId, user, customer.branchId, (await currentManager(prisma, customer.id))?.id || user.id);
  const siteAddress = data.siteAddress || customer.shippingAddress || null;
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      const created = await prisma.$transaction(async tx => tx.amccontract.create({ data: {
        ...data, ownerId, siteAddress, contractNumber: await nextNumber(tx), customerId: customer.id, branchId: customer.branchId, createdById: user.id,
        assets: { create: assets.map(({ id, ...a }) => a) },
        events: { create: { actorId: user.id, kind: 'CREATED', message: 'Contract drafted' } } } }));
      await grantDefaultEngineer(created.id, user);
      await ownerSet(created, ownerId, user);
      return getContract(created.id, user);
    } catch (err) { if (err.code !== 'P2002') throw err; }
  }
  fail('Could not allocate a contract number. Try again.', 409);
}

// The first person given a contract becomes the owner of a customer without one.
async function ownerSet(contract, ownerId, user) {
  await setFirstOwner(prisma, { customerId: contract.customerId, userId: ownerId, actorId: user.id });
  await notifyAssigned(ownerId, user, 'AMC contract assigned to you', `${contract.contractNumber} · ${contract.title}`, contract.id, 'CONTRACT');
}

async function updateContract(id, input, user) {
  const { contract } = await load(id, user, 'view', { assets: true });
  if (!input || Object.keys(input).some(k => !FIELDS.includes(k) || k === 'customerId')) fail('Invalid contract fields');
  if (!Number.isSafeInteger(input.expectedRevision) || input.expectedRevision !== contract.revision) fail('This contract changed. Refresh it before saving.', 409);
  if (contract.status === 'DRAFT') await rules(user, 'create');
  else if (contract.status === 'ACTIVE') {
    await rules(user, 'edit');
    const locked = Object.keys(input).filter(k => !ACTIVE_EDITABLE.includes(k));
    if (locked.length) fail('Dates, entitlement, SLA and value are fixed once a contract is active. Renew it to change them.', 409);
  } else fail('Only draft or active contracts can be edited', 409);
  if (user.role === 'AGENT' && contract.ownerId === null && contract.createdById !== user.id) fail('Take this contract before changing it', 403);
  const data = await fields(input, { branchId: contract.branchId, partial: true });
  const ownerId = input.ownerId === undefined || input.ownerId === '' ? contract.ownerId : input.ownerId;
  const ownerChanged = ownerId !== contract.ownerId;
  if (ownerChanged) { await changeAssignee(prisma, ownerId, contract.ownerId, user, contract.branchId); data.ownerId = ownerId; }
  const assets = 'assets' in input ? await assetsInput(input.assets, contract.customerId) : null;
  await prisma.$transaction(async tx => {
    const r = await tx.amccontract.updateMany({ where: { id, revision: contract.revision }, data: { ...data, revision: { increment: 1 } } });
    if (r.count !== 1) fail('This contract changed. Refresh it before saving.', 409);
    if (assets) {
      const keep = assets.filter(a => a.id && contract.assets.some(x => x.id === a.id));
      const removed = contract.assets.filter(x => !keep.some(a => a.id === x.id)).map(x => x.id);
      if (removed.length && await tx.ticket.count({ where: { contractAssetId: { in: removed } } })) fail('An asset that has tickets cannot be removed');
      if (removed.length) await tx.amccontractasset.deleteMany({ where: { id: { in: removed } } });
      for (const { id: assetId, ...a } of keep) await tx.amccontractasset.update({ where: { id: assetId }, data: a });
      const added = assets.filter(a => !a.id || !contract.assets.some(x => x.id === a.id)).map(({ id: _, ...a }) => ({ ...a, contractId: id }));
      if (added.length) await tx.amccontractasset.createMany({ data: added });
    }
    const norm = v => v instanceof Date ? amc.key(v) : (v && typeof v === 'object' && typeof v.toNumber === 'function') ? v.toNumber() : (v && typeof v === 'object') ? JSON.stringify(v) : v ?? null;
    const changed = Object.keys(data).filter(k => norm(data[k]?.constructor?.name === 'DbNull' || data[k] === require('@prisma/client').Prisma.DbNull ? null : data[k]) !== norm(contract[k]));
    if (assets) changed.push('equipment');
    if (changed.length) await tx.amcevent.create({ data: { contractId: id, actorId: user.id, kind: 'UPDATED', message: `Updated ${changed.map(k => LABELS[k] || k).join(', ')}` } });
  });
  await grantDefaultEngineer(id, user);
  if (ownerChanged) await ownerSet(contract, ownerId, user);
  return getContract(id, user);
}

// ─── Lifecycle ───────────────────────────────────────────────────────────────
async function activateContract(id, input, user) {
  const { contract } = await load(id, user, 'manage', { renewedFrom: true });
  if (input?.expectedRevision !== contract.revision) fail('This contract changed. Refresh it before saving.', 409);
  if (contract.status !== 'DRAFT') fail('Only a draft contract can be activated', 409);
  if (amc.key(contract.endDate) < amc.dubaiToday()) fail('The end date has passed. Update the dates first.');
  const dates = amc.ppmDates(contract.startDate, contract.endDate, contract.ppmVisits);
  await prisma.$transaction(async tx => {
    const r = await tx.amccontract.updateMany({ where: { id, revision: contract.revision, status: 'DRAFT' }, data: { status: 'ACTIVE', activatedAt: new Date(), revision: { increment: 1 } } });
    if (r.count !== 1) fail('This contract changed. Refresh it before saving.', 409);
    if (dates.length) await tx.amcschedule.createMany({ data: dates.map((d, i) => ({ contractId: id, visitNo: i + 1, dueDate: amc.dateOnly(d) })) });
    await tx.amcevent.create({ data: { contractId: id, actorId: user.id, kind: 'ACTIVATED', message: `Contract activated${dates.length ? `; ${dates.length} preventive visits scheduled` : ''}` } });
    // A renewal takes over from the contract it renews.
    if (contract.renewedFrom && ['ACTIVE', 'EXPIRED'].includes(contract.renewedFrom.status)) {
      await tx.amccontract.update({ where: { id: contract.renewedFrom.id }, data: { status: 'RENEWED', revision: { increment: 1 } } });
      await tx.amcevent.create({ data: { contractId: contract.renewedFrom.id, actorId: user.id, kind: 'RENEWED', message: `Renewed by ${contract.contractNumber}` } });
    }
  });
  await require('./incentiveStars.service').awardSafe({
    userId: contract.ownerId || user.id,
    branchId: contract.branchId,
    ruleKey: 'AMC_ACTIVATED',
    title: `AMC contract ${contract.contractNumber} activated`,
    sourceType: 'CONTRACT',
    sourceId: id,
    dedupeKey: `AMC_ACTIVATED:${id}`
  });
  return getContract(id, user);
}

async function cancelContract(id, input, user) {
  const { contract } = await load(id, user, 'manage', {});
  if (input?.expectedRevision !== contract.revision) fail('This contract changed. Refresh it before saving.', 409);
  if (!['DRAFT', 'ACTIVE'].includes(contract.status)) fail('Only draft or active contracts can be cancelled', 409);
  const reason = text(input.reason, 2000, 'Reason', true);
  await prisma.$transaction(async tx => {
    // A cancelled renewal draft releases the original contract so it can be renewed again.
    const releases = contract.status === 'DRAFT' && contract.renewedFromId;
    const r = await tx.amccontract.updateMany({ where: { id, revision: contract.revision }, data: { status: 'CANCELLED', cancelledAt: new Date(), revision: { increment: 1 }, ...(releases ? { renewedFromId: null } : {}) } });
    if (r.count !== 1) fail('This contract changed. Refresh it before saving.', 409);
    await tx.amcevent.create({ data: { contractId: id, actorId: user.id, kind: 'CANCELLED', message: `Contract cancelled · ${reason}` } });
    if (releases) await tx.amcevent.create({ data: { contractId: contract.renewedFromId, actorId: user.id, kind: 'RENEWAL', message: `Renewal draft ${contract.contractNumber} cancelled` } });
  });
  return getContract(id, user);
}

async function renewContract(id, user) {
  const { contract } = await load(id, user, 'manage', { assets: true, renewedTo: true });
  if (!['ACTIVE', 'EXPIRED'].includes(contract.status)) fail('Only active or expired contracts can be renewed', 409);
  if (contract.renewedTo) fail(`Already renewed as ${contract.renewedTo.contractNumber}`, 409);
  const period = amc.renewalPeriod(contract.startDate, contract.endDate);
  const { Prisma } = require('@prisma/client');
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      const created = await prisma.$transaction(async tx => {
        const c = await tx.amccontract.create({ data: {
          contractNumber: await nextNumber(tx), title: contract.title, customerId: contract.customerId, branchId: contract.branchId, coverage: contract.coverage,
          startDate: amc.dateOnly(period.startDate), endDate: amc.dateOnly(period.endDate), callsAllowed: contract.callsAllowed,
          remoteCallUnit: contract.remoteCallUnit, remoteCallsLimit: contract.remoteCallsLimit, onsiteCallUnit: contract.onsiteCallUnit, onsiteCallsLimit: contract.onsiteCallsLimit,
          ppmVisits: contract.ppmVisits,
          contractValue: contract.contractValue, billingPlan: contract.billingPlan, extraCallRate: contract.extraCallRate,
          sla: contract.sla ?? Prisma.DbNull, coverageHours: contract.coverageHours ?? Prisma.DbNull,
          siteAddress: contract.siteAddress, siteContactName: contract.siteContactName, siteContactPhone: contract.siteContactPhone, terms: contract.terms,
          ownerId: contract.ownerId, defaultEngineerId: contract.defaultEngineerId, createdById: user.id, renewedFromId: contract.id,
          assets: { create: contract.assets.map(a => ({ productId: a.productId, salesOrderId: a.salesOrderId, description: a.description, quantity: a.quantity, serialNumber: a.serialNumber, location: a.location })) },
          events: { create: { actorId: user.id, kind: 'CREATED', message: `Renewal draft of ${contract.contractNumber} (unused calls do not carry over)` } } } });
        await tx.amcevent.create({ data: { contractId: contract.id, actorId: user.id, kind: 'RENEWAL', message: `Renewal drafted as ${c.contractNumber}` } });
        return c;
      });
      return getContract(created.id, user);
    } catch (err) { if (err.code !== 'P2002') throw err; }
  }
  fail('Could not allocate a contract number. Try again.', 409);
}

// ─── Preventive visit schedule ───────────────────────────────────────────────
async function reschedule(id, scheduleId, input, user) {
  const { contract } = await load(id, user, 'edit', {});
  if (contract.status !== 'ACTIVE') fail('Only active contracts can be rescheduled', 409);
  const visit = await prisma.amcschedule.findFirst({ where: { id: scheduleId, contractId: id } });
  if (!visit) fail('Visit not found', 404);
  if (visit.doneAt) fail('This visit is already done', 409);
  const due = amc.dateOnly(input?.dueDate);
  if (!due || due < contract.startDate || due > contract.endDate) fail('Choose a date within the contract period');
  await prisma.amcschedule.update({ where: { id: scheduleId }, data: { dueDate: due } });
  await prisma.amcevent.create({ data: { contractId: id, actorId: user.id, kind: 'SCHEDULE', message: `Preventive visit ${visit.visitNo} moved to ${amc.key(due)}` } });
  return getContract(id, user);
}

// Creates the preventive-maintenance ticket for a visit now (instead of waiting for the scheduler).
async function createVisitTicket(id, scheduleId, user) {
  const { contract } = await load(id, user, 'edit', {});
  await require('./ticket.service').rules(user, 'create');
  if (contract.status !== 'ACTIVE') fail('Only active contracts have visits', 409);
  const visit = await prisma.amcschedule.findFirst({ where: { id: scheduleId, contractId: id } });
  if (!visit) fail('Visit not found', 404);
  if (visit.ticketId) fail('This visit already has a ticket', 409);
  const ticket = await require('./ticket.service').createPpmTicket(visit, contract, user);
  return { ticketId: ticket.id };
}

// ─── Documents ───────────────────────────────────────────────────────────────
async function documentData(id, user) {
  const { contract } = await load(id, user);
  return documentDataFor(contract);
}

// Document data for a contract already authorised by the caller (staff check above, or the portal's customer check).
async function documentDataFor(contract) {
  const id = contract.id;
  const usage = amc.usageSummary(contract, await usageFor(id));
  const calls = await prisma.ticket.findMany({ where: { contractId: id, type: { in: ['AMC_CALL', 'PPM'] } },
    select: { ticketNumber: true, type: true, callMode: true, hoursSpent: true, title: true, status: true, createdAt: true, resolvedAt: true, isBillable: true, assignedTo: { select: { name: true } } }, orderBy: { createdAt: 'asc' } });
  const currency = (await loadMoney(prisma)).codeFor(contract.branchId);
  const company = require('./companyProfile.service');
  const issuer = await company.getProfile();
  return { contract, usage, calls, currency, issuer, logo: await company.logoPath(issuer) };
}

async function contractPdf(id, user, kind) {
  return renderContractDoc(await documentData(id, user), kind);
}
async function contractPdfFor(contractId, kind) {
  const contract = await prisma.amccontract.findUnique({ where: { id: contractId }, include: detailInclude });
  if (!contract) fail('Contract not found', 404);
  return renderContractDoc(await documentDataFor(contract), kind);
}
async function renderContractDoc(data, kind) {
  const { render } = await require('./documentTemplates.service').resolveRenderer(kind === 'statement' ? 'amc_statement' : 'amc_contract');
  return { number: data.contract.contractNumber, buffer: await render(data) };
}

module.exports = {
  rules, ownScope, getContract, addEngineer, removeEngineer, eligibleEngineers, listContracts, stats, createContract, updateContract, activateContract, cancelContract, renewContract,
  reschedule, createVisitTicket, contractPdf, contractPdfFor, usageFor, load, detailInclude
};
