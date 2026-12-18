// Company-wide Lead Sources master list, stored in settings (LEAD_SOURCES).
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const KEY = 'LEAD_SOURCES';
const fail = (message, statusCode = 400) => { throw { statusCode, message }; };

const DEFAULT_SOURCES = [
  { value: 'MANUAL', label: 'Manual Entry' },
  { value: 'WHATSAPP', label: 'WhatsApp' },
  { value: 'IMPORT', label: 'External Import' },
  { value: 'WEB', label: 'Web Form' }
];

function normalizeItems(parsed) {
  if (!Array.isArray(parsed)) return [...DEFAULT_SOURCES];
  return parsed
    .map(item => {
      if (typeof item === 'string') {
        const s = item.trim();
        return s ? { value: s, label: s } : null;
      }
      const value = typeof item?.value === 'string' ? item.value.trim() : '';
      const label = typeof item?.label === 'string' ? item.label.trim() : value;
      return value && label ? { value, label } : null;
    })
    .filter(Boolean);
}

async function list() {
  const row = await prisma.settings.findUnique({ where: { key: KEY } });
  if (!row) return DEFAULT_SOURCES.map(x => ({ ...x }));
  try {
    return normalizeItems(JSON.parse(row.value));
  } catch {
    return DEFAULT_SOURCES.map(x => ({ ...x }));
  }
}

async function save(items) {
  await prisma.settings.upsert({
    where: { key: KEY },
    create: { key: KEY, value: JSON.stringify(items) },
    update: { value: JSON.stringify(items) }
  });
  return items;
}

function cleanText(input, fieldName = 'Lead source') {
  const clean = typeof input === 'string' ? input.trim() : '';
  if (!clean || clean.length > 80) fail(`${fieldName} must be 1 to 80 characters`);
  return clean;
}

async function add(payload) {
  const rawLabel = typeof payload === 'string' ? payload : (payload?.label ?? payload?.name);
  const label = cleanText(rawLabel, 'Lead source');
  const rawValue = typeof payload === 'object' && payload?.value ? payload.value : label;
  const value = cleanText(rawValue, 'Lead source value');
  const items = await list();
  if (!items.some(x => x.value.toLowerCase() === value.toLowerCase() || x.label.toLowerCase() === label.toLowerCase())) {
    items.push({ value, label });
    await save(items);
  }
  return items;
}

async function rename(targetValueOrLabel, newLabelInput) {
  const target = cleanText(targetValueOrLabel, 'Lead source');
  const nextLabel = cleanText(newLabelInput, 'Lead source');
  const items = await list();
  const idx = items.findIndex(x => x.value.toLowerCase() === target.toLowerCase() || x.label.toLowerCase() === target.toLowerCase());
  if (idx === -1) fail('Lead source not found', 404);
  if (items.some((x, i) => i !== idx && x.label.toLowerCase() === nextLabel.toLowerCase())) {
    fail('Lead source already exists', 409);
  }
  items[idx] = { ...items[idx], label: nextLabel };
  return save(items);
}

async function remove(valueOrLabel) {
  const target = typeof valueOrLabel === 'string' ? valueOrLabel.trim().toLowerCase() : '';
  const items = (await list()).filter(
    x => x.value.toLowerCase() !== target && x.label.toLowerCase() !== target
  );
  return save(items);
}

module.exports = { list, add, rename, remove, DEFAULT_SOURCES };
