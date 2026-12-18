const { normalizeLeadPhone } = require('./leadPhone');
const fields = new Set(['company', 'subject', 'urgency', 'firstName', 'lastName', 'phone', 'email', 'industry', 'country', 'city', 'brandId', 'brandName', 'source', 'status', 'notes', 'assignedToId', 'branchId', 'score', 'nextFollowUpDate', 'closureReason', 'expectedRevision', 'linkedCustomerId', 'parentLeadId']);
const textLimits = { company: 150, subject: 150, firstName: 150, lastName: 150, email: 100, industry: 150, country: 100, city: 150, source: 80, notes: 20000, brandId: 191, brandName: 150, assignedToId: 191, branchId: 191, linkedCustomerId: 191, parentLeadId: 191 };
const URGENCIES = ['LOW', 'NORMAL', 'HIGH', 'URGENT'];
const { statuses } = require('./leadLifecycle');
const invalid = message => { throw { statusCode: 400, message }; };

function leadFields(input, creating = false) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) invalid('Invalid lead payload');
  const output = {};
  for (const [key, value] of Object.entries(input)) {
    if (!fields.has(key)) invalid(`Unsupported lead field: ${key}`);
    if (key === 'score') continue; // Older forms submit the displayed score; the server calculates it.
    if (key === 'expectedRevision') {
      if (!Number.isSafeInteger(value) || value < 0) invalid('Invalid lead revision');
      output[key] = value;
      continue;
    }
    if (value !== null && typeof value !== 'string') invalid(`Invalid lead field: ${key}`);
    output[key] = typeof value === 'string' ? value.trim() : value;
    if (textLimits[key] && output[key]?.length > textLimits[key]) invalid(`${key} is too long`);
  }
  if ((creating || output.company !== undefined) && !output.company) invalid('Lead name is required');
  if (output.subject === '') output.subject = null;
  if (output.linkedCustomerId === '') output.linkedCustomerId = null;
  if (output.parentLeadId === '') output.parentLeadId = null;
  if (output.urgency !== undefined) {
    if (output.urgency === null || output.urgency === '') output.urgency = 'NORMAL';
    else {
      output.urgency = output.urgency.toUpperCase();
      if (!URGENCIES.includes(output.urgency)) invalid('Invalid urgency level');
    }
  }
  if (creating || output.phone !== undefined) {
    output.phone = normalizeLeadPhone(output.phone);
    output.normalizedPhone = output.phone;
  }
  if (output.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(output.email)) invalid('Enter a valid email address');
  if (output.status !== undefined && !statuses.includes(output.status)) invalid('Invalid lead status');
  if (creating && output.status !== undefined && ['LOST', 'ARCHIVED'].includes(output.status)) {
    invalid('Initial lead status cannot be Lost or Archived');
  }
  if (output.source !== undefined && !output.source) invalid('Invalid lead source');
  return output;
}

function validateLeadTransition(from, to) {
  if (!statuses.includes(to)) invalid('Invalid lead status');
  // Active leads may move backwards; closure/reopening and scheduling are validated atomically.
}

module.exports = { leadFields, validateLeadTransition };
