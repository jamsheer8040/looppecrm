const customerService = require('../services/customer.service');
const { success, error } = require('../utils/response');

/**
 * Get Customers
 */
const getCustomers = async (req, res, next) => {
  try {
    const result = await customerService.getCustomers(req.query, req.user, req);
    return res.status(200).json({
      success: true,
      data: result.customers,
      pagination: result.pagination
    });
  } catch (err) {
    next(err);
  }
};



/**
 * Get Customer Details
 */
const getCustomerById = async (req, res, next) => {
  try {
    const customer = await customerService.getCustomerById(req.params.id, req.user);
    return success(res, customer);
  } catch (err) {
    if (err.message === 'Customer not found') return error(res, err.message, 404);
    if (err.message === 'Unauthorized access to this customer') return error(res, err.message, 403);
    next(err);
  }
};

/**
 * Update Customer
 */
const updateCustomer = async (req, res, next) => {
  try {
    const customer = await customerService.updateCustomer(req.params.id, req.body, req.user);
    return success(res, customer, 'Customer updated successfully');
  } catch (err) {
    next(err);
  }
};

/**
 * Delete Customer
 */
const deleteCustomer = async (req, res, next) => {
  try {
    const result = await customerService.deleteCustomer(req.params.id, req.user);
    return success(res, result, 'Customer deleted successfully');
  } catch (err) {
    if (err.message === 'Only Admin and Super Admin can delete customers') return error(res, err.message, 403);
    next(err);
  }
};

/**
 * Create Customer
 */
const createCustomer = async (req, res, next) => {
  try {
    const customer = await customerService.createCustomer(req.body, req.user);
    return success(res, customer, 'Customer created successfully', 201);
  } catch (err) {
    next(err);
  }
};

/**
 * Get Customer Statement
 */
const getCustomerStatement = async (req, res, next) => {
  try {
    const statement = await customerService.getCustomerStatement(req.params.id, req.query, req.user);
    return success(res, statement);
  } catch (err) {
    next(err);
  }
};

/**
 * Get Customer Product Abstract
 */
const getCustomerProductAbstract = async (req, res, next) => {
  try {
    const abstractData = await customerService.getCustomerProductAbstract(req.params.id, req.query.productId, req.user);
    return success(res, abstractData);
  } catch (err) {
    next(err);
  }
};

/**
 * Create Customer Document
 */
const createCustomerDocument = async (req, res, next) => {
  try {
    const doc = await customerService.createCustomerDocument(req.params.id, req.body, req.user);
    return success(res, doc, 'Document uploaded successfully', 201);
  } catch (err) {
    next(err);
  }
};

/**
 * Delete Customer Document
 */
const deleteCustomerDocument = async (req, res, next) => {
  try {
    const result = await customerService.deleteCustomerDocument(req.params.docId, req.user);
    return success(res, result);
  } catch (err) {
    next(err);
  }
};

/**
 * Send Document Expiry Alert Email
 */
const sendDocumentExpiryAlert = async (req, res, next) => {
  try {
    const result = await customerService.sendDocumentExpiryAlert(req.params.docId, req.user);
    return success(res, result);
  } catch (err) {
    next(err);
  }
};

module.exports = {
  createCustomer,
  getCustomers,
  getCustomerById,
  updateCustomer,
  getCustomerStatement,
  getCustomerProductAbstract,
  createCustomerDocument,
  deleteCustomerDocument,
  sendDocumentExpiryAlert,
  deleteCustomer
};

