const orderService = require('../services/order.service');
const { success, error } = require('../utils/response');

/**
 * List Orders
 */
const getOrders = async (req, res, next) => {
  try {
    const result = await orderService.getOrders(req.query, req.user, req);
    return res.status(200).json({
      success: true,
      message: 'Orders retrieved successfully',
      data: result.orders,
      pagination: result.pagination
    });
  } catch (err) {
    next(err);
  }
};


/**
 * Get Order Details
 */
const getOrderById = async (req, res, next) => {
  try {
    const order = await orderService.getOrderById(req.params.id, req.user);
    return success(res, order);
  } catch (err) {
    if (err.message === 'Order not found') return error(res, err.message, 404);
    if (err.message === 'Unauthorized access to this order') return error(res, err.message, 403);
    next(err);
  }
};

/**
 * Update Status
 */
const updateStatus = async (req, res, next) => {
  try {
    const { status } = req.body;
    const order = await orderService.updateOrderStatus(req.params.id, status, req.user);
    return success(res, order, 'Order status updated');
  } catch (err) {
    if (err.message.includes('Invalid status transition')) return error(res, err.message, 400);
    next(err);
  }
};

/**
 * Get Summary
 */
const getSummary = async (req, res, next) => {
  try {
    const summary = await orderService.getOrderSummary(req.user);
    return success(res, summary);
  } catch (err) {
    next(err);
  }
};

module.exports = {
  getOrders,
  getOrderById,
  updateStatus,
  getSummary
};
