const executionTemplateService = require('../services/executionTemplate.service');
const { success, error } = require('../utils/response');

/**
 * Get All Templates
 */
const getTemplates = async (req, res, next) => {
  try {
    const { branchId } = req.query;
    const templates = await executionTemplateService.getTemplates(req.user, branchId);
    return success(res, templates);
  } catch (err) {
    next(err);
  }
};

/**
 * Create Template
 */
const createTemplate = async (req, res, next) => {
  try {
    const template = await executionTemplateService.createTemplate(req.body, req.user);
    return success(res, template, 'Execution stage created successfully', 201);
  } catch (err) {
    next(err);
  }
};

/**
 * Update Template
 */
const updateTemplate = async (req, res, next) => {
  try {
    const template = await executionTemplateService.updateTemplate(req.params.id, req.body, req.user);
    return success(res, template, 'Execution stage updated successfully');
  } catch (err) {
    next(err);
  }
};

/**
 * Delete Template
 */
const deleteTemplate = async (req, res, next) => {
  try {
    await executionTemplateService.deleteTemplate(req.params.id, req.user);
    return success(res, null, 'Execution stage deleted successfully');
  } catch (err) {
    next(err);
  }
};

/**
 * Reorder Templates
 */
const reorderTemplates = async (req, res, next) => {
  try {
    const { orderedIds } = req.body;
    if (!Array.isArray(orderedIds)) {
      return error(res, 'orderedIds must be an array', 400);
    }
    await executionTemplateService.reorderTemplates(orderedIds, req.user);
    return success(res, null, 'Stages reordered successfully');
  } catch (err) {
    next(err);
  }
};

module.exports = {
  getTemplates,
  createTemplate,
  updateTemplate,
  deleteTemplate,
  reorderTemplates
};
