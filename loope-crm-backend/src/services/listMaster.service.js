// Shared factory for string-based and labeled master lists backed by the settings table.
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const fail = (message, statusCode = 400) => { throw { statusCode, message }; };

function createStringMaster({ key, label, maxLength = 120, defaults = [] }) {
  async function list() {
    const row = await prisma.settings.findUnique({ where: { key } });
    if (!row) return [...defaults];
    try {
      const parsed = JSON.parse(row.value);
      return Array.isArray(parsed) ? parsed.map(String).map(s => s.trim()).filter(Boolean) : [];
    } catch {
      return [...defaults];
    }
  }

  async function save(items) {
    await prisma.settings.upsert({
      where: { key },
      create: { key, value: JSON.stringify(items) },
      update: { value: JSON.stringify(items) }
    });
    return items;
  }

  function validateName(name) {
    const clean = typeof name === 'string' ? name.trim() : '';
    if (!clean || clean.length > maxLength) fail(`${label} must be 1 to ${maxLength} characters`);
    return clean;
  }

  async function add(name) {
    const clean = validateName(name);
    const items = await list();
    if (!items.some(x => x.toLowerCase() === clean.toLowerCase())) {
      items.push(clean);
      await save(items);
    }
    return items;
  }

  async function rename(oldName, newName) {
    const oldClean = validateName(oldName);
    const newClean = validateName(newName);
    const items = await list();
    const idx = items.findIndex(x => x.toLowerCase() === oldClean.toLowerCase());
    if (idx === -1) fail(`${label} not found`, 404);
    if (items.some((x, i) => i !== idx && x.toLowerCase() === newClean.toLowerCase())) {
      fail(`${label} already exists`, 409);
    }
    items[idx] = newClean;
    return save(items);
  }

  async function remove(name) {
    const clean = typeof name === 'string' ? name.trim() : '';
    const items = (await list()).filter(x => x.toLowerCase() !== clean.toLowerCase());
    return save(items);
  }

  return { list, add, rename, remove };
}

module.exports = { createStringMaster };
