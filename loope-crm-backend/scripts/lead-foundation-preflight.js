const path = require('node:path');
const { normalizeLeadPhone } = require('../src/utils/leadPhone');

async function checkLeadPhones(db) {
  const leads = await db.lead.findMany({ select: { id: true, branchId: true, phone: true } });
  const seen = new Map();
  const issues = [];
  for (const lead of leads) {
    let phone;
    try { phone = normalizeLeadPhone(lead.phone); }
    catch { issues.push({ leadId: lead.id, reason: 'INVALID_PHONE' }); continue; }
    const key = JSON.stringify([lead.branchId, phone]);
    if (seen.has(key)) issues.push({ leadId: lead.id, otherLeadId: seen.get(key), reason: 'DUPLICATE_PHONE_IN_BRANCH' });
    else seen.set(key, lead.id);
  }
  return { total: leads.length, issues };
}

async function main() {
  const root = path.resolve(__dirname, '..');
  require('dotenv').config({ path: path.join(root, '.env'), quiet: true });
  const { PrismaClient } = require('@prisma/client');
  const db = new PrismaClient();
  try {
    const result = await checkLeadPhones(db);
    if (result.issues.length) {
      console.error(JSON.stringify({ message: 'Lead migration blocked: correct the listed records first. No records were changed.', issueCount: result.issues.length, issues: result.issues.slice(0, 25) }));
      process.exitCode = 1; return;
    }
    console.log(`Lead phone preflight passed (${result.total} records).`);
    if (process.argv.includes('--deploy')) {
      const { spawnSync } = require('node:child_process');
      const deployed = spawnSync(process.execPath, [require.resolve('prisma/build/index.js'), 'migrate', 'deploy'], { cwd: root, env: process.env, stdio: 'inherit', windowsHide: true });
      if (deployed.error || deployed.status !== 0) throw new Error('Migration deployment failed; inspect migration status before recovery.');
    }
  } finally { await db.$disconnect(); }
}

if (require.main === module) main().catch(err => { console.error(err.name?.startsWith('Prisma') ? 'Database preflight failed; verify database availability.' : err.message); process.exitCode = 1; });
module.exports = { checkLeadPhones };
