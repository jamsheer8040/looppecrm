const notificationService = require('../services/notification.service');
const { success, error } = require('../utils/response');

/**
 * Get user notifications
 */
const getNotifications = async (req, res, next) => {
  try {
    const { unreadOnly, page, limit } = req.query;
    const result = await notificationService.getNotifications(req.user.id, { unreadOnly, page, limit });
    return success(res, result);
  } catch (err) {
    next(err);
  }
};

/**
 * Get unread count
 */
const getUnreadCount = async (req, res, next) => {
  try {
    const result = await notificationService.getUnreadCount(req.user.id);
    return success(res, result);
  } catch (err) {
    next(err);
  }
};

/**
 * Mark a notification as read
 */
const markAsRead = async (req, res, next) => {
  try {
    await notificationService.markAsRead(req.params.id, req.user.id);
    return success(res, null, 'Notification marked as read');
  } catch (err) {
    next(err);
  }
};

/**
 * Mark all as read
 */
const markAllAsRead = async (req, res, next) => {
  try {
    await notificationService.markAllAsRead(req.user.id);
    return success(res, null, 'All notifications marked as read');
  } catch (err) {
    next(err);
  }
};

module.exports = {
  getNotifications,
  getUnreadCount,
  markAsRead,
  markAllAsRead
};
