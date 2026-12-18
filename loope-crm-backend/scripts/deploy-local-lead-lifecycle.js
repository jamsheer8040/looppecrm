// Explicit local-only maintenance; never targets the normal .env database.
const fs = require('node:fs');
const { spawnSync } = require('node:child_process');
const settings = JSON.parse(fs.readFileSync('.local/local-test/settings.json'));
if (!fs.statSync('.local/backups/lead-lifecycle-20261022/crm_local.sql').size) throw new Error('A local database backup is required');
const env = { ...process.env, DATABASE_URL: `mysql://root:${settings.dbPassword}@127.0.0.1:3319/crm_local` };
for (const args of [['scripts/lead-foundation-preflight.js', '--deploy'], ['scripts/database.js', 'check']]) {
  const result = spawnSync(process.execPath, args, { env, windowsHide: true, stdio: 'inherit' });
  if (result.status !== 0) { process.exitCode = 1; break; }
}
