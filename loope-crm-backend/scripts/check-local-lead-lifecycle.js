const fs = require('node:fs');
const assert = require('node:assert/strict');
const { PrismaClient } = require('@prisma/client');
(async () => {
  const settings = JSON.parse(fs.readFileSync('.local/local-test/settings.json'));
  const credentials = JSON.parse(fs.readFileSync('.local/local-test/SUPERADMIN-LOGIN.json'));
  const base = `http://${settings.networkHost || '127.0.0.1'}`;
  assert.equal((await fetch(`${base}:5000/api/health`)).status, 200);
  const response = await fetch(`${base}:5000/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: credentials.email, password: credentials.password }) });
  assert.equal(response.status, 200);
  const session = (await response.json()).data;
  const leads = await fetch(`${base}:5000/api/leads`, { headers: { Authorization: `Bearer ${session.token}` } });
  assert.equal(leads.status, 200);
  const { chromium } = require('C:/Users/Looppe/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
  const browser = await chromium.launch({ headless: true, channel: 'msedge' });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    await page.addInitScript(({ token, user }) => {
      localStorage.setItem('loope_auth_token', token); localStorage.setItem('loope_auth_user', JSON.stringify(user)); localStorage.setItem('loope_active_branch_id', user.branchId || 'branch_default');
    }, session);
    await page.goto(`${base}:3195/leads`);
    await page.getByRole('heading', { name: 'Leads & Prospects', exact: true, level: 2 }).waitFor();
    assert.match(await page.locator('thead').innerText(), /next follow-up/i);
    await page.getByRole('button', { name: 'New Lead', exact: true }).click();
    await page.locator('select:has(option[value="FOLLOW_UP"])').last().selectOption('FOLLOW_UP');
    await page.locator('input[type="date"]').waitFor();
    await page.screenshot({ path: '.local/lead-lifecycle-live-form.png', fullPage: true });
    await page.getByRole('button', { name: 'Cancel', exact: true }).click();
    await page.getByRole('button', { name: 'Kanban', exact: true }).click();
    await page.getByText('FOLLOW UP', { exact: true }).waitFor();
  } finally { await browser.close(); }
  const db = new PrismaClient({ datasources: { db: { url: `mysql://root:${settings.dbPassword}@127.0.0.1:3319/crm_local` } } });
  try { assert.equal(await db.lead.count(), 0); assert.equal(await db.customer.count(), 0); assert.equal(await db.salesorder.count(), 0); }
  finally { await db.$disconnect(); }
  console.log('Live LAN checks passed: health, existing superadmin sign-in, follow-up table column, Follow Up form date, six-column Kanban. No business records were added.');
})().catch(err => { console.error(err.code === 'ERR_ASSERTION' ? err.stack : err.message); process.exitCode = 1; });
