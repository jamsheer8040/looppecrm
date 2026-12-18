const quoteService = require('../services/quote.service');
const { success, error } = require('../utils/response');

/**
 * Get All Quotes
 */
const getQuotes = async (req, res, next) => {
  try {
    const result = await quoteService.getQuotes(req.query, req.user, req);
    return res.status(200).json({
      success: true,
      message: 'Quotes retrieved successfully',
      data: result.quotes,
      pagination: result.pagination
    });
  } catch (err) {
    next(err);
  }
};


/**
 * Get Quote by ID
 */
const getQuoteById = async (req, res, next) => {
  try {
    const quote = await quoteService.getQuoteById(req.params.id, req.user);
    return success(res, quote);
  } catch (err) {
    if (err.message === 'Quote not found') return error(res, err.message, 404);
    if (err.message === 'Unauthorized access to this quote') return error(res, err.message, 403);
    next(err);
  }
};

/**
 * Create Quote
 */
const createQuote = async (req, res, next) => {
  try {
    const quote = await quoteService.createQuote(req.params.dealId, req.user, req.body);
    return success(res, quote, 'Quote created successfully', 201);
  } catch (err) {
    next(err);
  }
};

/**
 * Update Quote
 */
const updateQuote = async (req, res, next) => {
  try {
    const quote = await quoteService.updateQuote(req.params.id, req.body, req.user);
    return success(res, quote, 'Quote updated successfully');
  } catch (err) {
    if (err.message === 'Only DRAFT quotes can be edited') {
      return error(res, err.message, 403);
    }
    next(err);
  }
};

/**
 * Approve Quote
 */
const approveQuote = async (req, res, next) => {
  try {
    const quote = await quoteService.approveQuote(req.params.id, req.user.id, req.user);
    return success(res, quote, 'Quote approved');
  } catch (err) {
    console.error(`[Quote Controller] Approval failed for quote ${req.params.id}:`, err);
    next(err);
  }
};

/**
 * Reject Quote
 */
const rejectQuote = async (req, res, next) => {
  try {
    const { reason } = req.body;
    const quote = await quoteService.rejectQuote(req.params.id, req.user.id, reason, req.user);
    return success(res, quote, 'Quote rejected');
  } catch (err) {
    next(err);
  }
};

/**
 * Accept Quote
 */
const acceptQuote = async (req, res, next) => {
  try {
    const quote = await quoteService.acceptQuote(req.params.id, req.user);
    return success(res, quote, 'Quote accepted by customer');
  } catch (err) {
    next(err);
  }
};

/**
 * Convert to Order
 */
const convertToOrder = async (req, res, next) => {
  try {
    const order = await quoteService.convertToOrder(req.params.id, req.user);
    return success(res, order, 'Quote converted to Sales Order successfully', 201);
  } catch (err) {
    if (err.message.includes('must be ACCEPTED')) {
      return error(res, err.message, 400);
    }
    next(err);
  }
};

/**
 * Mark a quotation Sent after staff shared it
 */
const markQuoteSent = async (req, res, next) => {
  try {
    const quote = await quoteService.markQuoteSent(req.params.id, req.body, req.user);
    return success(res, quote, 'Quotation marked as Sent');
  } catch (err) {
    next(err);
  }
};

/**
 * Reorder Sections
 */
const reorderSections = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { orderedSectionIds } = req.body;
    if (!Array.isArray(orderedSectionIds)) return error(res, 'orderedSectionIds must be an array', 400);
    const quote = await quoteService.reorderSections(id, orderedSectionIds, req.user);
    return success(res, quote, 'Sections reordered');
  } catch (err) {
    if (err.statusCode) {
      return error(res, err.message, err.statusCode);
    }
    next(err);
  }
};

/**
 * Delete Quote
 */
const deleteQuote = async (req, res, next) => {
  try {
    await quoteService.deleteQuote(req.params.id, req.user);
    return success(res, null, 'Quote deleted successfully');
  } catch (err) {
    if (err.message === 'Quote not found') return error(res, err.message, 404);
    if (err.message.includes('Only DRAFT or REJECTED')) return error(res, err.message, 403);
    next(err);
  }
};

/**
 * Recall Quote (Back to DRAFT)
 */
const recallQuote = async (req, res, next) => {
  try {
    const quote = await quoteService.recallQuote(req.params.id, req.user);
    return success(res, quote, 'Quote recalled to Draft status');
  } catch (err) {
    if (err.message.includes('converted to an order')) return error(res, err.message, 400);
    next(err);
  }
};

module.exports = {
  getQuotes,
  getQuoteById,
  createQuote,
  updateQuote,
  approveQuote,
  rejectQuote,
  acceptQuote,
  convertToOrder,
  markQuoteSent,
  reorderSections,
  deleteQuote,
  recallQuote
};
