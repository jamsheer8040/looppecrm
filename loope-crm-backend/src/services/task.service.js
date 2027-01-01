const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const { branchFilter, getBranchId, assertBranchAccess } = require('../utils/branchScope');
const { checkPerson, notifyAssigned } = require('../utils/assignee');

/**
 * Create Task
 */
const createTask = async (data, requestingUser) => {
  const taskData = { ...data };
  if (taskData.dueDate) {
    taskData.dueDate = new Date(taskData.dueDate);
  }

  const branchId = getBranchId(requestingUser, null, data.branchId);
  // Nothing sent: the signed-in user. null: unassigned.
  if (!taskData.assignedToId && taskData.assignedToId !== null) taskData.assignedToId = requestingUser?.id || null;
  if (requestingUser && taskData.assignedToId !== requestingUser.id) await checkPerson(prisma, taskData.assignedToId, branchId);

  const task = await prisma.task.create({
    data: { ...taskData, branchId },
    include: {
      assignedTo: { select: { name: true } },
      deal: { select: { title: true } },
      salesorder: { select: { orderNumber: true } }
    }
  });
  if (requestingUser) await notifyAssigned(task.assignedToId, requestingUser, 'Task assigned to you', task.title, task.id, 'TASK');
  return task;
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
    where.AND.push({ assignedToId: assignedToId === 'unassigned' ? null : assignedToId });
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

  const changed = data.assignedToId !== undefined && data.assignedToId !== task.assignedToId;
  if (changed && data.assignedToId !== requestingUser.id) await checkPerson(prisma, data.assignedToId, task.branchId);
  const saved = await prisma.task.update({
    where: { id },
    data: { ...data, ...(data.dueDate ? { dueDate: new Date(data.dueDate) } : data.dueDate === '' ? { dueDate: null } : {}) }
  });
  if (changed) await notifyAssigned(data.assignedToId, requestingUser, 'Task assigned to you', task.title, id, 'TASK');
  return saved;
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
