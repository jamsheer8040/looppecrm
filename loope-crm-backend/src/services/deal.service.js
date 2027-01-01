const { PrismaClient } = require('@prisma/client');
const socketUtil = require('../socket');
const eventBus = require('../utils/eventBus');
const Triggers = require('../automation/triggers');

const prisma = new PrismaClient();
const { branchFilter, resolveActiveBranchId, getBranchId, assertBranchAccess } = require('../utils/branchScope');
const { usualOwner, setFirstOwner } = require('../utils/accountOwner');
const { newAssignee, changeAssignee, notifyAssigned } = require('../utils/assignee');
const { loadMoney } = require('../utils/branchCurrency');

/**
 * Helper to calculate weighted value
 */
const calculateWeightedValue = (value, probability) => {
  return (parseFloat(value) * (parseInt(probability) / 100)).toFixed(2);
};

const dealFields = new Set(['title', 'leadId', 'ownerId', 'stageId', 'value', 'currency', 'probability', 'status', 'expectedCloseDate', 'notes', 'branchId']);
const validateDealFields = data => {
  if (Object.keys(data).some(key => !dealFields.has(key))) {
    throw { message: 'Unsupported deal field', statusCode: 400 };
  }
  for (const key of ['leadId', 'stageId', 'branchId', 'ownerId']) {
    if (key === 'ownerId' && data[key] === null) continue; // unassigned
    if (data[key] !== undefined && (typeof data[key] !== 'string' || !data[key])) {
      throw { message: `${key} must be a non-empty string`, statusCode: 400 };
    }
  }
};

const createDeal = async (data, user) => {
  validateDealFields(data);
  const lead = await prisma.lead.findUnique({ where: { id: data.leadId } });
  if (!lead) throw { message: 'Lead not found', statusCode: 404 };
  assertBranchAccess(lead, user);
  if (user.role === 'AGENT' && lead.assignedToId !== user.id) {
    throw { message: 'Unauthorized access to this lead', statusCode: 403 };
  }
  if (['LOST', 'ARCHIVED'].includes(lead.status)) {
    throw { message: 'Reopen this lead before creating a deal', statusCode: 400 };
  }
  const branchId = getBranchId(user, null, data.branchId ?? lead.branchId);
  if (branchId !== lead.branchId) {
    throw { message: 'Deal must belong to the lead branch', statusCode: 400 };
  }
  let stageId = data.stageId;

  if (!stageId) {
    const discoveryStage = await prisma.pipelinestage.findFirst({
      where: { branchId, name: { contains: 'Discovery' } },
      orderBy: { order: 'asc' }
    });
    if (discoveryStage) {
      stageId = discoveryStage.id;
    }
  }

  const stage = await prisma.pipelinestage.findUnique({
    where: { id: stageId }
  });

  if (!stage) throw new Error('Invalid pipeline stage');
  if (stage.branchId !== branchId) {
    throw { message: 'Pipeline stage must belong to the deal branch', statusCode: 400 };
  }

  const probability = data.probability !== undefined ? data.probability : stage.probability;
  const weightedValue = calculateWeightedValue(data.value, probability);

  const ownerId = await newAssignee(prisma, data.ownerId, user, branchId, await usualOwner(prisma, lead, user));
  const created = await prisma.deal.create({
    data: {
      ...data,
      currency: (await loadMoney(prisma)).codeFor(branchId),
      ownerId,
      probability,
      branchId,
      stageId
    },
    include: {
      lead: {
        include: {
          customer: { select: { id: true, name: true, company: true, phone: true, email: true, shippingAddress: true, country: true } },
          linkedCustomer: { select: { id: true, name: true, company: true, phone: true, email: true, shippingAddress: true, country: true } }
        }
      },
      stage: true,
      owner: { select: { id: true, name: true } }
    }
  });
  await require('./incentiveStars.service').awardSafe({
    userId: user.id,
    role: user.role,
    branchId,
    ruleKey: 'DEAL_CREATED',
    title: `Deal created: ${created.title}`,
    sourceType: 'DEAL',
    sourceId: created.id,
    dedupeKey: `DEAL_CREATED:${created.id}`
  });
  await setFirstOwner(prisma, { leadId: lead.id, userId: ownerId, actorId: user.id });
  await notifyAssigned(ownerId, user, 'Deal assigned to you', created.title, created.id, 'DEAL');
  return created;
};

const getDeals = async ({ ownerId, status, stageId, search, branchId, page = 1, limit = 10 }, requestingUser, req = null) => {
  const skip = (page - 1) * limit;
  const filter = branchFilter(requestingUser, req);
  const where = { 
    AND: [filter] 
  };

  if (branchId) {
    where.AND.push({ branchId });
  }

  // Visibility Rules
  if (requestingUser.role === 'AGENT') {
    where.AND.push({ OR: [{ ownerId: requestingUser.id }, { ownerId: null }] }); // unassigned deals can be taken
  } else if (ownerId) {
    where.AND.push({ ownerId: ownerId === 'unassigned' ? null : ownerId });
  }


  if (status) where.AND.push({ status });
  if (stageId) where.AND.push({ stageId });

  if (search) {
    where.AND.push({
      OR: [
        { title: { contains: search } },
        { lead: { firstName: { contains: search } } },
        { lead: { lastName: { contains: search } } },
        { lead: { company: { contains: search } } }
      ]
    });
  }

  const [deals, total] = await Promise.all([
    prisma.deal.findMany({
      where,
      skip,
      take: Number(limit),
      orderBy: { updatedAt: 'desc' },
      include: {
        lead: {
          select: {
            id: true, firstName: true, lastName: true, company: true, phone: true, email: true, city: true, country: true,
            customer: { select: { id: true, name: true, company: true, phone: true, email: true, shippingAddress: true, country: true } },
            linkedCustomer: { select: { id: true, name: true, company: true, phone: true, email: true, shippingAddress: true, country: true } }
          }
        },
        stage: true,
        owner: { select: { id: true, name: true } },
        branch: { select: { id: true, name: true, code: true, color: true } }
      }
    }),
    prisma.deal.count({ where })
  ]);

  return {
    deals,
    pagination: {
      page: Number(page),
      limit: Number(limit),
      total,
      totalPages: Math.ceil(total / limit)
    }
  };
};

/**
 * Update Deal
 */
const updateDeal = async (id, data, requestingUser) => {
  validateDealFields(data);
  const deal = await prisma.deal.findUnique({ where: { id } });
  if (!deal) throw new Error('Deal not found');

  assertBranchAccess(deal, requestingUser);

  if (data.branchId !== undefined && data.branchId !== deal.branchId) {
    throw { message: 'Deals cannot be moved between branches', statusCode: 400 };
  }
  if (data.leadId !== undefined) {
    const lead = await prisma.lead.findUnique({ where: { id: data.leadId } });
    if (!lead) throw { message: 'Lead not found', statusCode: 404 };
    assertBranchAccess(lead, requestingUser);
    if (lead.branchId !== deal.branchId) throw { message: 'Lead must belong to the deal branch', statusCode: 400 };
    if (requestingUser.role === 'AGENT' && lead.assignedToId !== requestingUser.id) {
      throw { message: 'Unauthorized access to this lead', statusCode: 403 };
    }
  }
  if (data.stageId !== undefined) {
    const stage = await prisma.pipelinestage.findUnique({ where: { id: data.stageId } });
    if (!stage || stage.branchId !== deal.branchId) {
      throw { message: 'Pipeline stage must belong to the deal branch', statusCode: 400 };
    }
  }

  if (data.ownerId !== undefined) await changeAssignee(prisma, data.ownerId, deal.ownerId, requestingUser, deal.branchId);

  // Recalculate weighted value if value or probability changed
  if (data.value !== undefined || data.probability !== undefined) {
    const newValue = data.value !== undefined ? data.value : deal.value;
    const newProb = data.probability !== undefined ? data.probability : deal.probability;
  }

  const { currency, ...changes } = data; // the deal value is always in its branch's currency
  const updatedDeal = await prisma.deal.update({
    where: { id },
    data: changes,
    include: { 
      stage: true, 
      lead: true,
      owner: { select: { id: true, name: true } },
      quote: true,
      task: {
        include: {
          assignedTo: { select: { id: true, name: true } }
        },
        orderBy: { dueDate: 'asc' }
      }
    }
  });

  if (updatedDeal) {
    updatedDeal.quotes = updatedDeal.quote;
    updatedDeal.tasks = updatedDeal.task;
  }
  if (data.ownerId && data.ownerId !== deal.ownerId) await setFirstOwner(prisma, { leadId: deal.leadId, userId: data.ownerId, actorId: requestingUser.id });
  if (data.ownerId && data.ownerId !== deal.ownerId) await notifyAssigned(data.ownerId, requestingUser, 'Deal assigned to you', deal.title, id, 'DEAL');

  return updatedDeal;
};

/**
 * Move Deal Stage with Socket.io notification
 */
const moveDealStage = async (dealId, newStageId, requestingUser) => {
  const existingDeal = await prisma.deal.findUnique({ where: { id: dealId } });
  if (!existingDeal) throw new Error('Deal not found');
  assertBranchAccess(existingDeal, requestingUser);

  const stage = await prisma.pipelinestage.findUnique({ where: { id: newStageId } });
  if (!stage) throw new Error('Target stage not found');
  if (stage.branchId !== existingDeal.branchId) {
    throw { message: 'Pipeline stage must belong to the deal branch', statusCode: 400 };
  }

  const deal = await prisma.deal.update({
    where: { id: dealId },
    data: {
      stageId: newStageId,
      probability: stage.probability,
      // Recalculate weighted value based on new stage probability
      // weightedValue will be handled by the client or we could add it to model
    },
    include: { 
      stage: true,
      owner: { select: { id: true, name: true } }
    }
  });

  // Emit Socket.io event for real-time Kanban updates
  const io = socketUtil.getIo();
  if (io) {
    io.emit('deal:stage_updated', {
      dealId: deal.id,
      newStageId: stage.id,
      dealTitle: deal.title
    });
  }

  // Emit Automation Events
  eventBus.emit(Triggers.DEAL_STAGE_CHANGED, deal);
  
  // Check if stage name contains "Negotiation"
  if (stage.name.toLowerCase().includes('negotiation')) {
    eventBus.emit(Triggers.DEAL_STAGE_NEGOTIATION, deal);
  }

  return deal;
};

/**
 * Close Deal (WON/LOST)
 */
const closeDeal = async (dealId, outcome, requestingUser) => {
  const existingDeal = await prisma.deal.findUnique({ where: { id: dealId } });
  if (!existingDeal) throw new Error('Deal not found');
  assertBranchAccess(existingDeal, requestingUser);

  let updateData = { status: outcome };

  if (outcome === 'WON') {
    const confirmedPoStage = await prisma.pipelinestage.findFirst({
      where: {
        branchId: existingDeal.branchId,
        OR: [{ name: { contains: 'Confirmed PO' } }, { order: 4 }]
      },
      orderBy: { order: 'desc' }
    });
    if (confirmedPoStage) {
      updateData.stageId = confirmedPoStage.id;
      updateData.probability = 100;
    }
  }

  const deal = await prisma.deal.update({
    where: { id: dealId },
    data: updateData,
    include: { lead: true, stage: true }
  });

  // A deal outcome does not reopen a closed lead or consume its pending contact schedule.
  // Lead lifecycle actions own stage changes; sales-order conversion is a separate milestone.

  const io = socketUtil.getIo();
  if (io) {
    io.emit('deal:stage_updated', {
      dealId: deal.id,
      newStageId: deal.stageId,
      dealTitle: deal.title
    });
  }

  return deal;
};

const getDealSummary = async (requestingUser, req = null) => {
  const where = {
    ...branchFilter(requestingUser, req)
  };


  if (requestingUser.role === 'AGENT') {
    where.ownerId = requestingUser.id;
  }

  const [stats, money, stages] = await Promise.all([
    prisma.deal.groupBy({
      by: ['branchId'],
      where,
      _count: { id: true },
      _sum: { value: true }
    }),
    loadMoney(prisma),
    prisma.pipelinestage.findMany({
      include: {
        _count: {
          select: { deal: { where } }
        }
      },
      orderBy: { order: 'asc' }
    })
  ]);

  const openDealsCount = await prisma.deal.count({
    where: { ...where, status: 'OPEN' }
  });

  return {
    totalDeals: stats.reduce((n, s) => n + s._count.id, 0),
    openDeals: openDealsCount,
    totalValue: money.view(resolveActiveBranchId(requestingUser, req)).sum(stats, s => s._sum.value),
    byStage: stages.map(s => ({
      stageId: s.id,
      name: s.name,
      count: s._count.deal
    }))
  };
};

/**
 * Get Deal By ID
 */
const getDealById = async (id, user) => {
  const deal = await prisma.deal.findUnique({
    where: { id },
    include: {
      lead: true,
      stage: true,
      quote: true,
      task: {
        include: {
          assignedTo: { select: { id: true, name: true } }
        },
        orderBy: { dueDate: 'asc' }
      },
      owner: { select: { id: true, name: true } }
    }
  });

  if (!deal) throw new Error('Deal not found');
  
  assertBranchAccess(deal, user);

  // Alias for frontend compatibility
  deal.quotes = deal.quote;
  deal.tasks = deal.task;

  return deal;
};

/**
 * Delete Deal
 */
const deleteDeal = async (id, user) => {
  const deal = await prisma.deal.findUnique({ where: { id } });
  if (!deal) throw new Error('Deal not found');
  
  assertBranchAccess(deal, user);

  return await prisma.deal.delete({ where: { id } });
};

module.exports = {
  createDeal,
  getDeals,
  getDealById,
  updateDeal,
  moveDealStage,
  closeDeal,
  getDealSummary,
  deleteDeal
};
