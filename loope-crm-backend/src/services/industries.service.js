// Company-wide Industry master list, stored in settings (INDUSTRIES).
const { createStringMaster } = require('./listMaster.service');

module.exports = createStringMaster({
  key: 'INDUSTRIES',
  label: 'Industry',
  maxLength: 150,
  defaults: [
    'Technology',
    'Healthcare',
    'Logistics',
    'Construction',
    'Hospitality',
    'Retail',
    'Manufacturing',
    'Finance',
    'Education'
  ]
});
