const { normalizePermissions } = require('./permissionMap');
const fields = new Set(['name', 'email', 'password', 'role', 'branchId', 'allowedBranchIds', 'customPermissions', 'isActive', 'avatar', 'phone', 'target', 'homeAddress', 'homeEmail', 'companyName']);
const selfFields = new Set(['name', 'avatar', 'phone', 'homeAddress', 'homeEmail']);

function validateUserFields(input, creating = false) {
  if (!input || typeof input !== 'object' || Array.isArray(input) || Object.keys(input).some(key => !fields.has(key))) {
    throw { message: 'Unsupported user field', statusCode: 400 };
  }
  const data = { ...input };
  for (const [key, value] of Object.entries(data)) {
    if (!['allowedBranchIds', 'customPermissions'].includes(key) && value !== null && typeof value === 'object') {
      throw { message: `Invalid ${key}`, statusCode: 400 };
    }
  }
  for (const key of ['name', 'email']) {
    if ((creating || key in data) && (typeof data[key] !== 'string' || !data[key].trim())) throw { message: `${key} is required`, statusCode: 400 };
  }
  if ('email' in data && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) throw { message: 'Invalid email', statusCode: 400 };
  if ((creating || 'password' in data) && (typeof data.password !== 'string' || data.password.length < 8 || Buffer.byteLength(data.password, 'utf8') > 72)) {
    throw { message: 'Password must have at least 8 characters and at most 72 UTF-8 bytes', statusCode: 400 };
  }
  // Company of an external engineer (subcontractor).
  if ('companyName' in data && data.companyName !== null && (typeof data.companyName !== 'string' || data.companyName.length > 150)) throw { message: 'Company name must be up to 150 characters', statusCode: 400 };
  if ('companyName' in data && typeof data.companyName === 'string') data.companyName = data.companyName.trim() || null;
  if ('isActive' in data && typeof data.isActive !== 'boolean') throw { message: 'isActive must be a boolean', statusCode: 400 };
  if ('customPermissions' in data) data.customPermissions = data.customPermissions === null ? null : normalizePermissions(data.customPermissions);
  return data;
}

module.exports = { validateUserFields, selfFields };
