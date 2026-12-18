const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { once } = require('node:events');

module.exports = async function browserCheck({ db, user, service, today, root }) {
  const app = require('../../src/app');
  const api = app.listen(0, '127.0.0.1');
  await once(api, 'listening');
  const origin = `http://127.0.0.1:${api.address().port}`;
  const token = require('jsonwebtoken').sign({ id: user.id }, require('../../src/config').jwtSecret, { expiresIn: '10m' });
  const agent = await db.user.findUnique({ where: { id: 'agent' } });
  const agentToken = require('jsonwebtoken').sign({ id: agent.id }, require('../../src/config').jwtSecret, { expiresIn: '10m' });
  let child, browser;
  const headers = { Authorization: `Bearer ${token}`, 'x-branch-id': user.branchId };
  try {
    const lead = await service.createLead({ company: 'Browser lifecycle review', phone: '0500002010' }, user);
    const payload = { channel: 'CALL', occurredAt: '2026-10-20T10:00:00+04:00', notes: 'HTTP attachment fixture', idempotencyKey: 'http_attachment_001', expectedScheduleRevision: 0 };
    const form = () => {
      const body = new FormData(); body.append('payload', JSON.stringify(payload));
      body.append('attachment', new Blob(['%PDF-1.7\nfixture'], { type: 'application/pdf' }), 'call.pdf'); return body;
    };
    // The permission guard runs before multer, including for malformed multipart bodies.
    const rejected = await fetch(`${origin}/api/leads/${lead.id}/follow-ups`, { method: 'POST', headers: { Authorization: `Bearer ${agentToken}`, 'Content-Type': 'multipart/form-data' }, body: 'malformed body' });
    assert.equal(rejected.status, 403);
    const upload = await fetch(`${origin}/api/leads/${lead.id}/follow-ups`, { method: 'POST', headers, body: form() });
    assert.equal(upload.status, 201, await upload.clone().text());
    const result = (await upload.json()).data;
    const download = await fetch(`${origin}/api/leads/${lead.id}/follow-ups/${result.contact.id}/attachment`, { headers });
    assert.equal(download.status, 200); assert.equal(download.headers.get('cache-control'), 'no-store');
    assert.equal(download.headers.get('x-content-type-options'), 'nosniff');
    assert.match(download.headers.get('content-disposition'), /attachment/);
    assert.equal(await download.text(), '%PDF-1.7\nfixture');
    const denied = await fetch(`${origin}/api/leads/${lead.id}/follow-ups/${result.contact.id}/attachment`, { headers: { Authorization: `Bearer ${agentToken}` } });
    assert.equal(denied.status, 403);
    const twice = new FormData(); twice.append('payload', JSON.stringify({ ...payload, idempotencyKey: 'http_two_files_001' }));
    twice.append('attachment', new Blob(['%PDF-1.7'], { type: 'application/pdf' }), 'one.pdf');
    twice.append('attachment', new Blob(['%PDF-1.7'], { type: 'application/pdf' }), 'two.pdf');
    assert.equal((await fetch(`${origin}/api/leads/${lead.id}/follow-ups`, { method: 'POST', headers, body: twice })).status, 400);
    const big = new FormData(); big.append('payload', JSON.stringify({ ...payload, idempotencyKey: 'http_big_file_001' }));
    big.append('attachment', new Blob([Buffer.alloc(10 * 1024 * 1024 + 1)], { type: 'application/pdf' }), 'big.pdf');
    assert.equal((await fetch(`${origin}/api/leads/${lead.id}/follow-ups`, { method: 'POST', headers, body: big })).status, 413);
    assert.equal(await db.leadfollowup.count({ where: { leadId: lead.id } }), 1);
    // Use the compiled existing frontend against this temporary API/database, not the user's records.
    const frontend = path.resolve(root, '../loope-crm-frontend');
    child = spawn(process.execPath, ['.output/server/index.mjs'], { cwd: frontend, windowsHide: true,
      env: { ...process.env, PORT: '3196', HOST: '127.0.0.1', NUXT_PUBLIC_API_BASE: `${origin}/api`, NUXT_PUBLIC_SOCKET_URL: origin }, stdio: 'ignore' });
    for (let i = 0; i < 80; i++) {
      try { if ((await fetch('http://127.0.0.1:3196/leads')).ok) break; } catch {}
      await new Promise(resolve => setTimeout(resolve, 250));
      if (i === 79) throw new Error('Temporary browser frontend did not start');
    }
    const { chromium } = require('C:/Users/Looppe/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
    browser = await chromium.launch({ headless: true, channel: 'msedge' });
    const page = await browser.newPage({ viewport: { width: 1440, height: 1100 }, timezoneId: 'UTC' });
    const errors = []; page.on('pageerror', err => errors.push(err.message));
    await page.addInitScript(({ token, user }) => {
      localStorage.setItem('loope_auth_token', token); localStorage.setItem('loope_auth_user', JSON.stringify(user)); localStorage.setItem('loope_active_branch_id', user.branchId);
    }, { token, user: { id: user.id, name: user.name, role: 'SUPER', branchId: user.branchId } });
    await page.goto(`http://127.0.0.1:3196/leads/${lead.id}`);
    await page.getByRole('heading', { name: 'Browser lifecycle review' }).waitFor();
    assert.equal(await page.getByText(/^(B2B|B2C)$/).count(), 0);
    await page.getByRole('button', { name: 'Schedule follow-up', exact: true }).click();
    assert.equal(await page.locator('select:not([aria-label]):visible').count(), 0);
    assert.equal(await page.getByText('Follow-up Type', { exact: true }).count(), 0);
    assert.equal(await page.locator('textarea:visible, input[type="datetime-local"]:visible, input[type="file"]:visible').count(), 0);
    assert.equal(await page.locator('input[type="date"]:visible').count(), 1);
    await page.locator('input[type="date"]').fill(today);
    await page.getByRole('button', { name: 'Save Follow-up', exact: true }).click();
    await page.getByRole('heading', { name: 'Add Follow-up', exact: true }).waitFor({ state: 'hidden' });
    await page.getByText(`Today · ${today}`, { exact: true }).waitFor();
    assert.equal(await page.getByText('Status Updated', { exact: true }).count(), 0, 'Linked system status events appear once');
    const screenshotDir = path.join(root, '.local');
    const quoteHistory = page.locator('[data-quote-history]');
    await quoteHistory.getByText('No quotations available for this lead.', { exact: true }).waitFor();
    const followHistoryBox = await page.locator('[data-follow-up-history]').boundingBox();
    const quoteHistoryBox = await quoteHistory.boundingBox();
    assert.ok(Math.abs(followHistoryBox.y - quoteHistoryBox.y) < 2, 'History cards align side by side on desktop');
    assert.ok(quoteHistoryBox.x > followHistoryBox.x + followHistoryBox.width, 'Quote History sits beside Follow-up History');
    assert.ok(Math.abs(followHistoryBox.width / (followHistoryBox.width + quoteHistoryBox.width) - 0.65) < 0.01, 'History uses a 65:35 width ratio inside the main column');
    const mainBounds = await page.locator('[data-lead-info-row]').boundingBox();
    assert.ok(quoteHistoryBox.x + quoteHistoryBox.width <= mainBounds.x + mainBounds.width + 1, 'Right sidebar remains empty below Associated Deals');
    const pipelineStage = await db.pipelinestage.create({ data: { name: 'History fixture', order: 1, probability: 20, branchId: user.branchId } });
    const quoteDeal = await db.deal.create({ data: { title: 'Lead quote history fixture', leadId: lead.id, ownerId: user.id,
      stageId: pipelineStage.id, branchId: user.branchId, currency: 'AED' } });
    for (let index = 1; index <= 7; index++) await db.quote.create({ data: { quoteNumber: `QT-HISTORY-${index}`, dealId: quoteDeal.id,
      createdById: user.id, branchId: user.branchId, status: index === 7 ? 'ACCEPTED' : 'DRAFT', totalAmount: index * 100,
      createdAt: new Date(`2026-10-${String(index + 10).padStart(2, '0')}T10:00:00Z`) } });
    const unrelatedLead = await service.createLead({ company: 'Unrelated quote fixture', phone: '0500002090' }, user);
    const unrelatedDeal = await db.deal.create({ data: { title: 'Unrelated deal', leadId: unrelatedLead.id, ownerId: user.id, stageId: pipelineStage.id, branchId: user.branchId } });
    await db.quote.create({ data: { quoteNumber: 'QT-UNRELATED', dealId: unrelatedDeal.id, createdById: user.id, branchId: user.branchId } });
    await db.quote.create({ data: { quoteNumber: 'QT-OTHER-BRANCH', dealId: quoteDeal.id, createdById: user.id, branchId: 'branch-1' } });
    assert.equal((await fetch(`${origin}/api/quotes?leadId=${lead.id}`, { headers: { Authorization: `Bearer ${agentToken}` } })).status, 403);
    await page.reload();
    await quoteHistory.getByRole('link').first().waitFor();
    assert.equal(await quoteHistory.locator('[data-quote-history-entry]').count(), 5);
    assert.ok((await quoteHistory.innerText()).includes('AED'));
    assert.equal((await quoteHistory.getByRole('link').first().innerText()).includes('QT-HISTORY-7'), true);
    assert.match(await quoteHistory.getByRole('link').first().getAttribute('href'), /^\/quotes\//);
    await quoteHistory.getByRole('button', { name: 'Show more quotes', exact: true }).click();
    await quoteHistory.getByRole('button', { name: 'Show more quotes', exact: true }).waitFor({ state: 'hidden' });
    assert.equal(await quoteHistory.locator('[data-quote-history-entry]').count(), 7);
    assert.equal((await quoteHistory.innerText()).includes('QT-UNRELATED'), false);
    assert.equal((await quoteHistory.innerText()).includes('QT-OTHER-BRANCH'), false);
    assert.equal(await page.getByRole('heading', { name: 'Follow-up History', exact: true }).count(), 1);
    assert.equal(await page.getByRole('button', { name: /Log Activity|Change Stage/ }).count(), 0);
    const summary = page.locator('[data-follow-up-summary]');
    assert.equal((await summary.locator('[data-follow-up-total]').innerText()).trim(), '1 total');
    assert.equal((await summary.locator('[data-follow-up-channel="CALL"] [data-channel-count]').innerText()).trim(), '1');
    for (const channel of ['WHATSAPP', 'MEETING', 'EMAIL']) assert.equal((await summary.locator(`[data-follow-up-channel="${channel}"] [data-channel-count]`).innerText()).trim(), '0');
    const infoRow = await page.locator('[data-lead-info-row]').boundingBox();
    const infoCard = await page.locator('[data-lead-info-row] > div').first().boundingBox();
    assert.ok(infoCard.width < infoRow.width * 0.51 && infoCard.width > infoRow.width * 0.4);
    await page.screenshot({ path: path.join(screenshotDir, 'lead-lifecycle-detail.png'), fullPage: true });
    await page.getByRole('button', { name: 'Log follow-up', exact: true }).click();
    assert.equal(await page.getByText('Follow-up Type', { exact: true }).count(), 0);
    assert.equal(await page.locator('select:not([aria-label]):visible').count(), 1);
    assert.equal(await page.locator('select:not([aria-label]):visible').inputValue(), 'CALL');
    await page.locator('input[type="datetime-local"]').fill('2026-10-20T14:00');
    await page.locator('textarea:visible').fill('Browser completed follow-up');
    await page.locator('input[type="file"]').setInputFiles({ name: 'browser.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.7\nBrowser test') });
    await page.screenshot({ path: path.join(screenshotDir, 'lead-lifecycle-contact.png'), fullPage: true });
    await page.getByRole('button', { name: 'Save Follow-up', exact: true }).click();
    await page.getByRole('heading', { name: 'Add Follow-up' }).waitFor({ state: 'hidden' });
    await page.getByText('Browser completed follow-up', { exact: true }).waitFor();
    assert.equal((await summary.locator('[data-follow-up-total]').innerText()).trim(), '2 total');
    for (const channel of ['WHATSAPP', 'MEETING', 'EMAIL']) {
      const current = await service.getLeadById(lead.id, user);
      await service.completeFollowUp(lead.id, { channel, occurredAt: '2026-10-20T10:00:00+04:00', notes: `${channel} summary fixture`,
        idempotencyKey: `summary_contact_${channel}`, expectedScheduleRevision: current.scheduleRevision }, user);
    }
    await page.reload();
    await summary.locator('[data-follow-up-total]').filter({ hasText: '5 total' }).waitFor();
    assert.equal((await summary.locator('[data-follow-up-channel="CALL"] [data-channel-count]').innerText()).trim(), '2');
    for (const channel of ['WHATSAPP', 'MEETING', 'EMAIL']) assert.equal((await summary.locator(`[data-follow-up-channel="${channel}"] [data-channel-count]`).innerText()).trim(), '1');
    await page.screenshot({ path: path.join(screenshotDir, 'follow-up-summary-detail.png'), fullPage: true });
    assert.equal(await page.getByText('FOLLOW_UP → QUALIFIED', { exact: true }).count(), 0, 'Contact stage change is grouped within its contact entry');
    await page.getByRole('button').filter({ hasText: 'Browser completed follow-up' }).click();
    await page.getByRole('button', { name: 'browser.pdf', exact: true }).waitFor();
    assert.equal((await db.lead.findUnique({ where: { id: lead.id } })).status, 'QUALIFIED');
    const countBeforeNote = await db.leadfollowup.count({ where: { leadId: lead.id } });
    // Internal-note records remain supported and visible, independently of the contact form.
    const beforeNote = await service.getLeadById(lead.id, user);
    const noteResponse = await fetch(`${origin}/api/leads/${lead.id}/notes`, { method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify({ notes: 'Browser internal note',
        idempotencyKey: 'browser_internal_note_01', expectedRevision: beforeNote.revision }) });
    assert.equal(noteResponse.status, 201);
    await page.reload();
    await page.getByText('Browser internal note', { exact: true }).waitFor();
    assert.equal(await db.leadfollowup.count({ where: { leadId: lead.id } }), countBeforeNote);
    assert.equal((await summary.locator('[data-follow-up-total]').innerText()).trim(), '5 total');
    const stage = async (value, reason) => {
      const response = page.waitForResponse(r => r.url().endsWith(`/api/leads/${lead.id}/status`) && r.request().method() === 'PATCH');
      await page.getByRole('combobox', { name: 'Change status for Browser lifecycle review', exact: true }).selectOption(value);
      if (!['LOST', 'ARCHIVED', 'FOLLOW_UP'].includes(value)) { await response; return; }
      if (reason) await page.locator('textarea:visible').fill(reason);
      await page.getByRole('button', { name: 'Save Stage', exact: true }).click();
      await page.getByRole('heading', { name: 'Update Lead Stage', exact: true }).waitFor({ state: 'hidden' });
      await response;
    };
    await stage('LOST', 'Browser lost reason'); await stage('CONTACTED');
    await stage('ARCHIVED', 'Browser archive reason'); await stage('NEW');
    const selector = () => page.getByRole('combobox', { name: 'Change status for Browser lifecycle review', exact: true });
    const stageResponse = () => page.waitForResponse(response => response.url().endsWith(`/api/leads/${lead.id}/status`) && response.request().method() === 'PATCH');
    let updatedResponse = stageResponse();
    await selector().selectOption('CONTACTED');
    await updatedResponse;
    assert.equal((await db.lead.findUnique({ where: { id: lead.id } })).status, 'CONTACTED');
    // Inline list selection must not follow the row link or skip required closure inputs.
    await page.goto('http://127.0.0.1:3196/leads');
    assert.equal(await page.getByText(/^(B2B|B2C)$/).count(), 0);
    await page.getByRole('button', { name: 'New Lead', exact: true }).click();
    await page.getByText('Lead Name', { exact: true }).waitFor();
    assert.equal(await page.getByText('Lead Type', { exact: true }).count(), 0);
    assert.equal(await page.locator('option[value="PERSON"], option[value="COMPANY"]').count(), 0);
    await page.getByPlaceholder('Customer or company name', { exact: true }).fill('Untyped browser fixture');
    await page.getByPlaceholder('050 000 1001 or +971500001001', { exact: true }).fill('0500002011');
    const captureRequest = page.waitForRequest(request => request.url().endsWith('/api/leads') && request.method() === 'POST');
    await page.getByRole('button', { name: 'Create Lead', exact: true }).click();
    assert.equal(Object.hasOwn((await captureRequest).postDataJSON(), 'leadType'), false);
    await page.getByRole('heading', { name: 'Create New Lead', exact: true }).waitFor({ state: 'hidden' });
    assert.equal((await db.lead.findUnique({ where: { branchId_normalizedPhone: { branchId: user.branchId, normalizedPhone: '+971500002011' } } })).leadType, null);
    updatedResponse = stageResponse();
    await selector().selectOption('QUALIFIED');
    await updatedResponse;
    assert.equal(new URL(page.url()).pathname, '/leads');
    assert.equal((await db.lead.findUnique({ where: { id: lead.id } })).status, 'QUALIFIED');
    await selector().selectOption('LOST');
    await page.getByRole('heading', { name: 'Update Lead Stage', exact: true }).waitFor();
    await page.getByRole('button', { name: 'Cancel', exact: true }).click();
    assert.equal((await db.lead.findUnique({ where: { id: lead.id } })).status, 'QUALIFIED');
    updatedResponse = stageResponse();
    await selector().selectOption('NEW');
    await updatedResponse;
    const history = await db.leadstatushistory.findMany({ where: { leadId: lead.id } });
    assert.ok(history.some(x => x.reason === 'Browser lost reason')); assert.ok(history.some(x => x.reason === 'Browser archive reason'));
    // Create >20 records in one column to prove board totals are independent of list pagination.
    for (let i = 0; i < 22; i++) await service.createLead({ company: `Board fixture ${i}`, phone: `+9715000030${String(i).padStart(2, '0')}` }, user);
    await page.goto('http://127.0.0.1:3196/leads?view=kanban');
    await page.getByRole('button', { name: 'Load More', exact: true }).waitFor();
    await page.getByRole('button', { name: 'Load More', exact: true }).click();
    await page.getByRole('button', { name: 'Load More', exact: true }).waitFor({ state: 'hidden' });
    const card = () => page.locator(`[data-lead-card="${lead.id}"]`);
    const columnBody = status => page.getByRole('heading', { name: status, exact: true }).locator('../../..').locator(':scope > div').nth(1);
    const mouseDrag = async (target, position) => {
      const handle = card().getByRole('heading', { name: 'Browser lifecycle review', exact: true });
      await handle.scrollIntoViewIfNeeded();
      await target.scrollIntoViewIfNeeded();
      const originalCard = await card().boundingBox();
      const from = await handle.boundingBox(); const to = await target.boundingBox();
      await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
      const hit = await page.evaluate(({ x, y }) => {
        const element = document.elementFromPoint(x, y);
        return { tag: element?.tagName, text: element?.textContent?.slice(0, 100), card: element?.closest('[data-lead-card]')?.getAttribute('data-lead-card') };
      }, { x: from.x + from.width / 2, y: from.y + from.height / 2 });
      await page.mouse.down();
      await page.mouse.move(to.x + (position?.x ?? to.width / 2), to.y + (position?.y ?? to.height / 2), { steps: 18 });
      const preview = page.locator('[data-lead-drag-preview]');
      try { await preview.waitFor({ timeout: 5000 }); }
      catch (err) {
        await page.screenshot({ path: path.join(screenshotDir, 'kanban-animation-failure.png'), fullPage: true });
        console.log('Pointer start geometry:', JSON.stringify({ from, to, hit, expected: lead.id }));
        throw err;
      }
      const previewBox = await preview.boundingBox();
      const targetStatus = await target.evaluate(element => element.closest('[data-lead-drop-status]').dataset.leadDropStatus);
      const slot = page.locator(`[data-lead-drop-placeholder="${targetStatus}"]`);
      await slot.waitFor();
      const slotBox = await slot.boundingBox();
      assert.ok(Math.abs(previewBox.width - originalCard.width) < 2, 'Drag preview keeps the original card width');
      assert.ok(Math.abs(previewBox.height - originalCard.height) < 2, 'Drag preview is the full original card');
      assert.ok(Math.abs(slotBox.height - originalCard.height) < 2, 'Destination slot matches the complete card height');
      await page.screenshot({ path: path.join(screenshotDir, 'kanban-full-card-drag.png'), fullPage: true });
      await page.mouse.up();
    };
    updatedResponse = page.waitForResponse(response => response.url().endsWith(`/api/leads/${lead.id}/status`) && response.request().method() === 'PATCH');
    // Use real pointer movement with no HTML DataTransfer. Drop on the header,
    // outside the old inner-body-only target.
    await mouseDrag(page.getByRole('heading', { name: 'CONTACTED', exact: true }));
    await updatedResponse;
    assert.equal((await db.lead.findUnique({ where: { id: lead.id } })).status, 'CONTACTED');
    assert.equal(await page.getByRole('heading', { name: 'Update Lead Stage', exact: true }).count(), 0);
    // The empty space near the bottom of a column is also a valid target.
    await mouseDrag(page.locator('[data-lead-drop-status="FOLLOW_UP"]'), { x: 50, y: 370 });
    await page.getByRole('heading', { name: 'Update Lead Stage', exact: true }).waitFor();
    await page.locator('input[type="date"]').fill(today);
    await page.getByRole('button', { name: 'Save Stage', exact: true }).click();
    await page.getByRole('heading', { name: 'Update Lead Stage', exact: true }).waitFor({ state: 'hidden' });
    assert.equal((await db.lead.findUnique({ where: { id: lead.id } })).status, 'FOLLOW_UP');
    // Cancelling a conditional drop leaves the original stage and its schedule intact.
    await mouseDrag(page.getByRole('heading', { name: 'LOST', exact: true }));
    await page.getByRole('heading', { name: 'Update Lead Stage', exact: true }).waitFor();
    await page.getByRole('button', { name: 'Cancel', exact: true }).click();
    assert.equal((await db.lead.findUnique({ where: { id: lead.id } })).status, 'FOLLOW_UP');
    assert.equal(new URL(page.url()).pathname, '/leads');
    await page.screenshot({ path: path.join(screenshotDir, 'lead-lifecycle-board.png'), fullPage: true });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`http://127.0.0.1:3196/leads/${lead.id}`);
    await page.getByRole('heading', { name: 'Browser lifecycle review' }).waitFor();
    await page.screenshot({ path: path.join(screenshotDir, 'lead-lifecycle-mobile.png'), fullPage: true });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), 'Lead detail must fit the mobile viewport');
    assert.deepEqual(errors, []);
    console.log('Actual API and browser checks passed: guarded multipart/downloads, multiple/oversized files, scheduling, completed attachment contact, Lost/Archived reopening, preserved history, independently paged Kanban and mobile layout. Browser timezone was UTC; business dates remained Dubai.');
  } finally {
    if (browser) await browser.close();
    if (child && child.exitCode === null) { child.kill(); await once(child, 'exit'); }
    await new Promise(resolve => { api.close(resolve); api.closeAllConnections(); });
  }
};

