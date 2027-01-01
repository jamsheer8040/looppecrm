const { PrismaClient } = require('@prisma/client');
const socketUtil = require('../socket');

const prisma = new PrismaClient();
const { assertBranchAccess, allowedBranchIds } = require('../utils/branchScope');
const { validateOrderedIds } = require('../utils/orderedIds');

const assertOrderAccess = (order, user) => {
  assertBranchAccess(order, user);
  if (user.role === 'AGENT' && ![order.assignedToId, order.deal?.ownerId, order.quote?.createdById, order.quote?.assignedToId].includes(user.id)) {
    throw { message: 'Unauthorized access to this order', statusCode: 403 };
  }
};

const requireOrderAccess = async (orderId, user, { viewOnly = false } = {}) => {
  const order = await prisma.salesorder.findUnique({ where: { id: orderId }, include: { deal: { select: { ownerId: true } }, quote: { select: { createdById: true, assignedToId: true } } } });
  if (!order) throw { message: 'Order not found', statusCode: 404 };
  // Anyone in the branch may look at an unassigned order before taking it.
  if (viewOnly && order.assignedToId === null) assertBranchAccess(order, user);
  else assertOrderAccess(order, user);
  return order;
};

const requireStageAccess = async (stageId, orderId, user) => {
  const stage = await prisma.executionstage.findUnique({
    where: { id: stageId },
    include: { salesorder: { include: { executionStages: true, deal: { select: { ownerId: true } }, quote: { select: { createdById: true, assignedToId: true } } } } },
  });
  if (!stage || stage.salesOrderId !== orderId) throw { message: 'Stage not found for this order', statusCode: 404 };
  assertOrderAccess(stage.salesorder, user);
  return stage;
};

/**
 * Get Stages by Order
 */
const getStagesByOrder = async (orderId, user) => {
  await requireOrderAccess(orderId, user, { viewOnly: true });
  return await prisma.executionstage.findMany({
    where: { salesOrderId: orderId },
    orderBy: { order: 'asc' },
    include: { user: { select: { name: true } } }
  });
};

/**
 * Update Stage Status
 * When all stages are COMPLETED, the SalesOrder status is auto-updated to COMPLETED
 */
const updateStageStatus = async (stageId, newStatus, requestingUser, orderId) => {
  const stage = await requireStageAccess(stageId, orderId, requestingUser);

  const setting = await prisma.settings.findUnique({
    where: { key: 'AUTO_EXECUTION_SEQUENCE' }
  });
  const isAutoON = setting ? setting.value === 'true' : true;

  const allStages = stage.salesorder.executionStages.sort((a, b) => a.order - b.order);

  if (isAutoON && (newStatus === 'IN_PROGRESS' || newStatus === 'COMPLETED')) {
    const previousStages = allStages.filter(s => s.order < stage.order);
    const hasIncompletePrevious = previousStages.some(s => s.status !== 'COMPLETED' && s.status !== 'SKIPPED');
    if (hasIncompletePrevious) {
      throw Object.assign(new Error('Auto Execution Sequence is ON: You must complete previous stages first.'), { statusCode: 400 });
    }
  }

  const updatedStage = await prisma.executionstage.update({
    where: { id: stageId },
    data: { 
      status: newStatus,
      completedAt: newStatus === 'COMPLETED' ? new Date() : null,
      startedAt: newStatus === 'IN_PROGRESS' ? new Date() : undefined
    }
  });

  // Emit event
  const io = socketUtil.getIo();
  if (io) {
    io.emit('execution:stage_updated', {
      orderId: stage.salesOrderId,
      stageId,
      newStatus
    });
  }

  if (newStatus === 'COMPLETED') {
    if (isAutoON) {
      const nextStage = allStages.find(s => s.order > stage.order);
      if (nextStage && nextStage.status === 'PENDING') {
        await prisma.executionstage.update({
          where: { id: nextStage.id },
          data: { status: 'IN_PROGRESS', startedAt: new Date() }
        });
        if (io) {
          io.emit('execution:stage_updated', {
            orderId: nextStage.salesOrderId,
            stageId: nextStage.id,
            newStatus: 'IN_PROGRESS'
          });
        }
      }
    }

    const remainingIncomplete = allStages.filter(s => s.id !== stageId && s.status !== 'COMPLETED' && s.status !== 'SKIPPED');
    if (remainingIncomplete.length === 0) {
      await prisma.salesorder.update({
        where: { id: stage.salesOrderId },
        data: { status: 'COMPLETED' }
      });
      if (io) io.emit('order:status_updated', { orderId: stage.salesOrderId, newStatus: 'COMPLETED' });
    }
    await require('./incentiveStars.service').awardSafe({
      userId: stage.assignedToId || requestingUser.id,
      branchId: stage.salesorder.branchId,
      ruleKey: 'ORDER_EXECUTION_STAGE',
      title: `Execution stage "${stage.name}" completed (${stage.salesorder.orderNumber})`,
      sourceType: 'ORDER',
      sourceId: stage.salesOrderId,
      dedupeKey: `ORDER_EXECUTION_STAGE:${stageId}`
    });
  }

  return updatedStage;
};

/**
 * Assign Stage to User
 */
const assignStage = async (stageId, userId, requestingUser, orderId) => {
  const stage = await requireStageAccess(stageId, orderId, requestingUser);
  const assignee = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, isActive: true, branchId: true, allowedBranches: { select: { branchId: true } } },
  });
  if (!assignee?.isActive || !allowedBranchIds(assignee).includes(stage.salesorder.branchId)) {
    throw { message: 'Assignee must be active and assigned to the order branch', statusCode: 400 };
  }
  return await prisma.executionstage.update({
    where: { id: stageId },
    data: { assignedToId: userId }
  });
};

/**
 * Add Note to Stage
 */
const addStageNote = async (stageId, notes, user, orderId) => {
  await requireStageAccess(stageId, orderId, user);
  return await prisma.executionstage.update({
    where: { id: stageId },
    data: { notes }
  });
};

/**
 * Add Custom Stage
 */
const addCustomStage = async (orderId, { name, order }, user) => {
  await requireOrderAccess(orderId, user);
  return await prisma.executionstage.create({
    data: {
      salesOrderId: orderId,
      name,
      order
    }
  });
};

/**
 * Reorder Stages
 */
const reorderStages = async (orderId, orderedStageIds, user) => {
  validateOrderedIds(orderedStageIds);
  await requireOrderAccess(orderId, user);
  const stages = await prisma.executionstage.findMany({ where: { id: { in: orderedStageIds }, salesOrderId: orderId } });
  if (stages.length !== orderedStageIds.length || stages.some(stage => stage.salesOrderId !== orderId)) {
    throw { message: 'Stage not found for this order', statusCode: 404 };
  }
  const transactions = orderedStageIds.map((id, index) =>
    prisma.executionstage.update({
      where: { id, salesOrderId: orderId },
      data: { order: index + 1 }
    })
  );
  return await prisma.$transaction(transactions);
};

module.exports = {
  getStagesByOrder,
  updateStageStatus,
  assignStage,
  addStageNote,
  addCustomStage,
  reorderStages
};
