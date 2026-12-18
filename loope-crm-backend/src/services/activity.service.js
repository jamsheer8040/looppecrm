const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const { assertBranchAccess } = require('../utils/branchScope');

const requireLeadAccess = async (leadId, user) => {
  const lead = await prisma.lead.findUnique({ where: { id: leadId } });
  if (!lead) throw { message: 'Lead not found', statusCode: 404 };
  assertBranchAccess(lead, user);
  if (user.role === 'AGENT' && lead.assignedToId !== user.id) {
    throw { message: 'Unauthorized access to this lead', statusCode: 403 };
  }
};

const requireActivityAccess = async (id, leadId, user) => {
  await requireLeadAccess(leadId, user);
  const activity = await prisma.activity.findUnique({ where: { id } });
  if (!activity || activity.leadId !== leadId) throw { message: 'Activity not found for this lead', statusCode: 404 };
};

/**
 * Create a new activity log
 */
const createActivity = async (leadId, user, data) => {
  await requireLeadAccess(leadId, user);
  return await prisma.activity.create({
    data: {
      leadId,
      userId: user.id,
      type: data.type,
      title: data.title,
      description: data.description,
      scheduledAt: data.scheduledAt ? new Date(data.scheduledAt) : null,
      completedAt: data.completedAt ? new Date(data.completedAt) : null,
    }
  });
};

/**
 * Get all activities for a lead
 */
const getActivitiesByLead = async (leadId, user) => {
  await requireLeadAccess(leadId, user);
  return await prisma.activity.findMany({
    where: { leadId },
    include: {
      user: {
        select: { id: true, name: true }
      }
    },
    orderBy: { createdAt: 'desc' }
  });
};

/**
 * Update an activity
 */
const updateActivity = async (id, data, user, leadId) => {
  await requireActivityAccess(id, leadId, user);
  return await prisma.activity.update({
    where: { id },
    data: {
      title: data.title,
      description: data.description,
      type: data.type,
      scheduledAt: data.scheduledAt ? new Date(data.scheduledAt) : undefined,
      completedAt: data.completedAt ? new Date(data.completedAt) : undefined,
    }
  });
};

/**
 * Delete an activity
 */
const deleteActivity = async (id, user, leadId) => {
  await requireActivityAccess(id, leadId, user);
  return await prisma.activity.delete({
    where: { id }
  });
};

module.exports = {
  createActivity,
  getActivitiesByLead,
  updateActivity,
  deleteActivity
};
