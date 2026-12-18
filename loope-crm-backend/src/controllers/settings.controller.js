const settingsService = require('../services/settings.service');
const { success, error } = require('../utils/response');

/**
 * Get WhatsApp Status
 */
const getWhatsAppStatus = async (req, res, next) => {
  try {
    const status = await settingsService.getWhatsAppStatus();
    return success(res, status);
  } catch (err) {
    next(err);
  }
};

/**
 * Save Credentials
 */
const saveCredentials = async (req, res, next) => {
  try {
    const result = await settingsService.saveWhatsAppCredentials(req.body);
    return success(res, result);
  } catch (err) {
    next(err);
  }
};

/**
 * Save Templates
 */
const saveTemplates = async (req, res, next) => {
  try {
    const result = await settingsService.saveWhatsAppTemplates(req.body);
    return success(res, result);
  } catch (err) {
    next(err);
  }
};

/**
 * Test Connection
 */
const testConnection = async (req, res, next) => {
  try {
    const result = await settingsService.testWhatsAppConnection();
    return success(res, result);
  } catch (err) {
    next(err);
  }
};

/**
 * Get Webhook Log
 */
const getWebhookLog = async (req, res, next) => {
  try {
    const log = await settingsService.getWebhookLog();
    return success(res, log);
  } catch (err) {
    next(err);
  }
};

/**
 * Disconnect WhatsApp
 */
const disconnectWhatsApp = async (req, res, next) => {
  try {
    const result = await settingsService.disconnectWhatsApp();
    return success(res, result);
  } catch (err) {
    next(err);
  }
};

/**
 * Get Currencies
 */
const getCurrencies = async (req, res, next) => {
  try {
    const currencies = await settingsService.getCurrencies();
    return success(res, currencies);
  } catch (err) {
    next(err);
  }
};

/**
 * Save Currencies
 */
const saveCurrencies = async (req, res, next) => {
  try {
    const result = await settingsService.saveCurrencies(req.body.currencies);
    return success(res, result);
  } catch (err) {
    next(err);
  }
};

/**
 * Get Lead Configuration
 */
const getLeadConfig = async (req, res, next) => {
  try {
    const config = await settingsService.getLeadConfig();
    return success(res, config);
  } catch (err) {
    next(err);
  }
};

/**
 * Save Lead Configuration
 */
const saveLeadConfig = async (req, res, next) => {
  try {
    const result = await settingsService.saveLeadConfig(req.body);
    return success(res, result);
  } catch (err) {
    next(err);
  }
};

/**
 * Get Execution Configuration
 */
const getExecutionConfig = async (req, res, next) => {
  try {
    const config = await settingsService.getExecutionConfig();
    return success(res, config);
  } catch (err) {
    next(err);
  }
};

/**
 * Save Execution Configuration
 */
const saveExecutionConfig = async (req, res, next) => {
  try {
    const result = await settingsService.saveExecutionConfig(req.body);
    return success(res, result);
  } catch (err) {
    next(err);
  }
};

module.exports = {
  getWhatsAppStatus,
  saveCredentials,
  saveTemplates,
  testConnection,
  getWebhookLog,
  disconnectWhatsApp,
  getCurrencies,
  saveCurrencies,
  getLeadConfig,
  saveLeadConfig,
  getExecutionConfig,
  saveExecutionConfig
};

