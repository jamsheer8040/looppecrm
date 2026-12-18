// Local testing only. Keeps all runtime state separate from existing .env files.
const fs = require('node:fs');
const path = require('node:path');
const net = require('node:net');
const http = require('node:http');
const os = require('node:os');
const { randomBytes, timingSafeEqual } = require('node:crypto');
const { spawn, spawnSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const frontend = path.resolve(root, '../loope-crm-frontend');
const state = path.join(root, '.local/local-test');
const settingsFile = path.join(state, 'settings.json');
const controlFile = path.join(state, 'control.json');
const children = [];
let control, settings, mysqlStarted = false, stopping = false, ownsControl = false;
const secret = () => randomBytes(24).toString('hex');
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

async function waitFor(check, label) {
  for (let i = 0; i < 120; i++) {
    if (stopping) throw new Error('Local environment is stopping.');
    try { if (await check()) return; } catch { }
    await delay(500);
  }
  throw new Error(`${label} did not become ready. See ${state} for logs.`);
}

async function assertFree(port, host = '127.0.0.1') {
  const probe = net.createServer();
  await new Promise((resolve, reject) => { probe.once('error', reject); probe.listen(port, host, resolve); });
  await new Promise(resolve => probe.close(resolve));
}

function execute(file, args, options = {}) {
  const result = spawnSync(file, args, { cwd: root, env: process.env, stdio: 'inherit', windowsHide: true, ...options });
  if (result.error || result.status !== 0) throw new Error(`${path.basename(file)} failed. See command output.`);
}

function background(label, file, args, options = {}) {
  const log = fs.openSync(path.join(state, `${label}.log`), 'a');
  let child;
  try {
    child = spawn(file, args, { cwd: root, env: process.env, windowsHide: true, stdio: ['ignore', log, log], ...options });
  } finally { fs.closeSync(log); }
  children.push(child);
  child.once('error', err => { console.error(`${label}: ${err.message}`); shutdown(1); });
  child.once('exit', () => { if (!stopping) { console.error(`${label} stopped unexpectedly.`); shutdown(1); } });
  return child;
}

function mysql(args, options = {}) {
  return spawnSync(path.join(settings.mysqlBin, 'mysql.exe'), ['--no-defaults', '--host=127.0.0.1', '--port=3319', '--user=root', ...args], {
    encoding: 'utf8', windowsHide: true, env: { ...process.env, MYSQL_PWD: settings.dbPassword }, ...options,
  });
}

async function shutdown(code = 0) {
  if (stopping) return;
  stopping = true;
  if (control) await new Promise(resolve => control.close(resolve));
  // Stop application children before the database; mysqladmin shuts MySQL down cleanly.
  for (const child of children.slice(1).reverse()) {
    if (child.exitCode === null && child.signalCode === null) child.kill();
  }
  if (mysqlStarted) {
    const stopArgs = ['--no-defaults', '--host=127.0.0.1', '--port=3319', '--user=root', 'shutdown'];
    let result = spawnSync(path.join(settings.mysqlBin, 'mysqladmin.exe'), stopArgs, {
      env: { ...process.env, MYSQL_PWD: settings.dbPassword }, windowsHide: true, encoding: 'utf8', timeout: 15000,
    });
    if (result.status !== 0) result = spawnSync(path.join(settings.mysqlBin, 'mysqladmin.exe'), stopArgs, {
      env: { ...process.env, MYSQL_PWD: '' }, windowsHide: true, encoding: 'utf8', timeout: 15000,
    });
    if (result.status !== 0) {
      console.error('MySQL did not shut down cleanly. Check its log before restarting.');
      if (children[0]?.exitCode === null) children[0].kill();
      code = 1;
    }
  }
  if (ownsControl && fs.existsSync(controlFile)) fs.unlinkSync(controlFile);
  if (children.length) console.log('Local test environment stopped. Data is retained.');
  process.exitCode = code;
}

async function starterConfiguration(db) {
  if (await db.branch.count()) return;
  await db.$transaction(async tx => {
    await tx.branch.create({ data: { id: 'branch_default', name: 'Main Branch', code: 'HQ', color: '#6366F1' } });
    await tx.pipeline.create({ data: { id: 'default-pipeline', name: 'Standard Sales Pipeline', isDefault: true } });
    for (const [index, [key, name, probability]] of [
      ['discovery', 'Discovery', 10], ['proposal', 'Proposal', 30],
      ['negotiation', 'Negotiation', 60], ['confirmed_po', 'Confirmed PO', 100],
    ].entries()) await tx.pipelinestage.create({
      data: {
        id: `stage_${key}`, name, order: index + 1, probability, color: '#6366F1',
        pipelineId: 'default-pipeline', branchId: 'branch_default',
      }
    });
    for (const [index, name] of ['Order Received', 'PO to Supplier', 'PDC Copy', 'GRN', 'Delivered', 'Invoice', 'Payment'].entries()) {
      await tx.executionstagetemplate.create({ data: { name, order: index + 1, branchId: 'branch_default' } });
    }
  });
}

async function start() {
  if (process.platform !== 'win32') throw new Error('This native local runner currently supports Windows. Use the database setup guide on other platforms.');
  fs.mkdirSync(state, { recursive: true });
  if (fs.existsSync(controlFile)) throw new Error('Local runner state already exists. Run npm run local:stop first; do not start duplicate services.');
  if (!fs.existsSync(path.join(frontend, '.output/server/index.mjs'))) throw new Error('Run npm run build in the frontend directory first.');
  settings = fs.existsSync(settingsFile) ? JSON.parse(fs.readFileSync(settingsFile, 'utf8')) : {
    mysqlBin: process.env.LOCAL_MYSQL_BIN, dbPassword: secret(), jwtSecret: secret(),
    email: 'owner@loope.local', password: secret(),
  };
  if (process.env.LOCAL_MYSQL_BIN) settings.mysqlBin = process.env.LOCAL_MYSQL_BIN;
  if (process.env.LOCAL_NETWORK_HOST !== undefined) settings.networkHost = process.env.LOCAL_NETWORK_HOST;
  const bindHost = settings.networkHost || '127.0.0.1';
  const localAddresses = Object.values(os.networkInterfaces()).flat().map(address => address.address);
  if (net.isIP(bindHost) !== 4 || !localAddresses.includes(bindHost)) throw new Error('LOCAL_NETWORK_HOST must be an IPv4 address assigned to this computer.');
  const frontendPort = Number(process.env.LOCAL_FRONTEND_PORT || 3195);
  const apiPort = Number(process.env.LOCAL_API_PORT || 5000);
  const publicHost = settings.networkHost || 'localhost';
  const clientUrl = `http://${publicHost}:${frontendPort}`;
  const apiUrl = `http://${publicHost}:${apiPort}`;
  for (const port of [frontendPort, apiPort]) await assertFree(port, bindHost);
  await assertFree(3319);
  if (!settings.mysqlBin || !fs.existsSync(path.join(settings.mysqlBin, 'mysqld.exe'))) throw new Error('Set LOCAL_MYSQL_BIN to a MySQL 8 binary directory.');
  fs.writeFileSync(settingsFile, JSON.stringify(settings, null, 2), { mode: 0o600 });
  const datadir = path.join(state, 'mysql-data');
  const baseArgs = ['--no-defaults', `--basedir=${path.dirname(settings.mysqlBin)}`, `--datadir=${datadir}`];
  if (!fs.existsSync(datadir)) {
    fs.mkdirSync(datadir);
    execute(path.join(settings.mysqlBin, 'mysqld.exe'), [...baseArgs, '--initialize-insecure', '--console']);
  }
  background('mysql', path.join(settings.mysqlBin, 'mysqld.exe'), [...baseArgs, '--port=3319', '--bind-address=127.0.0.1', '--mysqlx=OFF']);
  mysqlStarted = true;
  await waitFor(() => mysql(['--execute=SELECT 1']).status === 0 || mysql(['--execute=SELECT 1'], { env: { ...process.env, MYSQL_PWD: '' } }).status === 0, 'MySQL');
  // First startup uses a blank root password only on this loopback-only, isolated instance.
  if (mysql(['--execute=SELECT 1']).status !== 0) {
    const password = mysql([`--execute=ALTER USER 'root'@'localhost' IDENTIFIED BY '${settings.dbPassword}'`], { env: { ...process.env, MYSQL_PWD: '' } });
    if (password.status !== 0) throw new Error('Could not secure the local MySQL account.');
  }
  if (mysql(['--execute=CREATE DATABASE IF NOT EXISTS crm_local CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci']).status !== 0) throw new Error('Local database creation failed.');
  process.env.DATABASE_URL = `mysql://root:${settings.dbPassword}@127.0.0.1:3319/crm_local`;
  const { PrismaClient } = require('@prisma/client');
  const db = new PrismaClient();
  try {
    const { initializeEmptyDatabase, checkDatabase } = require('./database');
    const tables = await db.$queryRaw`SELECT TABLE_NAME FROM information_schema.tables WHERE TABLE_SCHEMA = DATABASE()`;
    if (!tables.length) await initializeEmptyDatabase(db);
    await checkDatabase(db);
    if (await db.user.count() === 0) {
      const { bootstrapAdmin } = require('./bootstrap-admin');
      await bootstrapAdmin(db, { email: settings.email, name: 'Local Owner', password: settings.password });
    }
    await starterConfiguration(db);
  } finally { await db.$disconnect(); }
  const backendEnv = { ...process.env, NODE_ENV: 'production', HOST: bindHost, PORT: String(apiPort), JWT_SECRET: settings.jwtSecret, CLIENT_URL: clientUrl, UPLOADS_DIRECTORY: path.join(state, 'uploads'), LEAD_ATTACHMENTS_DIRECTORY: path.join(state, 'private-lead-attachments'), AUTOMATION_OUTBOUND_ENABLED: 'false' };
  background('api', process.execPath, ['server.js'], { env: backendEnv });
  background('frontend', process.execPath, ['.output/server/index.mjs'], {
    cwd: frontend,
    env: { ...process.env, NODE_ENV: 'production', NITRO_HOST: bindHost, NITRO_PORT: String(frontendPort), NUXT_PUBLIC_API_BASE: `${apiUrl}/api`, NUXT_PUBLIC_SOCKET_URL: apiUrl },
  });
  await waitFor(async () => (await fetch(`http://${bindHost}:${apiPort}/api/health`)).ok, 'API');
  await waitFor(async () => (await fetch(`http://${bindHost}:${frontendPort}/auth/login`)).ok, 'Frontend');
  const token = secret();
  control = http.createServer((req, res) => {
    const received = Buffer.from(req.headers.authorization || '');
    const expected = Buffer.from(`Bearer ${token}`);
    if (req.method !== 'POST' || req.url !== '/stop' || received.length !== expected.length || !timingSafeEqual(received, expected)) {
      res.writeHead(403).end(); return;
    }
    res.end('Stopping');
    setImmediate(() => shutdown());
  });
  await new Promise(resolve => control.listen(0, '127.0.0.1', resolve));
  fs.writeFileSync(controlFile, JSON.stringify({ port: control.address().port, token, pid: process.pid }), { mode: 0o600 });
  ownsControl = true;
  fs.writeFileSync(path.join(state, 'LOGIN.txt'), `LOCAL TESTING ONLY\nURL: ${clientUrl}/auth/login\nEmail: ${settings.email}\nPassword: ${settings.password}\n\nIf you change this password in the app, use the new password. It is not reset on restart.\n`, { mode: 0o600 });
  console.log(`Local CRM ready: ${clientUrl}/auth/login\nLogin details: ${path.join(state, 'LOGIN.txt')}`);
}

async function stop() {
  if (!fs.existsSync(controlFile)) throw new Error('No running local environment is recorded.');
  const { port, token } = JSON.parse(fs.readFileSync(controlFile, 'utf8'));
  const response = await fetch(`http://127.0.0.1:${port}/stop`, { method: 'POST', headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(5000) });
  if (!response.ok) throw new Error('Local stop request failed.');
  console.log('Stop requested. Local data is retained.');
}

if (require.main === module) {
  process.once('SIGINT', () => shutdown());
  process.once('SIGTERM', () => shutdown());
  (process.argv[2] === 'stop' ? stop() : start()).catch(async err => { console.error(err.message); await shutdown(1); });
}

module.exports = { starterConfiguration };
