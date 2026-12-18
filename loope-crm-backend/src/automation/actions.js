const socketUtil = require('../socket');
const taskService = require('../services/task.service');
const whatsappService = require('../services/whatsapp.service');

/**
 * Action: Send WhatsApp Message (Real Meta Integration)
 */
const sendWhatsAppMessage = async (phone, templateName, params = []) => {
  if (process.env.AUTOMATION_OUTBOUND_ENABLED === 'false') return;
  try {
    // Map params array to Meta's expected component structure [{type: 'body', parameters: [{type: 'text', text: 'val'}]}]
    const components = params.length > 0 ? [{
      type: 'body',
      parameters: params.map(p => ({ type: 'text', text: String(p) }))
    }] : [];

    await whatsappService.sendTemplateMessage(phone, templateName, 'en_US', components);
    console.log(`[Automation] WhatsApp Template ${templateName} sent to ${phone}`);
  } catch (err) {
    console.error('[Automation Error] sendWhatsAppMessage:', err.message);
  }
};

/**
 * Action: Create Automated Task
 */
const createAutoTask = async (title, description, dealId, assignedToId, daysFromNow = 0) => {
  try {
    const dueDate = new Date();
    dueDate.setDate(dueDate.getDate() + daysFromNow);

    await taskService.createTask({
      title,
      description,
      dealId,
      assignedToId,
      dueDate,
      priority: 'MEDIUM',
      status: 'TODO'
    });
    console.log(`[Automation] Created auto-task: ${title}`);
  } catch (err) {
    console.error('[Automation Error] createAutoTask:', err.message);
  }
};

const notificationService = require('../services/notification.service');

/**
 * Action: Notify User via Socket.io & Persistence
 */
const notifyUser = async (userId, message, type, referenceId = null, referenceType = null) => {
  try {
    const title = type.replace(/_/g, ' ').toLowerCase().replace(/\b\w/g, l => l.toUpperCase());
    
    await notificationService.createNotification(userId, {
      title,
      message,
      type,
      referenceId,
      referenceType
    });
    
    console.log(`[Automation] Notified user ${userId}: ${message}`);
  } catch (err) {
    console.error('[Automation Error] notifyUser:', err.message);
  }
};



module.exports = {
  sendWhatsAppMessage,
  createAutoTask,
  notifyUser
};
