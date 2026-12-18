const dashboardService = require('../services/dashboard.service');
const { success } = require('../utils/response');

/**
 * Get Dashboard Summary
 */
const getSummary = async (req, res, next) => {
  try {
    const summary = await dashboardService.getSummary(req.user, req);
    return success(res, summary);
  } catch (err) {
    next(err);
  }
};


/**
 * Get Cross-Branch Super Summary
 */
const getSuperSummary = async (req, res, next) => {
  try {
    if (req.user.role !== 'SUPER') {
      return res.status(403).json({ message: 'Forbidden' });
    }
    const summary = await dashboardService.getSuperSummary();
    return success(res, summary);
  } catch (err) {
    next(err);
  }
};

module.exports = {
  getSummary,
  getSuperSummary
};
