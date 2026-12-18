const path = require('node:path');
const { spawnSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
function prismaCommand(args) {
  const result = spawnSync(process.execPath, [require.resolve('prisma/build/index.js'), ...args], {
    cwd: root, env: process.env, stdio: 'inherit',
  });
  if (result.error || result.status === null) throw new Error('Prisma command could not start');
  return result.status;
}

async function initializeEmptyDatabase(db, run = prismaCommand) {
  const tables = await db.$queryRaw`SELECT TABLE_NAME FROM information_schema.tables WHERE TABLE_SCHEMA = DATABASE()`;
  if (tables.length) throw new Error('Initialization refused: database contains tables. Use a new empty database.');
  if (run(['migrate', 'deploy']) !== 0) throw new Error('Migration failed. Inspect the migration status before retrying.');
}

async function checkDatabase(db, run = prismaCommand) {
  await db.$queryRaw`SELECT 1`;
  const drift = run(['migrate', 'diff', '--from-schema-datasource', 'prisma/schema.prisma',
    '--to-schema-datamodel', 'prisma/schema.prisma', '--exit-code']);
  if (drift !== 0) throw new Error(drift === 2 ? 'Database schema differs from the application.' : 'Schema comparison failed.');
  if (run(['migrate', 'status']) !== 0) throw new Error('Migration history is not ready.');
}

async function main() {
  require('dotenv').config({ path: path.join(root, '.env'), quiet: true });
  if (!process.env.DATABASE_URL) throw new Error('Set DATABASE_URL before running database commands.');
  const mode = process.argv[2];
  if (!['check', 'init'].includes(mode)) throw new Error('Use check or init.');
  const { PrismaClient } = require('@prisma/client');
  const db = new PrismaClient();
  try {
    if (mode === 'init') await initializeEmptyDatabase(db);
    else await checkDatabase(db);
    console.log(mode === 'init' ? 'Empty database initialized. No demo records were added.' : 'Database connection, schema, and migration history are ready.');
  } finally { await db.$disconnect(); }
}

if (require.main === module) main().catch(err => {
  // Prisma connection errors can contain connection details; omit them from logs.
  console.error(err.name?.startsWith('Prisma') ? `Database command failed (${err.code || 'connection unavailable'}). Check DATABASE_URL and MySQL availability.` : err.message);
  process.exitCode = 1;
});

module.exports = { initializeEmptyDatabase, checkDatabase };
