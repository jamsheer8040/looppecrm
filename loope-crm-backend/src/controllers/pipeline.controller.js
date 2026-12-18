const pipelineService = require('../services/pipeline.service');
const { success, error } = require('../utils/response');
const { branchFilter, getBranchId } = require('../utils/branchScope');

/**
 * Get All Pipelines
 */
const getPipelines = async (req, res, next) => {
  try {
    const pipelines = await pipelineService.getPipelines();
    return success(res, pipelines);
  } catch (err) {
    next(err);
  }
};

/**
 * Create Pipeline
 */
const createPipeline = async (req, res, next) => {
  try {
    const pipeline = await pipelineService.createPipeline(req.body);
    return success(res, pipeline, 'Pipeline created successfully', 201);
  } catch (err) {
    next(err);
  }
};

/**
 * Get All Pipeline Stages
 */
const getStages = async (req, res, next) => {
  try {
    const { pipelineId, branchId } = req.query;
    const stages = await pipelineService.getStages(pipelineId, req.user, req, branchId);
    return success(res, stages);
  } catch (err) {
    next(err);
  }
};


/**
 * Create Pipeline Stage
 */
const createStage = async (req, res, next) => {
  try {
    const stage = await pipelineService.createStage(req.body, req.user);
    return success(res, stage, 'Stage created successfully', 201);
  } catch (err) {
    if (err.statusCode) return error(res, err.message, err.statusCode);
    next(err);
  }
};

/**
 * Update Pipeline Stage
 */
const updateStage = async (req, res, next) => {
  try {
    const stage = await pipelineService.updateStage(req.params.id, req.body, req.user);
    return success(res, stage, 'Stage updated successfully');
  } catch (err) {
    next(err);
  }
};

/**
 * Delete Pipeline Stage
 */
const deleteStage = async (req, res, next) => {
  try {
    await pipelineService.deleteStage(req.params.id, req.user);
    return success(res, null, 'Stage deleted successfully');
  } catch (err) {
    if (err.message.includes('active deals')) {
      return error(res, err.message, 400);
    }
    next(err);
  }
};

/**
 * Reorder Stages
 */
const reorderStages = async (req, res, next) => {
  try {
    const { orderedIds } = req.body;
    if (!Array.isArray(orderedIds)) {
      return error(res, 'orderedIds must be an array of IDs', 400);
    }
    await pipelineService.reorderStages(orderedIds, req.user);
    return success(res, null, 'Stages reordered successfully');
  } catch (err) {
    next(err);
  }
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
