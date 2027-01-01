const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const { branchFilter, getBranchId, assertBranchAccess, resolveActiveBranchId } = require('../utils/branchScope');
const { validateOrderedIds, assertBranchReorder } = require('../utils/orderedIds');

const stageFields = new Set(['name', 'order', 'probability', 'color', 'isDefault', 'pipelineId', 'branchId']);
const validateStageFields = data => {
  if (Object.keys(data).some(key => !stageFields.has(key) || (data[key] !== null && typeof data[key] === 'object'))) {
    throw { message: 'Unsupported pipeline stage field', statusCode: 400 };
  }
};



/**
 * Get all pipelines
 */
const getPipelines = async () => {
  return await prisma.pipeline.findMany({
    include: {
      _count: {
        select: { stages: true }
      }
    },
    orderBy: { createdAt: 'desc' }
  });
};

/**
 * Create a new pipeline
 */
const createPipeline = async (data) => {
  const { name, isDefault } = data;
  
  // If this is default, unmark others
  if (isDefault) {
    await prisma.pipeline.updateMany({
      where: { isDefault: true },
      data: { isDefault: false }
    });
  }

  return await prisma.pipeline.create({
    data: {
      id: `pipe_${Date.now()}`, // Simple ID generation or use uuid
      name,
      isDefault: isDefault || false
    }
  });
};

/**
 * Get all pipeline stages for a specific pipeline and branch
 */
const getStages = async (pipelineId, user, req = null, overrideBranchId = null) => {
  const where = pipelineId ? { pipelineId } : { pipeline: { isDefault: true } };
  const filter = branchFilter(user, req);
  Object.assign(where, overrideBranchId != null ? branchFilter(user, { query: { branchId: overrideBranchId } }) : filter);

  return await prisma.pipelinestage.findMany({
    where,
    orderBy: { order: 'asc' }
  });
};


/**
 * Create a new pipeline stage
 */
const createStage = async (data, user) => {
  validateStageFields(data);
  // Only stages of the default pipeline are listed, so a stage without one would never be seen.
  const pipelineId = data.pipelineId || (await prisma.pipeline.findFirst({ where: { isDefault: true }, select: { id: true } }))?.id;
  return await prisma.pipelinestage.create({
    data: {
      id: `stage_${Date.now()}`,
      ...data,
      pipelineId,
      branchId: getBranchId(user, null, data.branchId)
    }
  });
};

/**
 * Update a pipeline stage
 */
const updateStage = async (id, data, user) => {
  validateStageFields(data);
  const stage = await prisma.pipelinestage.findUnique({ where: { id } });
  if (!stage) throw new Error('Stage not found');
  assertBranchAccess(stage, user);

  if (data.branchId !== undefined && data.branchId !== stage.branchId) {
    throw { message: 'Pipeline stages cannot be moved between branches', statusCode: 400 };
  }

  return await prisma.pipelinestage.update({
    where: { id },
    data
  });
};

/**
 * Delete a pipeline stage
 */
const deleteStage = async (id, user) => {
  const stage = await prisma.pipelinestage.findUnique({ where: { id } });
  if (!stage) throw new Error('Stage not found');
  assertBranchAccess(stage, user);

  const dealCount = await prisma.deal.count({
    where: { stageId: id }
  });

  if (dealCount > 0) {
    throw new Error('Cannot delete stage with active deals. Reassign deals first.');
  }

  return await prisma.pipelinestage.delete({
    where: { id }
  });
};

/**
 * Reorder stages batch update
 */
const reorderStages = async (orderedIds, user) => {
  validateOrderedIds(orderedIds);
  const stages = await prisma.pipelinestage.findMany({ where: { id: { in: orderedIds } } });
  assertBranchReorder(stages, orderedIds, user, 'pipelineId');
  const byId = new Map(stages.map(stage => [stage.id, stage]));
  const transactions = orderedIds.map((id, index) => 
    prisma.pipelinestage.update({
      where: { id, branchId: byId.get(id).branchId, pipelineId: byId.get(id).pipelineId },
      data: { order: index + 1 }
    })
  );

  return await prisma.$transaction(transactions);
};

module.exports = {
  getPipelines,
  createPipeline,
  getStages,
  createStage,
  updateStage,
  deleteStage,
  reorderStages
};
