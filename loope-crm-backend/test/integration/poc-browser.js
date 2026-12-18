const assert = require('node:assert/strict');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
module.exports = async function ({ root, db, owner, agent, lead, customer, brand, sources, today, tomorrow, service }) {
  const app = require('../../src/app');
  const api = app.listen(0, '127.0.0.1'); await once(api, 'listening');
  const origin = `http://127.0.0.1:${api.address().port}`;
  const token = require('jsonwebtoken').sign({ id: owner.id }, require('../../src/config').jwtSecret, { expiresIn: '20m' });
  let child, browser;
  try {
    child = spawn(process.execPath, ['.output/server/index.mjs'], { cwd: path.resolve(root, '../loope-crm-frontend'), windowsHide: true,
      env: { ...process.env, PORT: '3196', HOST: '127.0.0.1', NUXT_PUBLIC_API_BASE: `${origin}/api`, NUXT_PUBLIC_SOCKET_URL: origin }, stdio: 'ignore' });
    for (let index = 0; index < 80; index++) {
      try { if ((await fetch('http://127.0.0.1:3196/pocs')).ok) break; } catch {}
      await new Promise(resolve => setTimeout(resolve, 250)); if (index === 79) throw new Error('Test frontend did not start');
    }
    const { chromium } = require('C:/Users/Looppe/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
    browser = await chromium.launch({ headless: true, channel: 'msedge' });
    const page = await browser.newPage({ viewport: { width: 1440, height: 1100 }, timezoneId: 'UTC' });
    const errors = []; page.on('pageerror', err => errors.push(err.message));
    await page.addInitScript(({ token, user }) => {
      localStorage.setItem('loope_auth_token', token); localStorage.setItem('loope_auth_user', JSON.stringify(user)); localStorage.setItem('loope_active_branch_id', user.branchId);
    }, { token, user: owner });
    const input = label => page.getByText(label, { exact: true }).locator('..').locator('input');
    const select = label => page.getByText(label, { exact: true }).locator('..').locator('select');
    await page.goto('http://127.0.0.1:3196/pocs');
    await page.getByRole('main').getByRole('heading', { name: 'POC · Proof of Concept', exact: true }).waitFor();
    await page.getByRole('link', { name: 'POC', exact: true }).waitFor();
    await page.getByRole('button', { name: 'New POC', exact: true }).click();
    await input('POC Title').fill('Browser POC Trial');
    await select('Select customer / prospect').selectOption(lead.id);
    await select('Vendor (Brand Master)').selectOption(brand.id);
    await input('Expected Start Date (Dubai)').fill(today);
    await input('Planned End Date (Dubai)').fill(tomorrow);
    await page.screenshot({ path: path.join(root, '.local/poc-create.png'), fullPage: true });
    await page.getByRole('button', { name: 'Create POC', exact: true }).click();
    await page.getByRole('heading', { name: 'Browser POC Trial', exact: true }).waitFor();
    const id = new URL(page.url()).pathname.split('/').pop();
    assert.equal((await db.poc.findUnique({ where: { id } })).status, 'PLANNED');
    assert.equal(await page.getByRole('progressbar', { name: 'POC elapsed time' }).getAttribute('aria-valuenow'), '0');
    await page.getByRole('button', { name: 'Start POC', exact: true }).click();
    await page.getByRole('button', { name: 'Complete POC', exact: true }).waitFor();
    const running = await db.poc.findUnique({ where: { id } }); assert.ok(running.startedAt); assert.equal(running.status, 'IN_PROGRESS');
    await page.getByPlaceholder('Add a comment on this POC…').fill('Customer is testing the demonstration');
    await page.getByRole('button', { name: 'Add Comment', exact: true }).click();
    await page.getByText('Customer is testing the demonstration', { exact: true }).waitFor();
    await page.getByRole('button', { name: 'Edit POC', exact: true }).click();
    assert.equal(await input('Expected Start Date (Dubai)').isDisabled(), true);
    await input('POC Title').fill('Browser POC Trial Updated');
    await page.getByRole('button', { name: 'Save Changes', exact: true }).click();
    await page.getByRole('heading', { name: 'Browser POC Trial Updated', exact: true }).waitFor();
    await page.screenshot({ path: path.join(root, '.local/poc-running.png'), fullPage: true });
    await page.getByRole('button', { name: 'Complete POC', exact: true }).click();
    assert.equal(await page.locator('input[type="date"]:visible').count(), 0, 'Unspecified closing date hides the date picker');
    await page.getByText('Customer Feedback (required)', { exact: true }).locator('..').locator('textarea').fill('Customer approved the demonstration');
    await input('Closing Probability (%)').fill('80');
    await page.getByRole('button', { name: 'Confirm Completion', exact: true }).click();
    await page.getByRole('heading', { name: 'Completion Outcome', exact: true }).waitFor();
    await page.getByText('Unspecified', { exact: true }).waitFor();
    assert.equal((await db.poc.findUnique({ where: { id } })).expectedClosingDate, null);
    assert.equal(await db.pocevent.count({ where: { pocId: id, kind: 'COMPLETED' } }), 1);
    await page.screenshot({ path: path.join(root, '.local/poc-completed.png'), fullPage: true });
    // The specified-date path must require and retain a Dubai calendar date too.
    let second = await service.create({ title: 'Dated completion fixture', customerId: customer.id, brandId: brand.id, plannedStartDate: today, plannedEndDate: tomorrow }, owner);
    second = await service.transition(second.id, { expectedRevision: second.revision }, owner, 'start');
    await page.goto(`http://127.0.0.1:3196/pocs/${second.id}`);
    await page.getByRole('button', { name: 'Complete POC', exact: true }).click();
    await page.getByText('Customer Feedback (required)', { exact: true }).locator('..').locator('textarea').fill('Follow-up meeting agreed');
    await input('Closing Probability (%)').fill('60');
    await page.getByRole('checkbox').uncheck();
    await input('Expected Closing Date (Dubai)').fill(tomorrow);
    await page.getByRole('button', { name: 'Confirm Completion', exact: true }).click();
    await page.getByRole('heading', { name: 'Completion Outcome', exact: true }).waitFor();
    assert.equal((await db.poc.findUnique({ where: { id: second.id } })).expectedClosingDate.toISOString().slice(0, 10), tomorrow);
    const paths = { LEAD: 'leads', DEAL: 'deals', QUOTE: 'quotes', SALES_ORDER: 'orders' };
    for (const [type, sourceId] of Object.entries(sources)) {
      await page.goto(`http://127.0.0.1:3196/${paths[type]}/${sourceId}`);
      await page.getByRole('button', { name: 'Create POC', exact: true }).click();
      await page.getByRole('heading', { name: 'Create POC', exact: true }).waitFor();
      await page.getByText('From ', { exact: false }).filter({ hasText: type }).waitFor();
      assert.equal(await page.getByText('Select customer / prospect', { exact: true }).count(), 0, 'Source-linked identity stays locked');
      await page.getByRole('button', { name: 'Cancel', exact: true }).click();
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`http://127.0.0.1:3196/pocs/${id}`);
    await page.getByRole('heading', { name: 'Browser POC Trial Updated', exact: true }).waitFor();
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
    await page.screenshot({ path: path.join(root, '.local/poc-mobile.png'), fullPage: true });
    assert.deepEqual(errors, []);
    console.log('POC browser checks passed: navigation, manual creation, manual start, elapsed graph, comments, edit, completion with unspecified and dated closing, all four voucher launch buttons, source identity lock, and mobile layout.');
  } finally {
    if (browser) await browser.close();
    if (child && child.exitCode === null) { child.kill(); await once(child, 'exit'); }
    await new Promise(resolve => { api.close(resolve); api.closeAllConnections(); });
  }
};
