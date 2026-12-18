// Backs up the isolated local database before the Claude connector migration.
// Writes only under .local/backups; reads the private local runner settings.
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { PrismaClient } = require('@prisma/client');

(async () => {
  const settings = JSON.parse(fs.readFileSync('.local/local-test/settings.json', 'utf8'));
  const ping = spawnSync(path.join(settings.mysqlBin, 'mysqladmin.exe'), ['--no-defaults', '--host=127.0.0.1', '--port=3319', '--user=root', 'ping'],
    { env: { ...process.env, MYSQL_PWD: settings.dbPassword }, encoding: 'utf8', windowsHide: true });
  if (ping.status !== 0) throw new Error('Local MySQL is not reachable on 127.0.0.1:3319');
  const folder = path.resolve('.local/backups', `claude-connector-${new Date().toISOString().replaceAll(':', '-')}`);
  fs.mkdirSync(folder, { recursive: true });
  fs.copyFileSync('.local/backups/claude-connector-schema.prisma', path.join(folder, 'schema.prisma'));
  const dump = spawnSync(path.join(settings.mysqlBin, 'mysqldump.exe'),
    ['--no-defaults', '--host=127.0.0.1', '--port=3319', '--user=root', '--single-transaction', '--routines', '--triggers', `--result-file=${path.join(folder, 'crm_local.sql')}`, 'crm_local'],
    { env: { ...process.env, MYSQL_PWD: settings.dbPassword }, encoding: 'utf8', windowsHide: true });
  if (dump.status !== 0) throw new Error('Local database backup failed: ' + dump.stderr);
  const db = new PrismaClient({ datasources: { db: { url: `mysql://root:${settings.dbPassword}@127.0.0.1:3319/crm_local` } } });
  try {
    const inventory = {
      leads: await db.lead.count(), customers: await db.customer.count(), deals: await db.deal.count(),
      quotes: await db.quote.count(), orders: await db.salesorder.count(),
      leadHistory: await db.leadstatushistory.count(), activities: await db.activity.count(),
      followUpLeads: await db.lead.count({ where: { status: 'FOLLOW_UP' } })
    };
    fs.writeFileSync(path.join(folder, 'inventory.json'), JSON.stringify(inventory, null, 2));
    fs.writeFileSync('.local/claude-connector-backup.json', JSON.stringify({ folder, inventory }, null, 2));
    console.log(JSON.stringify({ backup: folder, bytes: fs.statSync(path.join(folder, 'crm_local.sql')).size, ...inventory }));
  } finally { await db.$disconnect(); }
})().catch(err => { console.error(err.message); process.exitCode = 1; });
