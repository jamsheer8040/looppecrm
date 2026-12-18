const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { PrismaClient } = require('@prisma/client');
(async () => {
  const settings = JSON.parse(fs.readFileSync('.local/local-test/settings.json'));
  const folder = path.resolve('.local/backups', `quote-ref-${new Date().toISOString().replaceAll(':', '-')}`);
  fs.mkdirSync(folder, { recursive: true });
  fs.copyFileSync('.local/quote-ref-before.prisma', path.join(folder, 'schema.prisma'));
  const dump = spawnSync(path.join(settings.mysqlBin, 'mysqldump.exe'), ['--no-defaults', '--host=127.0.0.1', '--port=3319', '--user=root', '--single-transaction', '--routines', '--triggers', 'crm_local'],
    { env: { ...process.env, MYSQL_PWD: settings.dbPassword }, encoding: 'utf8', windowsHide: true });
  if (dump.status !== 0) throw new Error('Local database backup failed');
  fs.writeFileSync(path.join(folder, 'crm_local.sql'), dump.stdout);
  const db = new PrismaClient({ datasources: { db: { url: `mysql://root:${settings.dbPassword}@127.0.0.1:3319/crm_local` } } });
  try {
    const inventory = { leads: await db.lead.count(), customers: await db.customer.count(), orders: await db.salesorder.count(), tasks: await db.task.count() };
    fs.writeFileSync(path.join(folder, 'inventory.json'), JSON.stringify(inventory));
    fs.writeFileSync('.local/quote-ref-backup.json', JSON.stringify({ folder, inventory }));
    console.log({ backup: folder, ...inventory });
  } finally { await db.$disconnect(); }
})().catch(err => { console.error(err.message); process.exitCode = 1; });

