const dealService = require('../services/deal.service');
const { success, error } = require('../utils/response');
const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

/**
 * Get All Deals
 */
const getDeals = async (req, res, next) => {
  try {
    const result = await dealService.getDeals(req.query, req.user, req);
    return res.status(200).json({
      success: true,
      message: 'Deals retrieved successfully',
      data: result.deals,
      pagination: result.pagination
    });
  } catch (err) {
    next(err);
  }
};

/**
 * Create Deal
 */
const createDeal = async (req, res, next) => {
  try {
    const deal = await dealService.createDeal(req.body, req.user, req);
    return success(res, deal, 'Deal created successfully', 201);
  } catch (err) {
    next(err);
  }
};

/**
 * Get Deal Summary
 */
const getDealSummary = async (req, res, next) => {
  try {
    const summary = await dealService.getDealSummary(req.user, req);
    return success(res, summary);
  } catch (err) {
    next(err);
  }
};


/**
 * Get Deal By ID
 */
const getDealById = async (req, res, next) => {
  try {
    const deal = await dealService.getDealById(req.params.id, req.user);
    return success(res, deal);
  } catch (err) {
    if (err.message === 'Deal not found') return error(res, err.message, 404);
    if (err.message === 'Unauthorized branch access') return error(res, err.message, 403);
    next(err);
  }
};

/**
 * Update Deal
 */
const updateDeal = async (req, res, next) => {
  try {
    const deal = await dealService.updateDeal(req.params.id, req.body, req.user);
    return success(res, deal, 'Deal updated successfully');
  } catch (err) {
    next(err);
  }
};

/**
 * Move Deal Stage
 */
const moveStage = async (req, res, next) => {
  try {
    const { stageId } = req.body;
    const deal = await dealService.moveDealStage(req.params.id, stageId, req.user);
    return success(res, deal, 'Deal stage updated successfully');
  } catch (err) {
    next(err);
  }
};

/**
 * Close Deal
 */
const closeDeal = async (req, res, next) => {
  try {
    const { outcome } = req.body;
    if (!['WON', 'LOST'].includes(outcome)) {
      return error(res, 'Invalid outcome. Must be WON or LOST', 400);
    }
    const deal = await dealService.closeDeal(req.params.id, outcome, req.user);
    return success(res, deal, `Deal closed as ${outcome}`);
  } catch (err) {
    next(err);
  }
};

/**
 * Delete Deal
 */
const deleteDeal = async (req, res, next) => {
  try {
    await dealService.deleteDeal(req.params.id, req.user);
    return success(res, null, 'Deal deleted successfully');
  } catch (err) {
    if (err.message === 'Deal not found') return error(res, err.message, 404);
    next(err);
  }
};

module.exports = {
  getDeals,
  createDeal,
  getDealSummary,
  getDealById,
  updateDeal,
  moveStage,
  closeDeal,
  deleteDeal
};
