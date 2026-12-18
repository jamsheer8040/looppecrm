const express = require('express');
const chatController = require('../controllers/chat.controller');
const { authenticate } = require('../middleware/auth.middleware');

const router = express.Router();

/**
 * @route GET /api/chat/threads
 * @desc Get all chat threads
 */
router.get('/threads', authenticate, chatController.getThreads);

/**
 * @route GET /api/chat/threads/:id
 * @desc Get thread with full history
 */
router.get('/threads/:id', authenticate, chatController.getThreadById);

/**
 * POST /api/chat/threads/:id/messages
 * @desc Send message via WhatsApp
 */
router.post('/threads/:id/messages', authenticate, chatController.sendMessage);

/**
 * PATCH /api/chat/threads/:id/read
 * @desc Mark thread messages as read
 */
router.patch('/threads/:id/read', authenticate, chatController.markThreadAsRead);

/**
 * @route GET /api/chat/unread-count
 * @desc Get global unread message count
 */
router.get('/unread-count', authenticate, chatController.getUnreadCount);

module.exports = router;
