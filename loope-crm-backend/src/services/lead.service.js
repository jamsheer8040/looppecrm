const { PrismaClient } = require('@prisma/client');
const eventBus = require('../utils/eventBus');
const Triggers = require('../automation/triggers');

const prisma = new PrismaClient();
const { branchFilter, getBranchId, assertBranchAccess } = require('../utils/branchScope');

const settingsService = require('./settings.service');
const { leadFields, validateLeadTransition } = require('../utils/leadFields');
const { lifecycleChange, contactInput, closed, fail, dubaiDay } = require('../utils/leadLifecycle');
const { createHash, randomUUID } = require('node:crypto');
const attachment = require('../utils/leadAttachment');
const { persistLead } = require('../utils/persistLead');
const { leadSearchConditions } = require('../utils/leadSearch');
const { isOpen, canOwn, currentManager, setAccountManager, moveVouchers } = require('../utils/accountOwner');
const relations = {
  assignedTo: { select: { id: true, name: true } },
  brand: { select: { id: true, name: true } },
  createdBy: { select: { id: true, name: true } },
  linkedCustomer: { select: { id: true, name: true, company: true, status: true } },
  parentLead: { select: { id: true, company: true, subject: true, status: true } }
};
const conflict = err => { if (err.code === 'P2025') fail('This lead changed. Refresh it before saving.', 409); return duplicatePhone(err); };

async function resolveLinkContext({ linkedCustomerId, parentLeadId, normalizedPhone, branchId, excludeLeadId = null }) {
  let resolvedCustomerId = linkedCustomerId || null;
  let resolvedParentId = parentLeadId || null;
  let inheritedIndustry = null;
  if (!resolvedCustomerId && !resolvedParentId) {
    return { linkedCustomerId: null, parentLeadId: null, normalizedPhone, inheritedIndustry };
  }

  if (resolvedParentId) {
    const parent = await prisma.lead.findUnique({
      where: { id: resolvedParentId },
      select: { id: true, branchId: true, industry: true, linkedCustomerId: true, parentLeadId: true, customer: { select: { id: true } } }
    });
    if (!parent) fail('Linked company lead not found', 404);
    if (parent.branchId !== branchId) fail('Linked lead belongs to another branch', 400);
    resolvedParentId = parent.parentLeadId || parent.id;
    if (parent.industry) inheritedIndustry = parent.industry;
    if (!resolvedCustomerId) resolvedCustomerId = parent.linkedCustomerId || parent.customer?.id || null;
  }

  if (resolvedCustomerId) {
    const customer = await prisma.customer.findUnique({
      where: { id: resolvedCustomerId },
      select: { id: true, branchId: true, leadId: true, lead: { select: { industry: true } } }
    });
    if (!customer) fail('Linked customer not found', 404);
    if (customer.branchId !== branchId) fail('Linked customer belongs to another branch', 400);
    if (!inheritedIndustry && customer.lead?.industry) inheritedIndustry = customer.lead.industry;
    if (!resolvedParentId && customer.leadId && customer.leadId !== excludeLeadId) {
      resolvedParentId = customer.leadId;
    }
  }

  let resolvedNormalizedPhone = normalizedPhone;
  if (normalizedPhone) {
    const existing = await prisma.lead.findUnique({
      where: { branchId_normalizedPhone: { branchId, normalizedPhone } },
      select: { id: true, linkedCustomerId: true, parentLeadId: true, customer: { select: { id: true } } }
    });
    if (existing && existing.id !== excludeLeadId) {
      const sameCustomer = Boolean(resolvedCustomerId && (existing.customer?.id === resolvedCustomerId || existing.linkedCustomerId === resolvedCustomerId));
      const sameLeadFamily = Boolean(resolvedParentId && (existing.id === resolvedParentId || existing.parentLeadId === resolvedParentId));
      if (sameCustomer || sameLeadFamily) {
        resolvedNormalizedPhone = null;
      } else {
        fail('This phone number already belongs to another lead in this branch', 409);
      }
    }
  }

  return { linkedCustomerId: resolvedCustomerId, parentLeadId: resolvedParentId, normalizedPhone: resolvedNormalizedPhone, inheritedIndustry };
}

async function leadPermission(user, action) {
  if (user.role === 'SUPER') return { scope: 'ALL', assign: true };
  const { effectivePermissions } = await require('./privilege.service').getUserPermissions(user.id);
  const rules = effectivePermissions.leads || {};
  if (!rules[action]) throw { statusCode: 403, message: `Lead ${action} permission required` };
  return rules;
}

const ownsOnly = (user, rules) => user.role === 'AGENT' || rules.scope !== 'ALL';
const duplicatePhone = err => {
  if (err.code === 'P2002' && String(err.meta?.target || '').includes('normalizedPhone')) {
    throw { statusCode: 409, message: 'This phone number already belongs to a lead in this branch' };
  }
  throw err;
};

async function validateAssignment(id, previousId, user, branchId, rules) {
  if (id === previousId) return;
  if (!['SUPER', 'ADMIN', 'MANAGER'].includes(user.role) || !rules.assign) {
    throw { statusCode: 403, message: 'Lead assignment permission required' };
  }
  if (!id) return;
  const target = await prisma.user.findUnique({ where: { id }, include: { allowedBranches: true } });
  if (!canOwn(target, branchId)) {
    throw { statusCode: 400, message: 'Choose an active employee assigned to this branch' };
  }
}

/**
 * Lead Scoring Algorithm
 */
const calculateLeadScore = (lead, config = null) => {
  const cfg = config || {
    statusQualified: 30,
    statusContacted: 15,
    statusNew: 0,
    company: 20,
    phone: 15,
    email: 15,
    industry: 10,
    notes: 10,
    country: 10
  };

  let score = 0;

  // Base Data Completeness
  if (lead.company && lead.company.trim() !== '') score += Number(cfg.company || 0);
  if (lead.phone && lead.phone.trim() !== '') score += Number(cfg.phone || 0);
  if (lead.email && lead.email.trim() !== '') score += Number(cfg.email || 0);
  if (lead.industry && lead.industry.trim() !== '') score += Number(cfg.industry || 0);
  if (lead.notes && lead.notes.trim().length > 3) score += Number(cfg.notes || 0);
  if (lead.country && lead.country.trim() !== '') score += Number(cfg.country || 0);

  // Lead Lifecycle Status
  // A lead in follow-up is being worked on, so it keeps the Qualified points instead of dropping to zero.
  if (['QUALIFIED', 'FOLLOW_UP'].includes(lead.status)) score += Number(cfg.statusQualified || 0);
  else if (lead.status === 'CONTACTED') score += Number(cfg.statusContacted || 0);
  else if (lead.status === 'NEW') score += Number(cfg.statusNew || 0);

  return Math.min(score, 100);
};

const calculateLeadScoreAsync = async (lead) => {
  try {
    const cfg = await settingsService.getLeadConfig();
    return calculateLeadScore(lead, cfg);
  } catch (e) {
    return calculateLeadScore(lead);
  }
};

/**
 * Helper to resolve Brand ID or create brand in Brand Master if typed string doesn't exist
 */
const resolveBrandId = async (brandId, brandName) => {
  if (brandId) return brandId;
  if (brandName && typeof brandName === 'string' && brandName.trim() !== '') {
    const trimmed = brandName.trim();
    const existing = await prisma.productbrand.findFirst({
      where: { name: { equals: trimmed } }
    });
    if (existing) return existing.id;

    const newBrand = await prisma.productbrand.create({
      data: { name: trimmed }
    });
    return newBrand.id;
  }
  return null;
};

/**
 * Create a new lead
 */
const createLead = async (data, user, { quiet = false } = {}) => {
  const rules = await leadPermission(user, 'create');
  data = leadFields(data, true);
  const branchId = getBranchId(user, null, data.branchId || null);
  const createdByUserId = user.id;
  // Default assignment logic
  // Nothing sent: the signed-in user. null: deliberately left unassigned.
  const chosen = data.assignedToId === '' ? undefined : data.assignedToId;
  let assignedToId = chosen === undefined ? createdByUserId : chosen;
  if (user.role === 'AGENT' && assignedToId !== user.id) {
    throw { message: 'Agents may only create leads assigned to themselves', statusCode: 403 };
  }
  const { brandId, brandName, nextFollowUpDate, closureReason, expectedRevision, linkedCustomerId: rawCustomerId, parentLeadId: rawParentLeadId, ...restData } = data;
  const lifecycle = lifecycleChange({ status: null, revision: 0 }, { ...data, status: data.status || 'NEW' }, user.id, 'CAPTURE');
  // Nested creation starts counters at their defaults rather than using update operators.
  delete lifecycle.scheduleRevision;
  const resolvedBrandId = await resolveBrandId(brandId, brandName);
  const linkCtx = (rawCustomerId || rawParentLeadId)
    ? await resolveLinkContext({ linkedCustomerId: rawCustomerId, parentLeadId: rawParentLeadId, normalizedPhone: restData.normalizedPhone, branchId })
    : { linkedCustomerId: null, parentLeadId: null, normalizedPhone: restData.normalizedPhone, inheritedIndustry: null };
  restData.normalizedPhone = linkCtx.normalizedPhone;
  // An existing customer's lead starts with its account manager. Choosing someone else moves the account to them;
  // leaving it unassigned affects this lead only. Without a manager, the lead owner becomes the manager.
  const manager = linkCtx.linkedCustomerId ? await currentManager(prisma, linkCtx.linkedCustomerId) : null;
  if (manager && chosen === undefined) assignedToId = manager.id;
  else await validateAssignment(assignedToId, manager ? manager.id : user.id, user, branchId, rules);
  if (linkCtx.linkedCustomerId) restData.linkedCustomerId = linkCtx.linkedCustomerId;
  if (linkCtx.parentLeadId) restData.parentLeadId = linkCtx.parentLeadId;
  if (!restData.industry && linkCtx.inheritedIndustry) restData.industry = linkCtx.inheritedIndustry;
  const score = await calculateLeadScoreAsync({ ...data, industry: restData.industry || data.industry });

  const insert = db => db.lead.create({
    data: {
      ...restData,
      ...lifecycle,
      scheduleRevision: lifecycle.nextFollowUpDate ? 1 : 0,
      brandId: resolvedBrandId,
      score,
      assignedToId,
      createdById: user.id,
      branchId,
      activities: { create: { userId: user.id, type: 'NOTE', title: 'Lead Created', description: `Lead created via ${data.source || 'MANUAL'}${linkCtx.linkedCustomerId ? ' (linked to existing customer)' : linkCtx.parentLeadId ? ' (linked repeat inquiry)' : ''}` } }
    },
    include: {
      assignedTo: {
        select: { id: true, name: true, email: true }
      },
      brand: {
        select: { id: true, name: true }
      },
      createdBy: { select: { id: true, name: true } },
      ...(linkCtx.linkedCustomerId ? { linkedCustomer: { select: { id: true, name: true, company: true, status: true } } } : {}),
      ...(linkCtx.parentLeadId ? { parentLead: { select: { id: true, company: true, subject: true, status: true } } } : {})
    }
  });
  const lead = await (linkCtx.linkedCustomerId && assignedToId && assignedToId !== manager?.id
    ? prisma.$transaction(async tx => {
      const created = await insert(tx);
      if (isOpen(created)) await setAccountManager(tx, { customerId: linkCtx.linkedCustomerId, userId: assignedToId, actorId: user.id, exceptLeadId: created.id });
      return created;
    })
    : insert(prisma)).catch(duplicatePhone);


  // Imports are quiet: no WhatsApp welcome message to every lead, and one summary notice per assignee.
  if (quiet) return lead;
  // Emit Automation Event
  eventBus.emit(Triggers.LEAD_CREATED, lead);
  if (assignedToId && assignedToId !== user.id) {
    await notifyAssignee(lead, assignedToId);
    await require('./flag.service').askToAccept(lead.id, assignedToId, user.id);
  }

  return lead;
};

// Columns the leads list can be sorted by.
const LEAD_SORTS = {
  createdAt: dir => ({ createdAt: dir }),
  company: dir => ({ company: dir }),
  status: dir => ({ status: dir }),
  score: dir => ({ score: dir }),
  nextFollowUpDate: dir => ({ nextFollowUpDate: dir }),
  brand: dir => ({ brand: { name: dir } }),
  assignedTo: dir => ({ assignedTo: { name: dir } })
};

// MySQL puts empty dates first when sorting upwards; leads without a follow-up belong at the end instead.
async function findByFollowUp(where, args, skip, take) {
  const dated = { AND: [...where.AND, { nextFollowUpDate: { not: null } }] };
  const undated = { AND: [...where.AND, { nextFollowUpDate: null }] };
  const [first, datedTotal] = await Promise.all([prisma.lead.findMany({ ...args, where: dated, skip, take }), prisma.lead.count({ where: dated })]);
  if (first.length === take) return first;
  const rest = await prisma.lead.findMany({ ...args, where: undated, skip: Math.max(0, skip - datedTotal), take: take - first.length, orderBy: [{ updatedAt: 'desc' }, { id: 'asc' }] });
  return [...first, ...rest];
}

/**
 * Get leads with filtering and visibility rules
 */
const getLeads = async ({ status, assignedToId, search, branchId, brandId, brandIds, converted, active, due, sort, dir, page = 1, limit = 10 }, requestingUser, req = null) => {
  const rules = await leadPermission(requestingUser, 'view');
  page = Number(page); limit = Number(limit);
  if (!Number.isSafeInteger(page) || page < 1 || !Number.isSafeInteger(limit) || limit < 1 || limit > 100) {
    throw { statusCode: 400, message: 'Use a positive page and a limit between 1 and 100' };
  }
  if (sort && !Object.hasOwn(LEAD_SORTS, sort)) throw { statusCode: 400, message: 'Unknown sort column' };
  if (dir && !['asc', 'desc'].includes(dir)) throw { statusCode: 400, message: 'Sort direction must be asc or desc' };
  const skip = (page - 1) * limit;
  const filter = branchFilter(requestingUser, req);

  const where = {
    AND: [filter]
  };

  if (branchId) {
    where.AND.push({ branchId });
  }

  // Brand Filter (single or multiple brand IDs)
  const rawBrand = brandIds || brandId || req?.query?.brandIds || req?.query?.brandId;
  if (rawBrand) {
    let brandList = [];
    if (Array.isArray(rawBrand)) {
      brandList = rawBrand.filter(Boolean);
    } else if (typeof rawBrand === 'string') {
      brandList = rawBrand.split(',').map(s => s.trim()).filter(Boolean);
    }
    
    if (brandList.length > 0) {
      const validIds = brandList.filter(id => id !== 'unassigned' && id !== 'null');
      const includeUnassigned = brandList.includes('unassigned') || brandList.includes('null');

      if (validIds.length > 0 && includeUnassigned) {
        where.AND.push({
          OR: [
            { brandId: { in: validIds } },
            { brandId: null }
          ]
        });
      } else if (validIds.length > 0) {
        if (validIds.length === 1) {
          where.AND.push({ brandId: validIds[0] });
        } else {
          where.AND.push({ brandId: { in: validIds } });
        }
      } else if (includeUnassigned) {
        where.AND.push({ brandId: null });
      }
    }
  }

  // Visibility Rules: Agents only see their own
  if (ownsOnly(requestingUser, rules)) {
    where.AND.push({ OR: [{ assignedToId: requestingUser.id }, { assignedToId: null }] }); // unassigned leads can be taken
  } else if (assignedToId) {
    where.AND.push({ assignedToId: assignedToId === 'unassigned' ? null : assignedToId });
  }

  if (status) {
    validateLeadTransition(null, status);
    where.AND.push({ status });
  } else if (active === 'true' || active === true) {
    // Active work only; choosing a status explicitly still shows Lost and Archived leads.
    where.AND.push({ status: { notIn: ['LOST', 'ARCHIVED'] } });
  }

  // Converted leads leave the active list and Kanban queues; an explicit filter shows them.
  if (converted === '') converted = undefined;
  if (converted !== undefined && !['true', 'false', true, false].includes(converted)) {
    throw { statusCode: 400, message: 'Use converted=true or converted=false' };
  }
  where.AND.push({ convertedAt: converted === 'true' || converted === true ? { not: null } : null });

  // Pending follow-ups by Dubai calendar day: overdue, due today, or due within the next 7 days.
  if (due !== undefined && due !== '') {
    if (!['overdue', 'today', 'week'].includes(due)) throw { statusCode: 400, message: 'Use due=overdue, today or week' };
    const today = new Date(`${dubaiDay()}T00:00:00.000Z`);
    const week = new Date(today.getTime() + 7 * 24 * 60 * 60 * 1000);
    where.AND.push({ nextFollowUpDate: due === 'overdue' ? { lt: today } : due === 'today' ? today : { gte: today, lte: week } });
  }

  const searchConditions = leadSearchConditions(search);
  if (searchConditions) where.AND.push({ OR: searchConditions });

  const direction = dir || 'asc';
  const args = {
    orderBy: sort ? [LEAD_SORTS[sort](direction), { id: 'asc' }]
      : due ? [{ nextFollowUpDate: 'asc' }, { id: 'asc' }] : { updatedAt: 'desc' },
    include: {
      assignedTo: { select: { id: true, name: true } },
      branch: { select: { id: true, name: true, code: true, color: true } },
      deal: { select: { id: true, title: true } },
      brand: { select: { id: true, name: true } },
      linkedCustomer: { select: { id: true, name: true, status: true } },
      parentLead: { select: { id: true, company: true, subject: true } }
    }
  };
  const [leads, total] = await Promise.all([
    sort === 'nextFollowUpDate' && direction === 'asc'
      ? findByFollowUp(where, args, skip, limit)
      : prisma.lead.findMany({ where, skip, take: limit, ...args }),
    prisma.lead.count({ where })
  ]);

  const mappedLeads = leads.map(l => ({
    ...l,
    deals: l.deal || []
  }));

  return {
    leads: mappedLeads,
    pagination: {
      page: Number(page),
      limit: Number(limit),
      total,
      totalPages: Math.ceil(total / limit)
    }
  };

};

/**
 * Get lead by ID with visibility rules
 */
const getLeadById = async (id, requestingUser, action = 'view') => {
  const rules = await leadPermission(requestingUser, action);
  const lead = await prisma.lead.findUnique({
    where: { id },
    include: {
      assignedTo: { select: { id: true, name: true } },
      brand: { select: { id: true, name: true } },
      createdBy: { select: { id: true, name: true } },
      customer: { select: { id: true, name: true, status: true, accountManagerId: true } },
      linkedCustomer: { select: { id: true, name: true, company: true, status: true, accountManagerId: true } },
      parentLead: { select: { id: true, company: true, subject: true, status: true } },
      statusHistory: { include: { actor: { select: { id: true, name: true } } }, orderBy: { createdAt: 'desc' } },
      followUps: { select: { id: true, channel: true, occurredAt: true, notes: true, createdAt: true, result: true, attachmentName: true, attachmentMime: true, attachmentSize: true, actor: { select: { id: true, name: true } } }, orderBy: { occurredAt: 'desc' } },
      activities: {
        include: { user: { select: { id: true, name: true } } },
        orderBy: { createdAt: 'desc' }
      },
      deal: {
        include: { stage: true }
      }
    }
  });

  if (!lead) throw Object.assign(new Error('Lead not found'), { statusCode: 404 });

  // Map deal to deals for frontend consistency
  lead.deals = lead.deal || [];
  delete lead.deal;

  // Visibility check
  assertBranchAccess(lead, requestingUser);

  if (ownsOnly(requestingUser, rules) && lead.assignedToId !== requestingUser.id && !(action === 'view' && lead.assignedToId === null)) {
    if (lead.assignedToId === null) throw Object.assign(new Error('Take this lead before changing it'), { statusCode: 403 });
    throw Object.assign(new Error('Unauthorized access to this lead'), { statusCode: 403 });
  }

  lead.convertedOrder = lead.convertedOrderId
    ? await prisma.salesorder.findUnique({ where: { id: lead.convertedOrderId }, select: { id: true, orderNumber: true, createdAt: true } })
    : null;

  const customerAccountId = lead.linkedCustomerId || lead.customer?.id || null;
  const familyRootId = lead.parentLeadId || lead.id;
  if ((customerAccountId || lead.parentLeadId) && typeof prisma.lead.findMany === 'function') {
    const familyOr = [];
    if (customerAccountId) {
      familyOr.push({ linkedCustomerId: customerAccountId }, { customer: { id: customerAccountId } });
    }
    familyOr.push({ id: familyRootId }, { parentLeadId: familyRootId });
    lead.relatedLeads = await prisma.lead.findMany({
      where: {
        branchId: lead.branchId,
        id: { not: lead.id },
        ...(ownsOnly(requestingUser, rules) ? { assignedToId: requestingUser.id } : {}),
        OR: familyOr
      },
      orderBy: { createdAt: 'desc' },
      take: 20,
      select: { id: true, company: true, subject: true, urgency: true, status: true, nextFollowUpDate: true, convertedAt: true, createdAt: true }
    });
  } else {
    lead.relatedLeads = [];
  }

  lead.followUps = (lead.followUps || []).map(({ result, ...contact }) => ({ ...contact,
    historyId: result?.historyId || null, nextFollowUpDate: result?.lead?.nextFollowUpDate || null }));
  return lead;
};

const managerName = customer => (customer?.accountManager?.isActive ? customer.accountManager.name : null);

/**
 * Search matching Customers and existing company Leads in the active branch when creating a New Lead.
 */
const findAccountMatches = async ({ q, search, branchId } = {}, requestingUser, req = null) => {
  const rules = await leadPermission(requestingUser, 'view');
  const term = String(q ?? search ?? '').trim();
  if (!term) return { customers: [], leads: [] };

  const filter = branchFilter(requestingUser, req);
  const resolvedBranchWhere = branchId ? [{ branchId }] : [];
  const digits = term.replace(/\D/g, '');
  const uaePhoneVariant = /^05\d{2,}$/.test(digits) ? `971${digits.slice(1)}` : null;

  const phoneTerms = [term];
  if (digits.length >= 4 && digits !== term) phoneTerms.push(digits);
  if (uaePhoneVariant) phoneTerms.push(uaePhoneVariant);

  const customerOr = [
    { name: { contains: term } },
    { company: { contains: term } },
    { email: { contains: term } },
    ...phoneTerms.map(t => ({ phone: { contains: t } })),
    ...phoneTerms.map(t => ({ lead: { phone: { contains: t } } }))
  ];

  const leadOr = [
    { company: { contains: term } },
    { subject: { contains: term } },
    { firstName: { contains: term } },
    { lastName: { contains: term } },
    { email: { contains: term } },
    ...phoneTerms.map(t => ({ phone: { contains: t } }))
  ];

  const customerScope = ownsOnly(requestingUser, rules)
    ? {
        OR: [
          { accountManagerId: requestingUser.id },
          { lead: { assignedToId: requestingUser.id } },
          { lead: { deal: { some: { ownerId: requestingUser.id } } } },
          { linkedLeads: { some: { assignedToId: requestingUser.id } } }
        ]
      }
    : {};

  const leadScope = ownsOnly(requestingUser, rules) ? { assignedToId: requestingUser.id } : {};

  const [customers, leads] = await Promise.all([
    prisma.customer.findMany({
      where: { AND: [filter, ...resolvedBranchWhere, customerScope, { OR: customerOr }] },
      take: 6,
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        leadId: true,
        name: true,
        company: true,
        email: true,
        phone: true,
        country: true,
        status: true,
        branchId: true,
        accountManager: { select: { name: true, isActive: true } },
        lead: { select: { firstName: true, lastName: true, phone: true, industry: true, city: true, country: true, brandId: true, brand: { select: { id: true, name: true } } } },
        linkedLeads: { where: { industry: { not: null } }, take: 1, orderBy: { updatedAt: 'desc' }, select: { industry: true } }
      }
    }),
    prisma.lead.findMany({
      where: {
        AND: [
          filter,
          ...resolvedBranchWhere,
          leadScope,
          { customer: null },
          { OR: leadOr }
        ]
      },
      take: 6,
      orderBy: { updatedAt: 'desc' },
      select: {
        id: true,
        company: true,
        subject: true,
        urgency: true,
        firstName: true,
        lastName: true,
        email: true,
        phone: true,
        industry: true,
        city: true,
        country: true,
        brandId: true,
        brand: { select: { id: true, name: true } },
        status: true,
        linkedCustomerId: true,
        linkedCustomer: { select: { accountManager: { select: { name: true, isActive: true } } } },
        parentLeadId: true,
        assignedTo: { select: { id: true, name: true } },
        createdAt: true
      }
    })
  ]);

  return {
    customers: customers.map(c => ({
      type: 'CUSTOMER',
      id: c.id,
      leadId: c.leadId,
      name: c.name,
      company: c.company || c.name,
      firstName: c.lead?.firstName || '',
      lastName: c.lead?.lastName || '',
      email: c.email || '',
      phone: c.phone || c.lead?.phone || '',
      industry: c.lead?.industry || c.linkedLeads?.[0]?.industry || '',
      city: c.lead?.city || '',
      country: c.country || c.lead?.country || '',
      brandId: c.lead?.brandId || '',
      brandName: c.lead?.brand?.name || '',
      status: c.status,
      accountManagerName: managerName(c),
      branchId: c.branchId
    })),
    leads: leads.map(l => ({
      type: 'LEAD',
      id: l.id,
      company: l.company,
      subject: l.subject || '',
      urgency: l.urgency || 'NORMAL',
      firstName: l.firstName || '',
      lastName: l.lastName || '',
      email: l.email || '',
      phone: l.phone || '',
      industry: l.industry || '',
      city: l.city || '',
      country: l.country || '',
      brandId: l.brandId || '',
      brandName: l.brand?.name || '',
      status: l.status,
      linkedCustomerId: l.linkedCustomerId || null,
      parentLeadId: l.parentLeadId || null,
      assignedToName: l.assignedTo?.name || null,
      accountManagerName: managerName(l.linkedCustomer),
      createdAt: l.createdAt
    }))
  };
};

/**
 * Update lead
 */
const updateLead = async (id, data, requestingUser) => {
  const lead = await getLeadById(id, requestingUser, 'edit');
  data = leadFields(data);
  if (data.assignedToId === '') data.assignedToId = null;
  const lifecycle = lifecycleChange(lead, data, requestingUser.id);
  if (lifecycle.statusHistory) lifecycle.statusHistory.create.id = randomUUID();
  if (data.branchId && data.branchId !== lead.branchId) throw { statusCode: 400, message: 'A lead cannot be moved to another branch through ordinary editing' };
  delete data.branchId;
  if (data.status !== undefined) validateLeadTransition(lead.status, data.status);
  if (data.assignedToId !== undefined) await validateAssignment(data.assignedToId, lead.assignedToId, requestingUser, lead.branchId, await leadPermission(requestingUser, 'edit'));

  const customerId = lead.linkedCustomerId || lead.customer?.id || null;
  const openAfter = isOpen({ status: data.status || lead.status, convertedAt: lead.convertedAt });
  // A reopened lead rejoins the customer's current account manager.
  if (customerId && openAfter && closed(lead.status) && data.assignedToId === undefined) {
    const manager = await currentManager(prisma, customerId);
    if (manager) data.assignedToId = manager.id;
  }
  const accountManagerId = (lead.linkedCustomer || lead.customer)?.accountManagerId || null;
  const ownerChanged = data.assignedToId !== undefined && (data.assignedToId || null) !== (lead.assignedToId || null);

  // Recalculate score if relevant fields change
  let score = lead.score;
  const scoreFields = ['industry', 'company', 'phone', 'email', 'notes', 'country', 'status'];
  const hasScoreFieldChanged = scoreFields.some(field => data[field] !== undefined);
  
  if (hasScoreFieldChanged) {
    score = await calculateLeadScoreAsync({ ...lead, ...data });
  }


  // Sanitize data to remove relational fields or metadata
  const { activities, assignedTo, branch, deals, brand, brandName, id: _id, createdAt, updatedAt, expectedRevision, nextFollowUpDate, closureReason, linkedCustomerId: _lc, parentLeadId: _pl, ...updateData } = data;

  if (!updateData.branchId) {
    delete updateData.branchId;
  }

  if (data.brandId !== undefined || brandName !== undefined) {
    updateData.brandId = await resolveBrandId(data.brandId, brandName);
  }

  if ((lead.linkedCustomerId || lead.parentLeadId) && updateData.normalizedPhone) {
    const linkCtx = await resolveLinkContext({
      linkedCustomerId: lead.linkedCustomerId,
      parentLeadId: lead.parentLeadId,
      normalizedPhone: updateData.normalizedPhone,
      branchId: lead.branchId,
      excludeLeadId: id
    });
    updateData.normalizedPhone = linkCtx.normalizedPhone;
  }

  let moved = 0;
  const saved = await prisma.$transaction(async tx => {
    const updated = await persistLead(tx, lead, {
      ...updateData,
      ...lifecycle,
      revision: { increment: 1 },
      score,
      ...(data.status && data.status !== lead.status ? { activities: { create: { id: `lh_${lifecycle.statusHistory.create.id}`, userId: requestingUser.id, type: 'NOTE', title: 'Status Updated', description: `Lead status changed from ${lead.status} to ${data.status}` } } } : {})
    }, {
      assignedTo: { select: { id: true, name: true } },
      brand: { select: { id: true, name: true } },
      createdBy: { select: { id: true, name: true } }
    });
    // Same person looks after the customer, so the account and its other open leads move too.
    // Unassigning one lead, or giving it back to the account manager, leaves the account as it is.
    if (ownerChanged && data.assignedToId && data.assignedToId !== accountManagerId && customerId && openAfter) moved = await setAccountManager(tx, { customerId, userId: data.assignedToId, actorId: requestingUser.id, exceptLeadId: id });
    // Before there is a customer, the lead's own deals and quotations follow its owner.
    else if (ownerChanged && data.assignedToId && !customerId && openAfter) await moveVouchers(tx, { lead: { id }, from: lead.assignedToId, to: data.assignedToId });
    return updated;
  }).catch(conflict);
  if (ownerChanged && data.assignedToId && data.assignedToId !== requestingUser.id) {
    if (moved) await notifyAccountManager({ id: customerId, name: (lead.linkedCustomer || lead.customer)?.name || lead.company }, data.assignedToId, moved + 1);
    else await notifyAssignee(lead, data.assignedToId);
    if (openAfter) await require('./flag.service').askToAccept(id, data.assignedToId, requestingUser.id);
  }
  return saved;
};

// The reassignment is already saved, so a notification problem must not fail it.
async function notifyAssignee(lead, userId, count = 1) {
  try {
    await require('./notification.service').createNotification(userId, {
      title: count > 1 ? `${count} leads assigned to you` : 'Lead assigned to you',
      message: count > 1 ? `Imported from a file, starting with ${lead.company}` : [lead.company, lead.subject].filter(Boolean).join(' · ') || 'Open the lead for details',
      type: 'LEAD_ASSIGNED', referenceId: lead.id, referenceType: 'LEAD'
    });
  } catch (err) { console.error('[Leads] Could not notify the new assignee:', err.message); }
}

async function notifyAccountManager(customer, userId, leads) {
  try {
    await require('./notification.service').createNotification(userId, {
      title: `You are now the account manager for ${customer.name}`,
      message: leads ? `${leads} open ${leads === 1 ? 'lead' : 'leads'} moved to you` : 'Open the customer for details',
      type: 'LEAD_ASSIGNED', referenceId: customer.id, referenceType: 'CUSTOMER'
    });
  } catch (err) { console.error('[Leads] Could not notify the new account manager:', err.message); }
}

/**
 * Delete lead
 */
const deleteLead = async (id, requestingUser) => {
  throw { statusCode: 403, message: 'Permanent lead deletion is disabled. Use Lost or Archived.' };
};

/**
 * Change lead status with validation and activity logging
 */
const changeLeadStatus = async (id, newStatus, requestingUser, options = {}) => {
  if (Object.keys(options).some(key => !['status', 'nextFollowUpDate', 'closureReason', 'expectedRevision'].includes(key))) fail('Invalid stage payload');
  const updatedLead = await updateLead(id, { ...options, status: newStatus }, requestingUser);
  eventBus.emit(Triggers.LEAD_STATUS_CHANGED, updatedLead);
  return updatedLead;
};

// Contact, stage history, and pending schedule are one transaction. A revision compare-and-swap
// prevents simultaneous completion or assignment changes from claiming the same pending schedule.
const completeFollowUp = async (id, input, user, file = null) => {
  const lead = await getLeadById(id, user, 'edit');
  const data = contactInput(input);
  const info = attachment.inspectAttachment(file);
  const fingerprint = createHash('sha256').update(JSON.stringify({ ...data, occurredAt: data.occurredAt.toISOString(), actorId: user.id, attachment: info })).digest('hex');
  const key = { leadId_idempotencyKey: { leadId: id, idempotencyKey: data.idempotencyKey } };
  const replay = saved => {
    if (saved.actorId !== user.id || saved.fingerprint !== fingerprint) fail('This request key was already used for a different follow-up', 409);
    return saved.result;
  };
  const existing = await prisma.leadfollowup.findUnique({ where: key });
  if (existing) return replay(existing);
  if (lead.convertedAt) fail('This lead was converted to a sales order. Log further contact on the customer record.');
  if (closed(lead.status)) fail('Reopen this lead before logging a follow-up');
  if (data.expectedScheduleRevision !== lead.scheduleRevision) fail('The follow-up schedule changed. Refresh the lead.', 409);
  const status = data.nextFollowUpDate ? 'FOLLOW_UP' : (lead.status === 'FOLLOW_UP' ? 'QUALIFIED' : lead.status);
  const lifecycle = lifecycleChange(lead, { status, ...(data.nextFollowUpDate ? { nextFollowUpDate: data.nextFollowUpDate } : {}) }, user.id, 'FOLLOW_UP');
  const historyId = lifecycle.statusHistory ? randomUUID() : null;
  if (historyId) lifecycle.statusHistory.create.id = historyId;
  const score = await calculateLeadScoreAsync({ ...lead, status });
  const storageName = await attachment.saveAttachment(file, info);
  try {
    const out = await prisma.$transaction(async tx => {
      const updated = await persistLead(tx, lead, { ...lifecycle, score, revision: { increment: 1 } }, relations);
      // Completing and scheduling the same day is still a new pending occurrence.
      if (lead.nextFollowUpDate && data.nextFollowUpDate && updated.scheduleRevision === lead.scheduleRevision) {
        await tx.lead.update({ where: { id }, data: { scheduleRevision: { increment: 1 }, followUpScheduledAt: new Date() } });
        updated.scheduleRevision += 1;
        updated.followUpScheduledAt = new Date();
      }
      const contact = await tx.leadfollowup.create({ data: {
        leadId: id, actorId: user.id, channel: data.channel, occurredAt: data.occurredAt,
        notes: data.notes, idempotencyKey: data.idempotencyKey, fingerprint, result: {}, storageName,
        ...(info ? { attachmentName: info.attachmentName, attachmentMime: info.attachmentMime, attachmentSize: info.attachmentSize } : {})
      }, select: { id: true, channel: true, occurredAt: true, notes: true, createdAt: true, attachmentName: true, attachmentMime: true, attachmentSize: true } });
      const result = JSON.parse(JSON.stringify({ lead: updated, contact, historyId }));
      await tx.leadfollowup.update({ where: { id: contact.id }, data: { result } });
      // Contacting the customer is accepting the lead.
      await tx.leadacceptance.updateMany({ where: { leadId: id, userId: user.id, status: 'PENDING' }, data: { status: 'ACCEPTED', answeredAt: new Date() } });
      return result;
    });
    await require('./incentiveStars.service').awardSafe({
      userId: user.id,
      role: user.role,
      branchId: lead.branchId,
      ruleKey: 'LEAD_FOLLOWUP',
      title: `Follow-up logged: ${lead.company}`,
      sourceType: 'LEAD',
      sourceId: id,
      dedupeKey: `LEAD_FOLLOWUP:${out.contact.id}`
    });
    return out;
  } catch (err) {
    await attachment.removeAttachment(storageName);
    if (['P2002', 'P2025'].includes(err.code)) {
      const saved = await prisma.leadfollowup.findUnique({ where: key });
      if (saved) return replay(saved);
      fail('This lead or schedule changed. Refresh it before logging the follow-up.', 409);
    }
    throw err;
  }
};

const getFollowUpAttachment = async (leadId, contactId, user) => {
  await getLeadById(leadId, user, 'view');
  const contact = await prisma.leadfollowup.findUnique({ where: { id: contactId } });
  if (!contact || contact.leadId !== leadId || !contact.storageName) fail('Attachment not found', 404);
  return { path: attachment.privatePath(contact.storageName), name: contact.attachmentName };
};

// Notes share lead permissions and never create a completed-contact record. A deterministic
// activity ID makes unchanged retries safe without adding a second history table.
const addNote = async (id, input, user) => {
  const lead = await getLeadById(id, user, 'edit');
  if (!input || Object.keys(input).some(k => !['notes', 'idempotencyKey', 'expectedRevision'].includes(k))) fail('Invalid note payload');
  const notes = typeof input.notes === 'string' ? input.notes.trim() : '';
  if (!notes || notes.length > 5000) fail('Notes are required (up to 5,000 characters)');
  if (!/^[a-zA-Z0-9_-]{16,80}$/.test(input.idempotencyKey || '')) fail('A valid note request key is required');
  const noteId = `ln_${createHash('sha256').update(JSON.stringify([id, user.id, input.idempotencyKey])).digest('hex').slice(0, 40)}`;
  const replay = async () => {
    const saved = await prisma.activity.findUnique({ where: { id: noteId } });
    if (saved && (saved.leadId !== id || saved.userId !== user.id || saved.description !== notes)) fail('This request key was already used for a different note', 409);
    return saved;
  };
  const saved = await replay();
  if (saved) return saved;
  if (input.expectedRevision !== lead.revision) fail('This lead changed. Refresh it before saving.', 409);
  if (closed(lead.status)) fail('Reopen this lead before adding a note');
  try {
    await prisma.$transaction(tx => persistLead(tx, lead, { revision: { increment: 1 }, activities: { create: {
      id: noteId, userId: user.id, type: 'NOTE', title: 'Internal note', description: notes
    } } }, relations));
    return await replay();
  } catch (err) {
    if (['P2002', 'P2025'].includes(err.code)) { const existing = await replay(); if (existing) return existing; }
    return conflict(err);
  }
};

module.exports = {
  leadPermission,
  validateAssignment,
  notifyAccountManager,
  notifyAssignee,
  createLead,
  getLeads,
  getLeadById,
  findAccountMatches,
  updateLead,
  deleteLead,
  changeLeadStatus,
  completeFollowUp,
  getFollowUpAttachment,
  addNote,
  calculateLeadScore,
  calculateLeadScoreAsync
};

