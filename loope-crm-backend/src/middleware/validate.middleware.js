const { validationResult } = require('express-validator');
const { error } = require('../utils/response');

/**
 * Middleware to handle express-validator errors
 */
const validate = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return error(res, 'Validation Error', 400, errors.array());
  }
  next();
};

module.exports = validate;
