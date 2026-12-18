const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const { branchFilter, getBranchId, assertBranchAccess } = require('../utils/branchScope');
const { validateOrderedIds, assertBranchReorder } = require('../utils/orderedIds');

const requireTemplateAccess = async (id, user) => {
  const template = await prisma.executionstagetemplate.findUnique({ where: { id } });
  if (!template) throw { message: 'Execution template not found', statusCode: 404 };
  assertBranchAccess(template, user);
  return template;
};

/**
 * Get all execution stage templates
 */
const getTemplates = async (user, branchId) => {
  const filter = branchId ? branchFilter(user, { query: { branchId } }) : branchFilter(user);
  return await prisma.executionstagetemplate.findMany({
    where: filter,
    orderBy: { order: 'asc' }
  });
};

/**
 * Create a new execution stage template
 */
const createTemplate = async (data, user) => {
  const branchId = getBranchId(user, null, data.branchId);
  return await prisma.executionstagetemplate.create({
    data: {
      name: data.name,
      order: data.order,
      branchId
    }
  });
};

/**
 * Update an execution stage template
 */
const updateTemplate = async (id, data, user) => {
  const template = await requireTemplateAccess(id, user);
  if (data.branchId !== undefined && data.branchId !== template.branchId) {
    throw { message: 'Execution templates cannot be moved between branches', statusCode: 400 };
  }
  return await prisma.executionstagetemplate.update({
    where: { id },
    data: {
      name: data.name,
      order: data.order
    }
  });
};

/**
 * Delete an execution stage template
 */
const deleteTemplate = async (id, user) => {
  await requireTemplateAccess(id, user);
  return await prisma.executionstagetemplate.delete({
    where: { id }
  });
};

/**
 * Reorder templates
 */
const reorderTemplates = async (orderedIds, user) => {
  validateOrderedIds(orderedIds);
  const templates = await prisma.executionstagetemplate.findMany({ where: { id: { in: orderedIds } } });
  assertBranchReorder(templates, orderedIds, user);
  const byId = new Map(templates.map(template => [template.id, template]));
  const updates = orderedIds.map((id, index) =>
    prisma.executionstagetemplate.update({
      where: { id, branchId: byId.get(id).branchId },
      data: { order: index + 1 }
    })
  );
  return await prisma.$transaction(updates);
};

module.exports = {
  getTemplates,
  createTemplate,
  updateTemplate,
  deleteTemplate,
  reorderTemplates
};
