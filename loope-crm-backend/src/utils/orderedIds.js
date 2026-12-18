const { assertBranchAccess } = require('./branchScope');

function validateOrderedIds(ids) {
  if (!Array.isArray(ids) || ids.some(id => typeof id !== 'string' || !id.trim()) || new Set(ids).size !== ids.length) {
    throw { message: 'Ordered IDs must be an array of unique non-empty strings', statusCode: 400 };
  }
}

function assertBranchReorder(records, ids, user, groupKey = null) {
  if (records.length !== ids.length || records.some(record => !ids.includes(record.id))) {
    throw { message: 'A stage was not found', statusCode: 404 };
  }
  for (const record of records) assertBranchAccess(record, user);
  if (records.some(record => record.branchId !== records[0].branchId || (groupKey && record[groupKey] !== records[0][groupKey]))) {
    throw { message: 'Stages must belong to the same branch and parent', statusCode: 400 };
  }
}

module.exports = { validateOrderedIds, assertBranchReorder };

