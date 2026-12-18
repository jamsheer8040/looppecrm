const branchService = require('../services/branch.service');
const { success, error } = require('../utils/response');

/**
 * Get all branches
 */
const getBranches = async (req, res, next) => {
  try {
    const branches = await branchService.getBranches(req.user);
    return success(res, branches);
  } catch (err) {
    next(err);
  }
};

/**
 * Get branch by ID
 */
const getBranchById = async (req, res, next) => {
  try {
    const branch = await branchService.getBranchById(req.params.id);
    return success(res, branch);
  } catch (err) {
    if (err.statusCode) return error(res, err.message, err.statusCode);
    next(err);
  }
};

/**
 * Create new branch
 */
const createBranch = async (req, res, next) => {
  try {
    const branch = await branchService.createBranch(req.body);
    return success(res, branch, 'Branch created successfully', 201);
  } catch (err) {
    if (err.statusCode) return error(res, err.message, err.statusCode);
    next(err);
  }
};

/**
 * Update branch
 */
const updateBranch = async (req, res, next) => {
  try {
    const branch = await branchService.updateBranch(req.params.id, req.body);
    return success(res, branch, 'Branch updated successfully');
  } catch (err) {
    if (err.statusCode) return error(res, err.message, err.statusCode);
    next(err);
  }
};

/**
 * Delete branch
 */
const deleteBranch = async (req, res, next) => {
  try {
    await branchService.deleteBranch(req.params.id);
    return success(res, null, 'Branch deleted successfully');
  } catch (err) {
    if (err.statusCode) return error(res, err.message, err.statusCode);
    next(err);
  }
};

/**
 * Get branch statistics
 */
const getBranchStats = async (req, res, next) => {
  try {
    const stats = await branchService.getBranchStats(req.params.id);
    return success(res, stats);
  } catch (err) {
    if (err.statusCode) return error(res, err.message, err.statusCode);
    next(err);
  }
};

/**
 * Get all branches statistics
 */
const getAllBranchesStats = async (req, res, next) => {
  try {
    const stats = await branchService.getAllBranchesStats();
    return success(res, stats);
  } catch (err) {
    next(err);
  }
};

module.exports = {
  getBranches,
  getBranchById,
  createBranch,
  updateBranch,
  deleteBranch,
  getBranchStats,
  getAllBranchesStats
};
