const { PrismaClient } = require('@prisma/client');
const axios = require('axios');
const prisma = new PrismaClient();

/**
 * Get WhatsApp Configuration Status
 */
const getWhatsAppStatus = async () => {
  const settings = await prisma.settings.findMany({
    where: {
      key: {
        in: ['WHATSAPP_PHONE_NUMBER_ID', 'WHATSAPP_WABA_ID', 'WHATSAPP_TOKEN', 'WHATSAPP_VERIFY_TOKEN']
      }
    }
  });

  const config = {};
  settings.forEach(s => {
    config[s.key] = s.value;
  });

  const isConfigured = config.WHATSAPP_PHONE_NUMBER_ID && config.WHATSAPP_TOKEN;
  
  // Try a quick status check if configured
  let connected = false;
  let phoneNumber = null;
  let wabaId = config.WHATSAPP_WABA_ID || null;

  if (isConfigured) {
    try {
      const response = await axios.get(`https://graph.facebook.com/v19.0/${config.WHATSAPP_PHONE_NUMBER_ID}`, {
        headers: { Authorization: `Bearer ${config.WHATSAPP_TOKEN}` }
      });
      if (response.data) {
        connected = true;
        phoneNumber = response.data.display_phone_number;
      }
    } catch (err) {
      connected = false;
    }
  }

  // Get last webhook timestamp from chatmessage
  const lastWebhook = await prisma.chatmessage.findFirst({
    where: { direction: 'INBOUND' },
    orderBy: { createdAt: 'desc' },
    select: { createdAt: true }
  });

  return {
    connected,
    isConfigured,
    phoneNumber,
    wabaId,
    lastWebhookAt: lastWebhook?.createdAt || null
  };
};

/**
 * Save WhatsApp Credentials
 */
const saveWhatsAppCredentials = async (data) => {
  const { phoneNumberId, wabaId, accessToken, verifyToken, apiVersion } = data;

  const updates = [
    { key: 'WHATSAPP_PHONE_NUMBER_ID', value: phoneNumberId },
    { key: 'WHATSAPP_WABA_ID', value: wabaId },
    { key: 'WHATSAPP_TOKEN', value: accessToken },
    { key: 'WHATSAPP_VERIFY_TOKEN', value: verifyToken },
    { key: 'WHATSAPP_API_VERSION', value: apiVersion || 'v19.0' }
  ];

  const transactions = updates.map(update => 
    prisma.settings.upsert({
      where: { key: update.key },
      update: { value: update.value },
      create: { key: update.key, value: update.value }
    })
  );

  await prisma.$transaction(transactions);
  
  // In a real app, you might want to reload the whatsapp service config here
  return { message: 'Credentials saved successfully' };
};

/**
 * Save Template Mappings
 */
const saveWhatsAppTemplates = async (templates) => {
  await prisma.settings.upsert({
    where: { key: 'WHATSAPP_TEMPLATE_MAPPINGS' },
    update: { value: JSON.stringify(templates) },
    create: { key: 'WHATSAPP_TEMPLATE_MAPPINGS', value: JSON.stringify(templates) }
  });

  return { message: 'Templates saved successfully' };
};

/**
 * Test Connection
 */
const testWhatsAppConnection = async () => {
  const settings = await prisma.settings.findMany({
    where: {
      key: { in: ['WHATSAPP_PHONE_NUMBER_ID', 'WHATSAPP_TOKEN'] }
    }
  });

  const config = {};
  settings.forEach(s => {
    config[s.key] = s.value;
  });

  if (!config.WHATSAPP_PHONE_NUMBER_ID || !config.WHATSAPP_TOKEN) {
    throw new Error('WhatsApp not configured');
  }

  try {
    const start = Date.now();
    const response = await axios.get(`https://graph.facebook.com/v19.0/${config.WHATSAPP_PHONE_NUMBER_ID}`, {
      headers: { Authorization: `Bearer ${config.WHATSAPP_TOKEN}` }
    });
    const responseTime = Date.now() - start;

    return {
      success: true,
      details: {
        phoneNumber: response.data.display_phone_number,
        verifiedName: response.data.verified_name,
        id: response.data.id,
        responseTime: `${responseTime}ms`
      }
    };
  } catch (err) {
    return {
      success: false,
      error: err.response?.data?.error || { message: err.message }
    };
  }
};

/**
 * Get Webhook Log (Last 20 messages)
 */
const getWebhookLog = async () => {
  const messages = await prisma.chatmessage.findMany({
    take: 20,
    orderBy: { createdAt: 'desc' },
    include: {
      chatthread: {
        include: {
          lead: {
            select: { name: true }
          }
        }
      }
    }
  });

  return messages.map(m => ({
    id: m.id,
    time: m.createdAt,
    direction: m.direction,
    phone: m.chatthread.phone,
    leadName: m.chatthread.lead.name,
    type: m.content ? 'text' : 'media',
    messagePreview: m.content || 'Media message',
    status: m.status
  }));
};

/**
 * Disconnect WhatsApp
 */
const disconnectWhatsApp = async () => {
  await prisma.settings.deleteMany({
    where: {
      key: {
        in: [
          'WHATSAPP_PHONE_NUMBER_ID', 
          'WHATSAPP_WABA_ID', 
          'WHATSAPP_TOKEN', 
          'WHATSAPP_VERIFY_TOKEN', 
          'WHATSAPP_API_VERSION',
          'WHATSAPP_TEMPLATE_MAPPINGS'
        ]
      }
    }
  });
  return { message: 'WhatsApp disconnected' };
};

/**
 * Get System Currencies
 */
const getCurrencies = async () => {
  const setting = await prisma.settings.findUnique({
    where: { key: 'SYSTEM_CURRENCIES' }
  });

  if (!setting || !setting.value) {
    // Return a default if none configured
    return [{ code: 'AED', name: 'UAE Dirham', symbol: 'AED', isDefault: true }];
  }

  try {
    return JSON.parse(setting.value);
  } catch (err) {
    return [{ code: 'AED', name: 'UAE Dirham', symbol: 'AED', isDefault: true }];
  }
};

/**
 * Save System Currencies
 */
const saveCurrencies = async (currencies) => {
  await prisma.settings.upsert({
    where: { key: 'SYSTEM_CURRENCIES' },
    update: { value: JSON.stringify(currencies) },
    create: { key: 'SYSTEM_CURRENCIES', value: JSON.stringify(currencies) }
  });

  return { message: 'Currencies saved successfully' };
};

/**
 * Default Lead Configuration
 */
const DEFAULT_LEAD_CONFIG = {
  statusQualified: 30,
  statusContacted: 15,
  statusNew: 0,
  company: 20,
  phone: 15,
  email: 15,
  industry: 10,
  notes: 10,
  country: 10
};

/**
 * Get Lead Configuration
 */
const getLeadConfig = async () => {
  const setting = await prisma.settings.findUnique({
    where: { key: 'LEAD_SCORING_CONFIG' }
  });

  if (!setting || !setting.value) {
    return DEFAULT_LEAD_CONFIG;
  }

  try {
    return { ...DEFAULT_LEAD_CONFIG, ...JSON.parse(setting.value) };
  } catch (err) {
    return DEFAULT_LEAD_CONFIG;
  }
};

/**
 * Save Lead Configuration & Recalculate Scores
 */
const saveLeadConfig = async (config) => {
  const updatedConfig = { ...DEFAULT_LEAD_CONFIG, ...config };
  
  await prisma.settings.upsert({
    where: { key: 'LEAD_SCORING_CONFIG' },
    update: { value: JSON.stringify(updatedConfig) },
    create: { key: 'LEAD_SCORING_CONFIG', value: JSON.stringify(updatedConfig) }
  });

  // Recalculate lead scores for all leads in the database
  const leads = await prisma.lead.findMany();
  for (const l of leads) {
    let s = 0;
    if (l.company && l.company.trim()) s += Number(updatedConfig.company || 0);
    if (l.phone && l.phone.trim()) s += Number(updatedConfig.phone || 0);
    if (l.email && l.email.trim()) s += Number(updatedConfig.email || 0);
    if (l.industry && l.industry.trim()) s += Number(updatedConfig.industry || 0);
    if (l.notes && l.notes.trim().length > 3) s += Number(updatedConfig.notes || 0);
    if (l.country && l.country.trim()) s += Number(updatedConfig.country || 0);

    if (l.status === 'QUALIFIED') s += Number(updatedConfig.statusQualified || 0);
    else if (l.status === 'CONTACTED') s += Number(updatedConfig.statusContacted || 0);
    else if (l.status === 'NEW') s += Number(updatedConfig.statusNew || 0);

    await prisma.lead.update({
      where: { id: l.id },
      data: { score: Math.min(s, 100) }
    });
  }

  return { message: 'Lead configuration saved and scores updated successfully', config: updatedConfig };
};

/**
 * Get Execution Config
 */
const getExecutionConfig = async () => {
  const setting = await prisma.settings.findUnique({
    where: { key: 'AUTO_EXECUTION_SEQUENCE' }
  });

  return {
    autoExecutionSequence: setting ? setting.value === 'true' : true
  };
};

/**
 * Save Execution Config
 */
const saveExecutionConfig = async (payload) => {
  const { autoExecutionSequence } = payload;
  const valueStr = String(Boolean(autoExecutionSequence));

  await prisma.settings.upsert({
    where: { key: 'AUTO_EXECUTION_SEQUENCE' },
    update: { value: valueStr },
    create: { key: 'AUTO_EXECUTION_SEQUENCE', value: valueStr }
  });

  return {
    message: 'Execution configuration saved successfully',
    autoExecutionSequence: Boolean(autoExecutionSequence)
  };
};

module.exports = {
  getWhatsAppStatus,
  saveWhatsAppCredentials,
  saveWhatsAppTemplates,
  testWhatsAppConnection,
  getWebhookLog,
  disconnectWhatsApp,
  getCurrencies,
  saveCurrencies,
  getLeadConfig,
  saveLeadConfig,
  getExecutionConfig,
  saveExecutionConfig
};

