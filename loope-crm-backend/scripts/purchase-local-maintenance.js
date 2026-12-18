// Explicitly targets only the private local-test MySQL on port 3319.
const fs = require('node:fs');
const path = require('node:path');
const { spawn, spawnSync } = require('node:child_process');
const root = process.cwd();
const settings = JSON.parse(fs.readFileSync('.local/local-test/settings.json'));
const backup = JSON.parse(fs.readFileSync('.local/purchase-backup.json'));
const env = { ...process.env, DATABASE_URL: `mysql://root:${settings.dbPassword}@127.0.0.1:3319/crm_local`, MYSQL_PWD: settings.dbPassword };
function node(args, options = {}) { const result = spawnSync(process.execPath, args, { env, windowsHide: true, ...options }); if (result.status !== 0) throw new Error('Purchase maintenance failed: ' + (result.stderr || 'see logs')); return result; }
const mode = process.argv[2];
if (mode === 'migration') {
  const folder = 'prisma/migrations/20261104000000_purchase'; fs.mkdirSync(folder, { recursive: true });
  const result = node(['node_modules/prisma/build/index.js', 'migrate', 'diff', '--from-schema-datamodel', path.join(backup.folder, 'schema.prisma'), '--to-schema-datamodel', 'prisma/schema.prisma', '--script'], { encoding: 'utf8' });
  if (/DROP TABLE|DROP COLUMN|DELETE FROM/i.test(result.stdout)) throw new Error('Expected an additive-only migration');
  fs.writeFileSync(path.join(folder, 'migration.sql'), result.stdout);
  console.log('Additive Purchase migration prepared');
} else if (mode === 'generate') node(['node_modules/prisma/build/index.js', 'generate'], { stdio: 'inherit' });
else if (mode === 'mysql-start') {
  const log = fs.openSync('.local/purchase-mysql.log', 'a');
  const child = spawn(path.join(settings.mysqlBin, 'mysqld.exe'), ['--no-defaults', `--basedir=${path.dirname(settings.mysqlBin)}`, `--datadir=${path.join(root, '.local/local-test/mysql-data')}`, '--port=3319', '--bind-address=127.0.0.1', '--mysqlx=OFF'], { env, windowsHide: true, detached: true, stdio: ['ignore', log, log] });
  child.unref(); fs.closeSync(log); console.log('Private local-test MySQL started');
} else if (mode === 'mysql-stop') {
  const result = spawnSync(path.join(settings.mysqlBin, 'mysqladmin.exe'), ['--no-defaults', '--host=127.0.0.1', '--port=3319', '--user=root', 'shutdown'], { env, windowsHide: true, stdio: 'inherit' });
  if (result.status !== 0) throw new Error('Could not stop private local-test MySQL');
} else if (mode === 'deploy') {
  if (!fs.statSync(path.join(backup.folder, 'crm_local.sql')).size) throw new Error('Local SQL backup is required');
  node(['scripts/lead-foundation-preflight.js', '--deploy'], { stdio: 'inherit' });
  node(['scripts/database.js', 'check'], { stdio: 'inherit' });
} else throw new Error('Unknown maintenance operation');
