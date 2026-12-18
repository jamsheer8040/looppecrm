const reportService = require('../services/report.service');
const { success } = require('../utils/response');

/**
 * Get Sales Report
 */
const getSalesReport = async (req, res, next) => {
  try {
    const data = await reportService.getSalesReport(req.query, req.user, req);
    return success(res, data, 'Sales report fetched');
  } catch (err) {
    next(err);
  }
};

/**
 * Get Lead Report
 */
const getLeadReport = async (req, res, next) => {
  try {
    const data = await reportService.getLeadReport(req.user, req);
    return success(res, data, 'Lead report fetched');
  } catch (err) {
    next(err);
  }
};

/**
 * Get Task Report
 */
const getTaskReport = async (req, res, next) => {
  try {
    const data = await reportService.getTaskReport(req.user, req);
    return success(res, data, 'Task report fetched');
  } catch (err) {
    next(err);
  }
};


module.exports = {
  getSalesReport,
  getLeadReport,
  getTaskReport
};
