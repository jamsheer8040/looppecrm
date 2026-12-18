// Per-user Create/Edit Quote table column configuration (visibility and order).
// Stored per user in settings (USER_QUOTE_BUILDER_COLUMNS:<userId>).
// Customer previews and PDFs are governed strictly by document templates and are independent of these editor columns.
const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();
const userKey = userId => `USER_QUOTE_BUILDER_COLUMNS:${userId}`;
const fail = (message, statusCode = 400) => { throw { statusCode, message }; };

const DEFAULT_COLUMNS = [
  { key: 'index', label: '#', description: 'Row number', required: false, visible: true },
  { key: 'product', label: 'Product / Service', description: 'Item or service name (required to save)', required: true, visible: true },
  { key: 'desc', label: 'Description', description: 'Optional line item details', required: false, visible: true },
  { key: 'qty', label: 'Qty', description: 'Item quantity', required: false, visible: true },
  { key: 'unitCost', label: 'Unit Cost', description: 'Internal cost price', required: false, visible: true },
  { key: 'unitPrice', label: 'Unit Price', description: 'Customer unit price', required: false, visible: true },
  { key: 'disc', label: 'Disc%', description: 'Line discount percentage', required: false, visible: true },
  { key: 'total', label: 'Total', description: 'Calculated line total', required: false, visible: true },
  { key: 'margin', label: 'Margin', description: 'Internal profit margin %', required: false, visible: true }
];

const COLUMN_MAP = new Map(DEFAULT_COLUMNS.map(col => [col.key, col]));

function normalizeColumns(rawColumns) {
  const result = [];
  const seen = new Set();

  if (Array.isArray(rawColumns)) {
    for (const entry of rawColumns) {
      const key = typeof entry === 'string' ? entry : entry?.key;
      const def = COLUMN_MAP.get(key);
      if (!def || seen.has(key)) continue;
      seen.add(key);
      const visible = def.required ? true : (typeof entry === 'object' && entry !== null && 'visible' in entry ? Boolean(entry.visible) : true);
      result.push({ ...def, visible });
    }
  }

  for (const def of DEFAULT_COLUMNS) {
    if (!seen.has(def.key)) {
      result.push({ ...def });
    }
  }

  return result;
}

async function getUserSettings(userId) {
  if (!userId) fail('Authentication required', 401);
  const row = await prisma.settings.findUnique({ where: { key: userKey(userId) } });
  let parsed = null;
  if (row?.value) {
    try { parsed = JSON.parse(row.value); } catch { parsed = null; }
  }
  return {
    columns: normalizeColumns(parsed?.columns)
  };
}

async function saveUserSettings(userId, input) {
  if (!userId) fail('Authentication required', 401);
  if (!input || !Array.isArray(input.columns) || input.columns.length === 0) {
    fail('columns array is required');
  }
  const normalized = normalizeColumns(input.columns);
  const stored = {
    columns: normalized.map(c => ({ key: c.key, visible: c.visible }))
  };
  const key = userKey(userId);
  await prisma.settings.upsert({
    where: { key },
    create: { key, value: JSON.stringify(stored) },
    update: { value: JSON.stringify(stored) }
  });
  return { columns: normalized };
}

module.exports = {
  DEFAULT_COLUMNS,
  normalizeColumns,
  getUserSettings,
  saveUserSettings
};
