// Company-wide Payment Terms master list, stored in settings (PAYMENT_TERMS).
const { createStringMaster } = require('./listMaster.service');

module.exports = createStringMaster({
  key: 'PAYMENT_TERMS',
  label: 'Payment term',
  maxLength: 120
});
