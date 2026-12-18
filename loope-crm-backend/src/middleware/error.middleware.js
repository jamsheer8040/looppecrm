const { error } = require('../utils/response');
const config = require('../config');

/**
 * Global Error Handler Middleware
 */
const errorHandler = (err, req, res, next) => {
  console.error('[Error Handler]:', err);
  
  // Log to file for deep debugging
  try {
    const fs = require('fs');
    const logEntry = `\n[${new Date().toISOString()}] ${req.method} ${req.url}\n${err.stack || err}\n`;
    fs.appendFileSync('error_log.txt', logEntry);
  } catch (e) {
    console.error('Failed to write to error log file:', e);
  }

  const statusCode = err.statusCode || 500;
  const message = err.message || 'Internal Server Error';
  
  // Do not expose stack trace in production
  const errors = config.nodeEnv === 'production' ? null : {
    stack: err.stack,
    details: err.details || null
  };

  // A short code (e.g. ALLOWANCE_USED) lets the app react to a specific business rule. Database codes are not exposed.
  if (typeof err.code === 'string' && /^[A-Z][A-Z_]{2,40}$/.test(err.code) && statusCode < 500) {
    return res.status(statusCode).json({ success: false, message, errors, code: err.code });
  }
  return error(res, message, statusCode, errors);
};

module.exports = errorHandler;
