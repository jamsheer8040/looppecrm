const { PrismaClient } = require('@prisma/client');
const whatsappService = require('../services/whatsapp.service');
const { success, error } = require('../utils/response');

const prisma = new PrismaClient();

/**
 * List all chat threads
 */
const getThreads = async (req, res, next) => {
  try {
    const threads = await whatsappService.getThreads(req.user);
    return success(res, threads);
  } catch (err) {
    next(err);
  }
};

/**
 * Get thread with paginated history
 */
const getThreadById = async (req, res, next) => {
  try {
    const { limit = 50, before } = req.query;
    const thread = await whatsappService.getThreadById(req.params.id, req.user, { limit, before });
    return success(res, thread);
  } catch (err) {
    if (err.message === 'Chat thread not found') return error(res, err.message, 404);
    next(err);
  }
};

/**
 * Mark thread messages as read
 */
const markThreadAsRead = async (req, res, next) => {
  try {
    const thread = await prisma.chatthread.findUnique({ where: { id: req.params.id } });
    if (!thread) return error(res, 'Thread not found', 404);
    
    const { assertBranchAccess } = require('../utils/branchScope');
    assertBranchAccess(thread, req.user);

    await prisma.chatmessage.updateMany({
      where: {
        threadId: req.params.id,
        direction: 'INBOUND',
        status: { not: 'READ' }
      },
      data: { status: 'READ' }
    });

    return success(res, null, 'Thread marked as read');
  } catch (err) {
    next(err);
  }
};

/**
 * Send outbound message (Agent reply)
 */
const sendMessage = async (req, res, next) => {
  try {
    const { text } = req.body;
    if (!text) return error(res, 'Message text is required', 400);

    const message = await whatsappService.sendChatMessage(req.params.id, text, req.user.id);
    return success(res, message, 'Message sent successfully');
  } catch (err) {
    if (err.message === 'Chat thread not found') return error(res, err.message, 404);
    next(err);
  }
};

/**
 * Count unread messages
 * (Assuming 'SENT' or 'DELIVERED' status for INBOUND means unread by agent)
 * Note: Status 'READ' would be set when agent views thread
 */
const getUnreadCount = async (req, res, next) => {
  try {
    const { branchFilter } = require('../utils/branchScope');
    const count = await prisma.chatmessage.count({
      where: {
        direction: 'INBOUND',
        status: { not: 'READ' },
        chatthread: branchFilter(req.user)
      }
    });
    return success(res, { unreadCount: count });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  getThreads,
  getThreadById,
  sendMessage,
  markThreadAsRead,
  getUnreadCount
};
