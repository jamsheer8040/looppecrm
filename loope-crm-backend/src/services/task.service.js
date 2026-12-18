const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const { branchFilter, getBranchId, assertBranchAccess } = require('../utils/branchScope');

/**
 * Create Task
 */
const createTask = async (data, requestingUser) => {
  const taskData = { ...data };
  if (taskData.dueDate) {
    taskData.dueDate = new Date(taskData.dueDate);
  }

  return await prisma.task.create({
    data: {
      ...taskData,
      branchId: getBranchId(requestingUser, null, data.branchId)
      // Ensure assignedToId is handled correctly from request vs profile if needed
    },
    include: {
      assignedTo: { select: { name: true } },
      deal: { select: { title: true } },
      salesorder: { select: { orderNumber: true } }
    }
  });
};

/**
 * Get Tasks with visibility rules
 */
const getTasks = async (params, requestingUser) => {
  const { assignedToId, dealId, salesOrderId, status } = params;
  const where = { 
    AND: [branchFilter(requestingUser)] 
  };

  // SUPER branchId override
  if (requestingUser.role === 'SUPER' && params.branchId) {
    where.AND.push({ branchId: params.branchId });
  }

  if (requestingUser.role === 'AGENT') {
    where.AND.push({ assignedToId: requestingUser.id });
  } else if (assignedToId) {
    where.AND.push({ assignedToId });
  }

  if (dealId) where.AND.push({ dealId });
  if (salesOrderId) where.AND.push({ salesOrderId });
  if (status) where.AND.push({ status });

  return await prisma.task.findMany({
    where,
    orderBy: { dueDate: 'asc' },
    include: {
      assignedTo: { select: { id: true, name: true } },
      deal: { select: { id: true, title: true } },
      salesorder: { select: { id: true, orderNumber: true } },
      branch: { select: { id: true, name: true, code: true, color: true } }
    }
  });
};

/**
 * Update Task
 */
const updateTask = async (id, data, requestingUser) => {
  const task = await prisma.task.findUnique({ where: { id } });
  if (!task) throw new Error('Task not found');
  assertBranchAccess(task, requestingUser);

  return await prisma.task.update({
    where: { id },
    data
  });
};

/**
 * Complete Task
 */
const completeTask = async (id, requestingUser) => {
  const task = await prisma.task.findUnique({ where: { id } });
  if (!task) throw new Error('Task not found');
  assertBranchAccess(task, requestingUser);

  return await prisma.task.update({
    where: { id },
    data: { 
      status: 'DONE',
      completedAt: new Date()
    }
  });
};

/**
 * Uncomplete Task
 */
const uncompleteTask = async (id, requestingUser) => {
  const task = await prisma.task.findUnique({ where: { id } });
  if (!task) throw new Error('Task not found');
  assertBranchAccess(task, requestingUser);

  return await prisma.task.update({
    where: { id },
    data: { 
      status: 'TODO',
      completedAt: null
    }
  });
};

/**
 * Delete Task
 */
const deleteTask = async (id, requestingUser) => {
  const task = await prisma.task.findUnique({ where: { id } });
  if (!task) throw new Error('Task not found');
  assertBranchAccess(task, requestingUser);

  return await prisma.task.delete({
    where: { id }
  });
};

module.exports = {
  createTask,
  getTasks,
  updateTask,
  completeTask,
  uncompleteTask,
  deleteTask
};
