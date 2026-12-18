const { MODULE_DEFINITIONS } = require('../constants/permissions.constants');
const definitions = new Map(MODULE_DEFINITIONS.flatMap(group => group.modules.map(mod => [mod.key, mod])));
const invalid = () => { throw { message: 'Invalid permission matrix', statusCode: 400 }; };

function normalizePermissions(input) {
  let value = input;
  if (typeof value === 'string') {
    try { value = JSON.parse(value); } catch { invalid(); }
  }
  if (value === null || value === undefined) return {};
  if (typeof value !== 'object' || Array.isArray(value)) invalid();
  const normalized = {};
  for (const [moduleKey, actions] of Object.entries(value)) {
    const definition = definitions.get(moduleKey);
    if (!definition || !actions || typeof actions !== 'object' || Array.isArray(actions)) invalid();
    normalized[moduleKey] = {};
    const keys = new Set(definition.actions.map(action => action.key));
    for (const [key, permission] of Object.entries(actions)) {
      if (key === 'scope' && definition.hasScope) {
        if (!['OWN', 'ALL'].includes(permission)) invalid();
      } else if (!keys.has(key) || typeof permission !== 'boolean') invalid();
      normalized[moduleKey][key] = permission;
    }
  }
  return normalized;
}

function mergePermissions(base, overrides) {
  const result = normalizePermissions(base);
  for (const [key, actions] of Object.entries(normalizePermissions(overrides))) {
    result[key] = { ...result[key], ...actions };
  }
  return result;
}

function assertPermissionGrant(next, actor, previous = {}) {
  for (const [moduleKey, actions] of Object.entries(next)) {
    for (const [key, value] of Object.entries(actions)) {
      const before = previous[moduleKey]?.[key];
      const ceiling = actor[moduleKey]?.[key];
      if ((value === true && before !== true && ceiling !== true) || (key === 'scope' && value === 'ALL' && before !== 'ALL' && ceiling !== 'ALL')) {
        throw { message: 'Cannot grant privileges you do not hold', statusCode: 403 };
      }
    }
  }
}

module.exports = { normalizePermissions, mergePermissions, assertPermissionGrant };
