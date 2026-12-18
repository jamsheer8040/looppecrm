const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { PrismaClient } = require('@prisma/client');
(async () => {
  const settings = JSON.parse(fs.readFileSync('.local/local-test/settings.json'));
  const folder = '.local/backups/lead-lifecycle-20261022';
  const result = spawnSync(path.join(settings.mysqlBin, 'mysqldump.exe'), ['--no-defaults', '--host=127.0.0.1', '--port=3319', '--user=root', '--single-transaction', '--routines', '--triggers', 'crm_local'], { env: { ...process.env, MYSQL_PWD: settings.dbPassword }, encoding: 'utf8', windowsHide: true });
  if (result.status !== 0) throw new Error('Database backup failed');
  fs.writeFileSync(path.join(folder, 'crm_local.sql'), result.stdout);
  const db = new PrismaClient({ datasources: { db: { url: `mysql://root:${settings.dbPassword}@127.0.0.1:3319/crm_local` } } });
  try { console.log({ leads: await db.lead.count(), customers: await db.customer.count(), orders: await db.salesorder.count(), backup: folder }); }
  finally { await db.$disconnect(); }
})().catch(err => { console.error(err.message); process.exitCode = 1; });
