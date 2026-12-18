const leadService = require('../services/lead.service');
const { success, error } = require('../utils/response');

/**
 * Get All Leads
 */
const getLeads = async (req, res, next) => {
  try {
    const result = await leadService.getLeads(req.query, req.user, req);
    return success(res, result.leads, 'Leads retrieved', 200);
  } catch (err) {
    next(err);
  }
};

/**
 * Enhanced Success for Pagination
 */
const paginatedSuccess = (res, result, message) => {
  return res.status(200).json({
    success: true,
    message,
    data: result.leads,
    pagination: result.pagination
  });
};

const listLeads = async (req, res, next) => {
  try {
    const result = await leadService.getLeads(req.query, req.user, req);
    return paginatedSuccess(res, result, 'Leads retrieved successfully');
  } catch (err) {
    next(err);
  }
};

const findMatches = async (req, res, next) => {
  try {
    const matches = await leadService.findAccountMatches(req.query, req.user, req);
    return success(res, matches, 'Matching accounts retrieved');
  } catch (err) {
    next(err);
  }
};


/**
 * Create Lead
 */
const createLead = async (req, res, next) => {
  try {
    const lead = await leadService.createLead(req.body, req.user);
    return success(res, lead, 'Lead created successfully', 201);
  } catch (err) {
    next(err);
  }
};

/**
 * Get Lead Details
 */
const getLeadById = async (req, res, next) => {
  try {
    const lead = await leadService.getLeadById(req.params.id, req.user);
    return success(res, lead);
  } catch (err) {
    if (err.message === 'Lead not found') return error(res, err.message, 404);
    if (err.message === 'Unauthorized access to this lead') return error(res, err.message, 403);
    next(err);
  }
};

/**
 * Update Lead
 */
const updateLead = async (req, res, next) => {
  try {
    const lead = await leadService.updateLead(req.params.id, req.body, req.user);
    return success(res, lead, 'Lead updated successfully');
  } catch (err) {
    if (err.message === 'Lead not found') return error(res, err.message, 404);
    next(err);
  }
};

/**
 * Change Status
 */
const changeStatus = async (req, res, next) => {
  try {
    const lead = await leadService.changeLeadStatus(req.params.id, req.body.status, req.user, req.body);
    return success(res, lead, 'Status updated successfully');
  } catch (err) {
    if (err.message.includes('Invalid status transition') || err.message === 'Lead not found') {
      return error(res, err.message, 400);
    }
    next(err);
  }
};

/**
 * Delete Lead
 */
const deleteLead = async (req, res, next) => {
  try {
    await leadService.deleteLead(req.params.id, req.user);
    return success(res, null, 'Lead deleted successfully');
  } catch (err) {
    next(err);
  }
};

module.exports = {
  findMatches,
  completeFollowUp: async (req, res, next) => {
    try {
      const input = req.is('multipart/form-data') ? JSON.parse(req.body.payload || '{}') : req.body;
      return success(res, await leadService.completeFollowUp(req.params.id, input, req.user, req.file), 'Follow-up recorded', 201);
    }
    catch (err) { next(err instanceof SyntaxError ? { statusCode: 400, message: 'Invalid follow-up payload' } : err); }
  },
  downloadFollowUp: async (req, res, next) => {
    try {
      const file = await leadService.getFollowUpAttachment(req.params.id, req.params.contactId, req.user);
      res.set({ 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
      // Private local storage is deliberately inside .local; allow that directory only
      // after resolving this generated filename and checking the parent lead above.
      res.download(file.path, file.name, { dotfiles: 'allow' }, err => { if (err && !res.headersSent) next({ statusCode: err.code === 'ENOENT' || err.status === 404 ? 404 : 500, message: 'Attachment unavailable' }); });
    } catch (err) { next(err); }
  },
  listLeads,
  createLead,
  getLeadById,
  updateLead,
  changeStatus,
  deleteLead
};
