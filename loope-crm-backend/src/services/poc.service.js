const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const { branchFilter, getBranchId, assertBranchAccess, allowedBranchIds } = require('../utils/branchScope');
const { fail, dateKey, dubaiDay, scheduleDate } = require('../utils/leadLifecycle');
const { pocDates, completion, progress } = require('../utils/pocLifecycle');
const { getUserPermissions } = require('./privilege.service');
const leadService = require('./lead.service');
const { notifyAssigned } = require('../utils/assignee');
const person = { select: { id: true, name: true } };
const relations = { lead: { select: { id: true, company: true, firstName: true, lastName: true, phone: true } },
  customer: { select: { id: true, name: true } }, vendor: { select: { id: true, name: true } }, assignedTo: person, createdBy: person };
async function rules(user, action = 'view', module = 'pocs') {
  if (user.role === 'SUPER') return { scope: 'ALL', assign: true };
  const permissions = (await getUserPermissions(user.id)).effectivePermissions;
  const entry = permissions[module] || {};
  if (!entry[action]) fail(`${module === 'pocs' ? 'POC' : module} ${action} permission required`, 403);
  return entry;
}
const own = (user, permissions) => user.role === 'AGENT' || permissions.scope !== 'ALL';
const dto = item => ({ ...item, progress: progress(item) });
async function get(id, user, action = 'view') {
  const permissions = await rules(user, action);
  const item = await prisma.poc.findUnique({ where: { id }, include: { ...relations,
    events: { include: { actor: person }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }] } } });
  if (!item) fail('POC not found', 404);
  assertBranchAccess(item, user);
  if (own(user, permissions) && item.assignedToId !== user.id) fail('This POC is not assigned to you', 403);
  return dto(item);
}
async function source(type, id, user) {
  if (!['LEAD', 'DEAL', 'QUOTE', 'SALES_ORDER'].includes(type) || typeof id !== 'string' || !id) fail('Choose a valid source record');
  const module = { LEAD: 'leads', DEAL: 'deals', QUOTE: 'quotes', SALES_ORDER: 'orders' }[type];
  await rules(user, 'view', module);
  let record, leadId, customerId;
  if (type === 'LEAD') { record = await leadService.getLeadById(id, user); leadId = record.id; }
  if (type === 'DEAL') { record = await require('./deal.service').getDealById(id, user); leadId = record.leadId; }
  if (type === 'QUOTE') { record = await require('./quote.service').getQuoteById(id, user); leadId = record.leadId; }
  if (type === 'SALES_ORDER') { record = await require('./order.service').getOrderById(id, user); leadId = record.customer.leadId; customerId = record.customerId; }
  const lead = await leadService.getLeadById(leadId, user);
  const customer = await prisma.customer.findUnique({ where: { leadId } });
  return { lead, customerId: customerId || customer?.id || null, branchId: lead.branchId,
    sourceType: type, sourceId: id, sourceLabel: record.quoteNumber || record.orderNumber || record.title || record.company || 'Lead' };
}
async function assign(id, user, branchId, permissions) {
  if (id !== user.id && (!['SUPER', 'ADMIN', 'MANAGER'].includes(user.role) || !permissions.assign)) fail('POC assignment permission required', 403);
  if (id === null) return; // unassigned
  if (typeof id !== 'string' || !id) fail('Choose a person or Unassigned');
  const target = await prisma.user.findUnique({ where: { id }, include: { allowedBranches: true } });
  if (!target?.isActive || (target.role !== 'SUPER' && !allowedBranchIds(target).includes(branchId))) fail('Select an active employee assigned to this branch');
}
async function create(input, user) {
  const permissions = await rules(user, 'create');
  const allowed = ['title', 'description', 'leadId', 'customerId', 'brandId', 'assignedToId', 'plannedStartDate', 'plannedEndDate', 'sourceType', 'sourceId', 'branchId'];
  if (!input || Object.keys(input).some(k => !allowed.includes(k))) fail('Invalid POC fields');
  const title = typeof input.title === 'string' ? input.title.trim() : '';
  if (!title || title.length > 200) fail('POC title is required (up to 200 characters)');
  const dates = pocDates(input);
  if (input.description != null && (typeof input.description !== 'string' || input.description.length > 5000)) fail('Description must be up to 5,000 characters');
  let context;
  if (input.sourceType || input.sourceId) context = await source(input.sourceType, input.sourceId, user);
  else {
    if (!input.customerId && (typeof input.leadId !== 'string' || !input.leadId)) fail('Select a customer or lead');
    let customer;
    if (input.customerId) {
      await rules(user, 'view', 'customers');
      customer = await require('./customer.service').getCustomerById(input.customerId, user);
    }
    const lead = await leadService.getLeadById(customer?.leadId || input.leadId, user);
    if (customer && input.leadId && input.leadId !== lead.id) fail('Customer and lead do not match');
    context = { lead, customerId: customer?.id || null, branchId: lead.branchId };
  }
  if (input.leadId && input.leadId !== context.lead.id) fail('The source belongs to a different lead');
  if (input.customerId && input.customerId !== context.customerId) fail('The source belongs to a different customer');
  const branchId = getBranchId(user, null, input.branchId);
  if (context.branchId !== branchId) fail('Select a customer or lead in the active branch');
  if (!input.brandId || !await prisma.productbrand.findUnique({ where: { id: input.brandId } })) fail('Select a vendor from Brand Master');
  const assignedToId = input.assignedToId === null ? null : input.assignedToId || user.id;
  await assign(assignedToId, user, branchId, permissions);
  return dto(await prisma.poc.create({ data: { title, description: input.description?.trim() || null, ...dates,
    branchId, leadId: context.lead.id, customerId: context.customerId, brandId: input.brandId, assignedToId, createdById: user.id,
    sourceType: context.sourceType, sourceId: context.sourceId, sourceLabel: context.sourceLabel,
    events: { create: { actorId: user.id, kind: 'CREATED', message: 'POC created' } } }, include: relations }));
}
async function list(query, user, req) {
  const permissions = await rules(user);
  const page = Number(query.page || 1), limit = Number(query.limit || 20);
  if (!Number.isSafeInteger(page) || page < 1 || !Number.isSafeInteger(limit) || limit < 1 || limit > 100) fail('Use a positive page and a limit between 1 and 100');
  const where = { AND: [branchFilter(user, req)] };
  if (own(user, permissions)) where.AND.push({ assignedToId: user.id });
  if (query.status) { if (!['PLANNED', 'IN_PROGRESS', 'COMPLETED'].includes(query.status)) fail('Invalid POC status'); where.AND.push({ status: query.status }); }
  if (query.search) where.AND.push({ OR: [{ title: { contains: query.search } }, { lead: { company: { contains: query.search } } }, { vendor: { name: { contains: query.search } } }] });
  const [items, total] = await Promise.all([prisma.poc.findMany({ where, include: relations, skip: (page - 1) * limit, take: limit, orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }] }), prisma.poc.count({ where })]);
  return { items: items.map(dto), pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } };
}
function revision(item, input) { if (!Number.isSafeInteger(input.expectedRevision) || input.expectedRevision !== item.revision) fail('This POC changed. Refresh it before saving.', 409); }
async function transition(id, input, user, action) {
  const item = await get(id, user, 'edit'); revision(item, input);
  const allowed = action === 'start' ? ['expectedRevision'] : ['expectedRevision', 'customerFeedback', 'closingProbability', 'closingDateUnspecified', 'expectedClosingDate'];
  if (Object.keys(input).some(k => !allowed.includes(k))) fail('Invalid POC action fields');
  const now = new Date(); let data;
  if (action === 'start') {
    if (item.status !== 'PLANNED') fail('Only a planned POC can be started', 409);
    if (dateKey(item.plannedEndDate) < dubaiDay(now)) fail('The planned end date has passed. Update the dates before starting.');
    data = { status: 'IN_PROGRESS', startedAt: now };
  } else {
    if (item.status !== 'IN_PROGRESS') fail('Start the POC before completing it', 409);
    data = { ...completion(input, now), status: 'COMPLETED', completedAt: now };
  }
  await prisma.$transaction(async tx => {
    const saved = await tx.poc.updateMany({ where: { id, revision: item.revision, status: item.status }, data: { ...data, revision: { increment: 1 } } });
    if (saved.count !== 1) fail('This POC changed. Refresh it before saving.', 409);
    await tx.pocevent.create({ data: { pocId: id, actorId: user.id, kind: action === 'start' ? 'STARTED' : 'COMPLETED', message: action === 'start' ? 'POC manually started' : 'POC completed; customer feedback and closing outlook recorded' } });
  });
  if (action !== 'start') {
    await require('./incentiveStars.service').awardSafe({
      userId: item.assignedToId || user.id,
      branchId: item.branchId,
      ruleKey: 'POC_COMPLETED',
      title: `POC completed: ${item.title}`,
      sourceType: 'POC',
      sourceId: id,
      dedupeKey: `POC_COMPLETED:${id}`
    });
  }
  return get(id, user);
}
async function update(id, input, user) {
  const item = await get(id, user, 'edit'); revision(item, input);
  if (item.status === 'COMPLETED') fail('Completed POCs cannot be edited', 409);
  if (Object.keys(input).some(k => !['title', 'description', 'plannedStartDate', 'plannedEndDate', 'expectedRevision'].includes(k))) fail('Invalid POC edit fields');
  const title = typeof input.title === 'string' ? input.title.trim() : '';
  if (!title || title.length > 200 || (input.description != null && (typeof input.description !== 'string' || input.description.length > 5000))) fail('Enter a title up to 200 characters and description up to 5,000');
  // An unchanged past start date remains valid when extending an active POC.
  const { plannedStartDate, plannedEndDate } = input;
  if (typeof plannedStartDate !== 'string' || typeof plannedEndDate !== 'string') fail('Select planned dates');
  const now = new Date();
  const dates = {
    plannedStartDate: plannedStartDate === dateKey(item.plannedStartDate) ? item.plannedStartDate : scheduleDate(plannedStartDate, now),
    plannedEndDate: plannedEndDate === dateKey(item.plannedEndDate) ? item.plannedEndDate : scheduleDate(plannedEndDate, now)
  };
  if (dates.plannedEndDate < dates.plannedStartDate) fail('The end date must not precede the start date');
  if (item.startedAt && plannedStartDate !== dateKey(item.plannedStartDate)) fail('The planned start date is locked after starting');
  await prisma.$transaction(async tx => {
    const result = await tx.poc.updateMany({ where: { id, revision: item.revision }, data: { title, description: input.description?.trim() || null, ...dates, revision: { increment: 1 } } });
    if (result.count !== 1) fail('This POC changed. Refresh it before saving.', 409);
    await tx.pocevent.create({ data: { pocId: id, actorId: user.id, kind: 'UPDATED', message: `POC updated; planned dates ${dateKey(dates.plannedStartDate)} to ${dateKey(dates.plannedEndDate)}` } });
  });
  return get(id, user);
}
async function reassign(id, input, user) {
  const permissions = await rules(user, 'edit');
  const item = await get(id, user, 'edit'); revision(item, input);
  if (Object.keys(input).some(k => !['assignedToId', 'expectedRevision'].includes(k)) || input.assignedToId === undefined) fail('Invalid POC assignment');
  if (item.status === 'COMPLETED') fail('Completed POCs cannot be reassigned', 409);
  if (input.assignedToId === item.assignedToId) return item;
  if (!['SUPER', 'ADMIN', 'MANAGER'].includes(user.role) || !permissions.assign) fail('POC assignment permission required', 403);
  await assign(input.assignedToId, user, item.branchId, permissions);
  const next = input.assignedToId ? await prisma.user.findUnique({ where: { id: input.assignedToId }, select: { name: true } }) : null;
  await prisma.$transaction(async tx => {
    const saved = await tx.poc.updateMany({ where: { id, revision: item.revision }, data: { assignedToId: input.assignedToId, revision: { increment: 1 } } });
    if (saved.count !== 1) fail('This POC changed. Refresh it before saving.', 409);
    await tx.pocevent.create({ data: { pocId: id, actorId: user.id, kind: 'UPDATED', message: `Assigned person changed from ${item.assignedTo?.name || 'Unassigned'} to ${next?.name || 'Unassigned'}` } });
  });
  await notifyAssigned(input.assignedToId, user, 'POC assigned to you', item.title, id, 'POC');
  return get(id, user);
}
async function comment(id, input, user) {
  await get(id, user, 'edit');
  if (!input || Object.keys(input).some(k => !['message', 'requestKey'].includes(k))) fail('Invalid comment fields');
  const message = typeof input.message === 'string' ? input.message.trim() : '';
  if (!message || message.length > 5000 || !/^[a-zA-Z0-9_-]{16,80}$/.test(input.requestKey || '')) fail('Enter a comment up to 5,000 characters with a valid request key');
  const where = { pocId_requestKey: { pocId: id, requestKey: input.requestKey } };
  const replay = saved => { if (saved.actorId !== user.id || saved.message !== message || saved.kind !== 'COMMENT') fail('This request key was used for another comment', 409); return saved; };
  const existing = await prisma.pocevent.findUnique({ where });
  if (existing) return replay(existing);
  try { return await prisma.pocevent.create({ data: { pocId: id, actorId: user.id, kind: 'COMMENT', message, requestKey: input.requestKey } }); }
  catch (err) { if (err.code === 'P2002') { const saved = await prisma.pocevent.findUnique({ where }); if (saved) return replay(saved); } throw err; }
}
module.exports = { get, list, create, update, reassign, source, transition, comment, rules };
