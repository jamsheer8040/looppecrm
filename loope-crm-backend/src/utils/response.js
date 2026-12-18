/**
 * Success response helper
 */
const success = (res, data, message = 'Success', statusCode = 200) => {
  // Handle BigInt and Decimal serialization issues
  const cleanData = JSON.parse(JSON.stringify(data, (key, value) =>
    typeof value === 'bigint' ? value.toString() : value
  ));

  return res.status(statusCode).json({
    success: true,
    message,
    data: cleanData
  });
};

/**
 * Error response helper
 */
const error = (res, message = 'Error', statusCode = 500, errors = null) => {
  return res.status(statusCode).json({
    success: false,
    message,
    errors
  });
};

module.exports = {
  success,
  error
};
