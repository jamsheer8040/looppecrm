const activityService = require('../services/activity.service');
const { success } = require('../utils/response');

/**
 * Create Lead Activity
 */
const createActivity = async (req, res, next) => {
  try {
    const activity = await activityService.createActivity(
      req.params.id,
      req.user,
      req.body
    );
    return success(res, activity, 'Activity logged successfully', 201);
  } catch (err) {
    next(err);
  }
};

/**
 * Get Lead Activities
 */
const getActivities = async (req, res, next) => {
  try {
    const activities = await activityService.getActivitiesByLead(req.params.id, req.user);
    return success(res, activities);
  } catch (err) {
    next(err);
  }
};

/**
 * Update Activity
 */
const updateActivity = async (req, res, next) => {
  try {
    const activity = await activityService.updateActivity(req.params.activityId, req.body, req.user, req.params.id);
    return success(res, activity, 'Activity updated successfully');
  } catch (err) {
    next(err);
  }
};

/**
 * Delete Activity
 */
const deleteActivity = async (req, res, next) => {
  try {
    await activityService.deleteActivity(req.params.activityId, req.user, req.params.id);
    return success(res, null, 'Activity deleted successfully');
  } catch (err) {
    next(err);
  }
};

module.exports = {
  createActivity,
  getActivities,
  updateActivity,
  deleteActivity
};
