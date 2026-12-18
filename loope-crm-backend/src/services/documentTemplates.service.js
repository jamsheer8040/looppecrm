// Document types the CRM can produce, the templates available for each, and company/user template preferences.
// To add a template: register its renderer here and add its card details.
// Company defaults live in settings (DOCUMENT_TEMPLATES); per-user styles live in USER_DOC_TEMPLATES:<userId>.
const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();
const KEY = 'DOCUMENT_TEMPLATES';
const userKey = userId => `USER_DOC_TEMPLATES:${userId}`;
const fail = (message, statusCode = 400) => { throw { statusCode, message }; };

const DOCUMENT_TYPES = [
  {
    id: 'quotation',
    name: 'Quotation',
    description: 'Customer quotations downloaded from a quote.',
    templates: [
      { id: 'standard', name: 'Standard', description: 'Looppe A4 layout: logo header, item table with VAT, amount in words, terms, bank details and customer acceptance.' },
      { id: 'classic', name: 'Classic', description: 'Formal bordered A4 layout: double-ruled header, navy table grid, boxed totals, terms and signature block.' },
      { id: 'regular', name: 'Regular', description: 'Looppe letter-style A4 layout: bordered recipient/quote box, teal-header SKU table with VAT summary, cancellation policy and sign-off.' }
    ]
  },
  {
    id: 'purchase_order',
    name: 'Purchase Order',
    description: 'Supplier purchase orders downloaded or emailed from Purchases.',
    templates: [
      { id: 'standard', name: 'Standard', description: 'Looppe A4 layout: logo header, supplier block, item table with VAT, amount in words and delivery notes.' }
    ]
  },
  {
    id: 'amc_contract',
    name: 'AMC Contract',
    description: 'Annual maintenance contract for the customer to sign.',
    templates: [
      { id: 'standard', name: 'Standard', description: 'Looppe A4 layout: entitlement, covered equipment, preventive visit schedule, terms and signatures.' }
    ]
  },
  {
    id: 'amc_statement',
    name: 'AMC Utilisation Statement',
    description: 'Calls allowed, used and remaining, with attended calls and visits.',
    templates: [
      { id: 'standard', name: 'Standard', description: 'Looppe A4 layout: usage tiles and a list of attended calls and visits.' }
    ]
  },
  {
    id: 'service_report',
    name: 'Service Report',
    description: 'Job report for an engineer visit, with work done, parts, photos and the customer signature.',
    templates: [
      { id: 'standard', name: 'Standard', description: 'Looppe A4 layout: job details, work done, parts, up to six photos and customer sign-off.' }
    ]
  }
];

// Renderers, loaded lazily so this list can be read without the PDF libraries.
const RENDERERS = {
  quotation: {
    standard: () => require('../utils/quotePdf').quotePdf,
    classic: () => require('../utils/quotePdf').classicQuotePdf,
    regular: () => require('../utils/quotePdf').regularQuotePdf
  },
  purchase_order: { standard: () => require('../utils/purchasePdf') },
  amc_contract: { standard: () => require('../utils/amcPdf').contractPdf },
  amc_statement: { standard: () => require('../utils/amcPdf').statementPdf },
  service_report: { standard: () => require('../utils/servicePdf').serviceReportPdf }
};

async function readJsonMap(key) {
  const row = await prisma.settings.findUnique({ where: { key } });
  try { return row ? JSON.parse(row.value) || {} : {}; } catch { return {}; }
}

function assertValidTemplate(typeId, templateId) {
  const type = DOCUMENT_TYPES.find(t => t.id === typeId);
  if (!type) fail('Unknown document type', 404);
  if (!type.templates.some(t => t.id === templateId)) fail('Unknown template for this document');
  return type;
}

async function listDocumentTypes(userId = null) {
  const [companySaved, userSaved] = await Promise.all([
    readJsonMap(KEY),
    userId ? readJsonMap(userKey(userId)) : Promise.resolve({})
  ]);
  return DOCUMENT_TYPES.map(type => {
    const defaultTemplate = type.templates.some(t => t.id === companySaved[type.id]) ? companySaved[type.id] : type.templates[0].id;
    const userTemplate = type.templates.some(t => t.id === userSaved[type.id]) ? userSaved[type.id] : defaultTemplate;
    return { ...type, defaultTemplate, userTemplate };
  });
}

async function setDefaultTemplate(typeId, templateId) {
  assertValidTemplate(typeId, templateId);
  const saved = await readJsonMap(KEY);
  saved[typeId] = templateId;
  await prisma.settings.upsert({ where: { key: KEY }, create: { key: KEY, value: JSON.stringify(saved) }, update: { value: JSON.stringify(saved) } });
  return listDocumentTypes();
}

async function setUserTemplate(userId, typeId, templateId) {
  if (!userId) fail('Authentication required', 401);
  assertValidTemplate(typeId, templateId);
  const key = userKey(userId);
  const saved = await readJsonMap(key);
  saved[typeId] = templateId;
  await prisma.settings.upsert({ where: { key }, create: { key, value: JSON.stringify(saved) }, update: { value: JSON.stringify(saved) } });
  return listDocumentTypes(userId);
}

// Returns the renderer for a document; explicit template wins, then the user's saved style, then company default.
async function resolveRenderer(typeId, templateId, userId = null) {
  const types = await listDocumentTypes(userId);
  const type = types.find(t => t.id === typeId);
  if (!type) fail('Unknown document type', 404);
  const chosen = templateId || type.userTemplate || type.defaultTemplate;
  const load = RENDERERS[typeId]?.[chosen];
  if (!load || !type.templates.some(t => t.id === chosen)) fail('Unknown template for this document');
  return { templateId: chosen, render: load() };
}

module.exports = { DOCUMENT_TYPES, listDocumentTypes, setDefaultTemplate, setUserTemplate, resolveRenderer };
