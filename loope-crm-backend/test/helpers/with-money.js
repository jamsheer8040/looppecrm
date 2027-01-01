// Adds the branch and currency tables a fake database needs to work out amounts. By default everything is in AED.
module.exports = function withMoney(db, { branches = [], currencies = null } = {}) {
  db.settings ??= {};
  db.settings.findUnique ??= async () => currencies && { value: JSON.stringify(currencies) };
  db.branch ??= {};
  db.branch.findMany ??= async () => branches;
  return db;
};
