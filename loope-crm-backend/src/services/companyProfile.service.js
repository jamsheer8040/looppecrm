// Company profile used on quotations, purchase orders and other documents.
// Stored as one settings row (COMPANY_PROFILE); defaults come from assets/purchase-issuer.json.
const fs = require('node:fs/promises');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { PrismaClient } = require('@prisma/client');
const config = require('../config');
const defaults = require('../../assets/purchase-issuer.json');

const prisma = new PrismaClient();
const KEY = 'COMPANY_PROFILE';
const DEFAULT_LOGO = path.resolve(__dirname, '../../assets/po-reference-logo.png');
const MAX_LOGO_BYTES = 2 * 1024 * 1024;

// Field: max length. Everything is optional text except vatRate.
const FIELDS = {
  name: 200, address: 300, officeAddress: 300, phone: 60, email: 200, website: 200, trn: 40,
  bankName: 200, bankAccountName: 200, bankAccountNumber: 60, bankIban: 60, bankSwift: 30, bankBranch: 200,
  defaultPaymentTerms: 100, quoteTerms: 4000
};
const fail = (message, statusCode = 400) => { throw { statusCode, message }; };

async function readStored() {
  const row = await prisma.settings.findUnique({ where: { key: KEY } });
  if (!row) return {};
  try { return JSON.parse(row.value) || {}; } catch { return {}; }
}

async function getProfile() {
  const stored = await readStored();
  const profile = { ...Object.fromEntries(Object.keys(FIELDS).map(k => [k, ''])), vatRate: 5, ...defaults, ...stored };
  profile.vatRate = Number(profile.vatRate);
  if (!Number.isFinite(profile.vatRate)) profile.vatRate = 5;
  return profile;
}

async function updateProfile(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) fail('Invalid company details');
  const current = await readStored();
  const next = { ...current };
  for (const [key, max] of Object.entries(FIELDS)) {
    if (input[key] === undefined) continue;
    if (input[key] !== null && typeof input[key] !== 'string') fail(`${key} must be text`);
    const value = (input[key] || '').trim();
    if (value.length > max) fail(`${key} is too long (max ${max} characters)`);
    next[key] = value;
  }
  if (input.name !== undefined && !next.name) fail('Company name is required');
  if (input.vatRate !== undefined) {
    const rate = Number(input.vatRate);
    if (!Number.isFinite(rate) || rate < 0 || rate > 100) fail('VAT rate must be between 0 and 100');
    next.vatRate = Math.round(rate * 100) / 100;
  }
  if (input.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(next.email)) fail('Enter a valid email address');
  await prisma.settings.upsert({ where: { key: KEY }, create: { key: KEY, value: JSON.stringify(next) }, update: { value: JSON.stringify(next) } });
  return getProfile();
}

// PDFs embed PNG or JPEG only, so the logo is limited to those.
function logoExtension(buffer) {
  if (buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return 'png';
  if (buffer.length >= 3 && buffer[0] === 255 && buffer[1] === 216 && buffer[2] === 255) return 'jpg';
  return null;
}

async function setLogo(file) {
  if (!file || !Buffer.isBuffer(file.buffer)) fail('Choose a logo image');
  if (file.buffer.length > MAX_LOGO_BYTES) fail('The logo must be 2 MB or smaller', 413);
  const extension = logoExtension(file.buffer);
  if (!extension) fail('The logo must be a PNG or JPEG image');
  const directory = path.join(config.uploadsDirectory, 'company');
  await fs.mkdir(directory, { recursive: true });
  const filename = `logo-${randomUUID()}.${extension}`;
  await fs.writeFile(path.join(directory, filename), file.buffer, { flag: 'wx' });
  const current = await readStored();
  const previous = current.logoFile;
  await prisma.settings.upsert({ where: { key: KEY }, create: { key: KEY, value: JSON.stringify({ ...current, logoFile: filename }) }, update: { value: JSON.stringify({ ...current, logoFile: filename }) } });
  if (previous && previous !== filename) await fs.unlink(path.join(directory, previous)).catch(() => {});
  return getProfile();
}

async function removeLogo() {
  const current = await readStored();
  if (current.logoFile) await fs.unlink(path.join(config.uploadsDirectory, 'company', current.logoFile)).catch(() => {});
  const { logoFile, ...rest } = current;
  await prisma.settings.upsert({ where: { key: KEY }, create: { key: KEY, value: JSON.stringify(rest) }, update: { value: JSON.stringify(rest) } });
  return getProfile();
}

// Absolute path of the logo for PDFs: the uploaded one if present, otherwise the built-in Looppe logo.
async function logoPath(profile) {
  const file = (profile || await getProfile()).logoFile;
  if (file && /^logo-[a-f0-9-]+\.(png|jpg)$/.test(file)) {
    const full = path.join(config.uploadsDirectory, 'company', file);
    try { await fs.access(full); return full; } catch { /* fall back */ }
  }
  return DEFAULT_LOGO;
}

module.exports = { getProfile, updateProfile, setLogo, removeLogo, logoPath, FIELDS, MAX_LOGO_BYTES };
