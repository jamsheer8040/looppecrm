const { PrismaClient } = require('@prisma/client');
const { emitToUser } = require('../socket');

const prisma = new PrismaClient();

/**
 * Create Notification
 */
const createNotification = async (userId, { title, message, type, referenceId, referenceType }) => {
  const notification = await prisma.notification.create({
    data: {
      userId,
      title,
      message,
      type,
      referenceId,
      referenceType
    }
  });

  // Emit real-time notification via socket
  emitToUser(userId, 'notification:new', notification);

  return notification;
};

/**
 * Get Notifications for a user
 */
const getNotifications = async (userId, { unreadOnly, page = 1, limit = 20 }) => {
  const skip = (page - 1) * limit;
  const where = { userId };
  
  if (unreadOnly === 'true') {
    where.isRead = false;
  }

  const [notifications, total] = await Promise.all([
    prisma.notification.findMany({
      where,
      skip,
      take: Number(limit),
      orderBy: { createdAt: 'desc' }
    }),
    prisma.notification.count({ where })
  ]);

  return {
    notifications,
    pagination: {
      page: Number(page),
      limit: Number(limit),
      total,
      totalPages: Math.ceil(total / limit)
    }
  };
};

/**
 * Mark a notification as read
 */
const markAsRead = async (notificationId, userId) => {
  return await prisma.notification.update({
    where: { id: notificationId, userId },
    data: { isRead: true }
  });
};

/**
 * Mark all notifications as read for a user
 */
const markAllAsRead = async (userId) => {
  return await prisma.notification.updateMany({
    where: { userId, isRead: false },
    data: { isRead: true }
  });
};

/**
 * Get unread count
 */
const getUnreadCount = async (userId) => {
  const count = await prisma.notification.count({
    where: { userId, isRead: false }
  });
  return { unreadCount: count };
};

module.exports = {
  createNotification,
  getNotifications,
  markAsRead,
  markAllAsRead,
  getUnreadCount
};
