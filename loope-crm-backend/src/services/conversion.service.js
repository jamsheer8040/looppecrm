const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const leadService = require('./lead.service');
const { assertBranchAccess } = require('../utils/branchScope');
const { lifecycleChange, closed } = require('../utils/leadLifecycle');
const { persistLead } = require('../utils/persistLead');
const { usualOwner, setFirstOwner } = require('../utils/accountOwner');
const { newAssignee, notifyAssigned } = require('../utils/assignee');
const { loadMoney } = require('../utils/branchCurrency');

/**
 * Convert Lead to Deal
 */

const convertLead = async (leadId, dealData, user) => {
  const created = await prisma.$transaction(async (tx) => {
    // 1. Get Lead
    const lead = await tx.lead.findUnique({
      where: { id: leadId }
    });

    if (!lead) throw new Error('Lead not found');
    assertBranchAccess(lead, user);
    if (user.role === 'AGENT' && lead.assignedToId !== user.id) {
      throw { message: 'Unauthorized access to this lead', statusCode: 403 };
    }
    if (closed(lead.status)) throw { statusCode: 400, message: 'Reopen this lead before creating a deal' };

    // Check if lead has already been converted to a deal
    const existingDeal = await tx.deal.findFirst({ where: { leadId } });
    if (existingDeal) {
      throw new Error(`Lead "${lead.company || lead.firstName || 'Lead'}" has already been converted to deal "${existingDeal.title}".`);
    }

    // Resolve default stage to Discovery stage if not provided
    let stageId = dealData.stageId;
    if (!stageId) {
      const discoveryStage = await tx.pipelinestage.findFirst({
        where: { branchId: lead.branchId, name: { contains: 'Discovery' } },
        orderBy: { order: 'asc' }
      }) || await tx.pipelinestage.findFirst({ where: { branchId: lead.branchId }, orderBy: { order: 'asc' } });
      if (discoveryStage) stageId = discoveryStage.id;
    }
    const stage = stageId && await tx.pipelinestage.findUnique({ where: { id: stageId } });
    if (!stage || stage.branchId !== lead.branchId) {
      throw { message: 'Pipeline stage must belong to the lead branch', statusCode: 400 };
    }

    // 2. Create Deal
    // We use the tx to ensure atomicity
    const deal = await tx.deal.create({
      data: {
        title: dealData.title || `${lead.company || lead.firstName || 'Lead'} - Deal`,
        value: Number(dealData.value) || 0,
        currency: (await loadMoney(tx)).codeFor(lead.branchId),
        expectedCloseDate: dealData.expectedCloseDate ? new Date(dealData.expectedCloseDate) : new Date(Date.now() + 30*24*60*60*1000),
        probability: Number(dealData.probability) || 10,
        stageId: stageId,
        ownerId: await newAssignee(tx, dealData.ownerId, user, lead.branchId, await usualOwner(tx, lead, user)),
        branchId: lead.branchId,
        leadId: lead.id,
        status: 'OPEN'
      },
      include: {
        stage: true
      }
    });

    // 3. Update Lead Status & Recalculate Score

    const status = lead.status === 'FOLLOW_UP' ? 'FOLLOW_UP' : 'QUALIFIED';
    const updatedScore = await leadService.calculateLeadScoreAsync({ ...lead, status });
    await persistLead(tx, lead, {
        ...lifecycleChange(lead, { status }, user.id, 'DEAL'),
        revision: { increment: 1 },
        score: updatedScore
    });


    // 4. Log Activity on Lead
    await tx.activity.create({
      data: {
        leadId: lead.id,
        userId: user.id,
        type: 'NOTE',
        title: 'Lead Converted',
        description: `Lead converted to Deal: ${deal.title}`
      }
    });

    return deal;
  });
  await setFirstOwner(prisma, { leadId, userId: created.ownerId, actorId: user.id });
  await notifyAssigned(created.ownerId, user, 'Deal assigned to you', created.title, created.id, 'DEAL');
  return created;
};

module.exports = {
  convertLead
};
