const executionService = require('../services/execution.service');
const { success } = require('../utils/response');

/**
 * Get Stages
 */
const getStages = async (req, res, next) => {
  try {
    const stages = await executionService.getStagesByOrder(req.params.id, req.user);
    return success(res, stages);
  } catch (err) {
    next(err);
  }
};

/**
 * Update Stage Status
 */
const updateStageStatus = async (req, res, next) => {
  try {
    const { status } = req.body;
    const stage = await executionService.updateStageStatus(req.params.stageId, status, req.user, req.params.id);
    return success(res, stage, 'Stage status updated');
  } catch (err) {
    next(err);
  }
};

/**
 * Assign Stage
 */
const assignStage = async (req, res, next) => {
  try {
    const { userId } = req.body;
    const stage = await executionService.assignStage(req.params.stageId, userId, req.user, req.params.id);
    return success(res, stage, 'Stage assigned successfully');
  } catch (err) {
    next(err);
  }
};

/**
 * Update Notes
 */
const updateNotes = async (req, res, next) => {
  try {
    const { notes } = req.body;
    const stage = await executionService.addStageNote(req.params.stageId, notes, req.user, req.params.id);
    return success(res, stage, 'Stage notes updated');
  } catch (err) {
    next(err);
  }
};

/**
 * Add Custom Stage
 */
const addStage = async (req, res, next) => {
  try {
    const stage = await executionService.addCustomStage(req.params.id, req.body, req.user);
    return success(res, stage, 'Custom stage added', 201);
  } catch (err) {
    next(err);
  }
};

/**
 * Reorder Stages
 */
const reorderStages = async (req, res, next) => {
  try {
    const { orderedStageIds } = req.body;
    await executionService.reorderStages(req.params.id, orderedStageIds, req.user);
    return success(res, null, 'Stages reordered');
  } catch (err) {
    next(err);
  }
};

module.exports = {
  getStages,
  updateStageStatus,
  assignStage,
  updateNotes,
  addStage,
  reorderStages
};
