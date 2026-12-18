const axios = require('axios');
const { PrismaClient } = require('@prisma/client');
const config = require('../config');
const socketUtil = require('../socket');

const prisma = new PrismaClient();
const { branchFilter, assertBranchAccess } = require('../utils/branchScope');

const WHATSAPP_API_URL = `https://graph.facebook.com/v19.0/${config.whatsappPhoneNumberId}/messages`;

/**
 * Send Text Message
 */
const sendTextMessage = async (to, message) => {
  try {
    const response = await axios.post(WHATSAPP_API_URL, {
      messaging_product: 'whatsapp',
      to: to.replace(/\D/g, ''), // Clean E.164
      type: 'text',
      text: { body: message }
    }, {
      headers: { Authorization: `Bearer ${config.whatsappToken}` }
    });
    return response.data;
  } catch (err) {
    console.error('WhatsApp sendTextMessage Error:', err.response?.data || err.message);
    throw err;
  }
};

/**
 * Send Template Message
 */
const sendTemplateMessage = async (to, templateName, languageCode = 'en_US', components = []) => {
  try {
    const response = await axios.post(WHATSAPP_API_URL, {
      messaging_product: 'whatsapp',
      to: to.replace(/\D/g, ''),
      type: 'template',
      template: {
        name: templateName,
        language: { code: languageCode },
        components
      }
    }, {
      headers: { Authorization: `Bearer ${config.whatsappToken}` }
    });
    return response.data;
  } catch (err) {
    console.error('WhatsApp sendTemplateMessage Error:', err.response?.data || err.message);
    throw err;
  }
};

/**
 * Mark Message as Read
 */
const markAsRead = async (messageId) => {
  try {
    await axios.post(WHATSAPP_API_URL, {
      messaging_product: 'whatsapp',
      status: 'read',
      message_id: messageId
    }, {
      headers: { Authorization: `Bearer ${config.whatsappToken}` }
    });
  } catch (err) {
    console.error('WhatsApp markAsRead Error:', err.response?.data || err.message);
  }
};

/**
 * Process Inbound Webhook
 * Handles incoming messages and status updates (SENT, DELIVERED, READ)
 */
const processInboundWebhook = async (body, branchId) => {
  try {
    const entry = body.entry?.[0];
    const change = entry?.changes?.[0];
    const value = change?.value;

    // 1. Handle Status Updates (Outbound message callbacks)
    const statusUpdate = value?.statuses?.[0];
    if (statusUpdate) {
      const { id: metaMessageId, status, timestamp } = statusUpdate;
      
      // Map Meta status to our DB status
      let dbStatus = status.toUpperCase(); // DELIVERED, READ
      if (dbStatus === 'FAILED') dbStatus = 'FAILED';

      const updatedMessage = await prisma.chatmessage.update({
        where: { messageId: metaMessageId },
        data: { status: dbStatus }
      }).catch(() => null); // Message might not exist in our DB if sent outside CRM

      const io = socketUtil.getIo();
      if (updatedMessage && io) {
        io.emit('chat:message_status_updated', { 
          threadId: updatedMessage.threadId, 
          messageId: updatedMessage.id, 
          status: dbStatus 
        });
      }
      return;
    }

    // 2. Handle Inbound Messages
    const message = value?.messages?.[0];
    if (!message) return;

    const messageId = message.id;
    const from = message.from; // Phone number
    const text = message.text?.body;
    const timestamp = new Date(parseInt(message.timestamp) * 1000);

    // 1. Find or create Thread linked to Lead
    let thread = await prisma.chatthread.findUnique({
      where: { phone: from }
    });

    let isNewThread = false;
    if (!thread) {
      // Find associated lead by phone
      let lead = await prisma.lead.findUnique({ where: { phone: from } });
      
      if (!lead) {
        console.log(`[WhatsApp] Inbound from unknown number: ${from}. Ignoring.`);
        return;
      }

      thread = await prisma.chatthread.create({
        data: {
          id: 'thread_' + Math.random().toString(36).substring(2, 11),
          phone: from,
          leadId: lead.id,
          branchId: branchId,
          updatedAt: new Date()
        }
      });
      isNewThread = true;
    }

    // 2. Save Message
    const chatMessage = await prisma.chatmessage.create({
      data: {
        id: 'msg_' + Math.random().toString(36).substring(2, 11),
        threadId: thread.id,
        direction: 'INBOUND',
        messageId: messageId,
        content: text,
        sentAt: timestamp,
        status: 'DELIVERED'
      }
    });

    // 3. Update Thread lastMessageAt
    await prisma.chatthread.update({
      where: { id: thread.id },
      data: { lastMessageAt: new Date(), updatedAt: new Date() }
    });

    // 4. Socket Events
    const io = socketUtil.getIo();
    if (io) {
      if (isNewThread) io.emit('chat:new_thread', { threadId: thread.id, phone: from });
      io.emit('chat:message_received', { threadId: thread.id, message: chatMessage });
    }

    // 5. A customer message on a chat linked to an open ticket is added to that ticket.
    try {
      const ticket = await prisma.ticket.findFirst({ where: { chatThreadId: thread.id, status: { notIn: ['CLOSED', 'CANCELLED'] } }, orderBy: { updatedAt: 'desc' } });
      if (ticket && text) {
        const lead = await prisma.lead.findUnique({ where: { id: thread.leadId }, select: { firstName: true, lastName: true, company: true } });
        await require('./emailIntake.service').appendInbound(ticket, { channel: 'WHATSAPP', senderName: [lead?.firstName, lead?.lastName].filter(Boolean).join(' ') || lead?.company || from, body: text });
      }
    } catch (err) { console.error('[WhatsApp] Could not add the message to its ticket:', err.message); }

    // 6. Mark as read in Meta (tells the user we got it)
    await markAsRead(messageId);

  } catch (err) {
    console.error('WhatsApp processInboundWebhook Error:', err.message);
  }
};

/**
 * Send Chat Message (CRM Outbound)
 */
const sendChatMessage = async (threadId, messageText, senderId) => {
  const thread = await prisma.chatthread.findUnique({ where: { id: threadId } });
  if (!thread) throw new Error('Chat thread not found');

  // 1. Send via API
  const metaResponse = await sendTextMessage(thread.phone, messageText);
  const metaMessageId = metaResponse.messages[0].id;

  // 2. Save to DB
  const chatMessage = await prisma.chatmessage.create({
    data: {
      id: 'msg_out_' + Math.random().toString(36).substring(2, 11),
      threadId,
      direction: 'OUTBOUND',
      messageId: metaMessageId,
      content: messageText,
      status: 'SENT'
    }
  });

  // 3. Update Thread
  await prisma.chatthread.update({
    where: { id: threadId },
    data: { lastMessageAt: new Date() }
  });

  // 4. Socket Event
  const io = socketUtil.getIo();
  if (io) {
    io.emit('chat:message_sent', { threadId, message: chatMessage });
  }

  return chatMessage;
};

/**
 * List all chat threads for a specific branch
 */
const getThreads = async (user) => {
  return await prisma.chatthread.findMany({
    where: branchFilter(user),
    include: {
      lead: { select: { id: true, firstName: true, lastName: true } },
      branch: { select: { id: true, name: true, code: true, color: true } },
      chatmessage: {
        take: 1,
        orderBy: { createdAt: 'desc' }
      }
    },
    orderBy: { lastMessageAt: 'desc' }
  });
};

/**
 * Get thread with full history and scoping check
 */
const getThreadById = async (id, user, options = {}) => {
  const { limit = 50, before } = options;
  const query = {
    where: { id },
    include: {
      lead: { include: { customer: { select: { id: true, name: true } } } },
      tickets: { where: { status: { notIn: ['CLOSED', 'CANCELLED'] } }, select: { id: true, ticketNumber: true, status: true }, orderBy: { updatedAt: 'desc' }, take: 3 },
      chatmessage: {
        orderBy: { createdAt: 'desc' },
        take: parseInt(limit),
      }
    }
  };

  if (before) {
    query.include.chatmessage.cursor = { id: before };
    query.include.chatmessage.skip = 1;
  }

  const thread = await prisma.chatthread.findUnique(query);
  if (!thread) throw new Error('Chat thread not found');

  assertBranchAccess(thread, user);

  // Flip messages back to ascending for the frontend
  if (thread.chatmessage) {
    thread.chatmessage.reverse();
  }

  return thread;
};

module.exports = {
  sendTextMessage,
  sendTemplateMessage,
  markAsRead,
  processInboundWebhook,
  sendChatMessage,
  getThreads,
  getThreadById
};
