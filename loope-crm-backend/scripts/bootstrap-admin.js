const path = require('node:path');
const bcrypt = require('bcryptjs');

async function bootstrapAdmin(db, { email, name, password }) {
  if (typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Set a valid BOOTSTRAP_ADMIN_EMAIL.');
  if (typeof name !== 'string' || !name.trim()) throw new Error('Set BOOTSTRAP_ADMIN_NAME.');
  if (typeof password !== 'string' || password.length < 16 || Buffer.byteLength(password, 'utf8') > 72) {
    throw new Error('BOOTSTRAP_ADMIN_PASSWORD must contain at least 16 characters and at most 72 UTF-8 bytes.');
  }
  const passwordHash = await bcrypt.hash(password, 12);
  return db.$transaction(async tx => {
    if (await tx.user.count()) throw new Error('Bootstrap refused: users already exist. Use normal account administration.');
    return tx.user.create({ data: { email: email.trim().toLowerCase(), name: name.trim(), passwordHash, role: 'SUPER', branchId: null }, select: { id: true } });
  }, { isolationLevel: 'Serializable' });
}

async function main() {
  require('dotenv').config({ path: path.resolve(__dirname, '../.env'), quiet: true });
  const { PrismaClient } = require('@prisma/client');
  const db = new PrismaClient();
  try {
    await bootstrapAdmin(db, {
      email: process.env.BOOTSTRAP_ADMIN_EMAIL, name: process.env.BOOTSTRAP_ADMIN_NAME,
      password: process.env.BOOTSTRAP_ADMIN_PASSWORD,
    });
    console.log('First SUPER account created. No demo records or default passwords were added.');
  } finally { await db.$disconnect(); }
}

if (require.main === module) main().catch(err => {
  console.error(err.name?.startsWith('Prisma') ? 'Account bootstrap failed. Check database readiness; no existing accounts were modified.' : err.message);
  process.exitCode = 1;
});

module.exports = { bootstrapAdmin };
