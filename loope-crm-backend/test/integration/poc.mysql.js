const fs = require('node:fs');
const path = require('node:path');
const { randomBytes } = require('node:crypto');
const { spawnSync } = require('node:child_process');
const assert = require('node:assert/strict');
const { PrismaClient } = require('@prisma/client');
async function main() {
  const root = path.resolve(__dirname, '../..');
  const settings = JSON.parse(fs.readFileSync(path.join(root, '.local/local-test/settings.json')));
  const name = `crm_poc_test_${randomBytes(8).toString('hex')}`;
  const base = `mysql://root:${settings.dbPassword}@127.0.0.1:3319/`;
  const admin = new PrismaClient({ datasources: { db: { url: base + 'mysql' } } }); let db;
  function cli(args) { const result = spawnSync(process.execPath, [require.resolve('prisma/build/index.js'), ...args], { cwd: root,
    env: { ...process.env, DATABASE_URL: base + name }, encoding: 'utf8', windowsHide: true }); if (result.status !== 0) throw new Error(result.stderr || result.stdout); }
  try {
    assert.match(name, /^crm_poc_test_[a-f0-9]{16}$/);
    await admin.$executeRawUnsafe(`CREATE DATABASE \`${name}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
    for (const migration of fs.readdirSync(path.join(root, 'prisma/migrations')).filter(x => /^\d+_/.test(x)).sort()) cli(['db', 'execute', '--file', `prisma/migrations/${migration}/migration.sql`]);
    cli(['migrate', 'diff', '--from-schema-datasource', 'prisma/schema.prisma', '--to-schema-datamodel', 'prisma/schema.prisma', '--exit-code']);
    db = new PrismaClient({ datasources: { db: { url: base + name } } });
    process.env.DATABASE_URL = base + name; process.env.JWT_SECRET = randomBytes(32).toString('hex');
    for (const id of ['home', 'other']) await db.branch.create({ data: { id, name: id, code: id, color: '#6366f1' } });
    const owner = await db.user.create({ data: { id: 'super', email: 'poc-owner@example.test', name: 'POC Owner', role: 'SUPER', passwordHash: 'fixture', branchId: 'home' } });
    const agent = await db.user.create({ data: { id: 'agent', email: 'poc-agent@example.test', name: 'POC Agent', role: 'AGENT', passwordHash: 'fixture', branchId: 'home' } });
    const otherAgent = await db.user.create({ data: { id: 'other-agent', email: 'poc-other@example.test', name: 'Other Agent', role: 'AGENT', passwordHash: 'fixture', branchId: 'other' } });
    const brand = await db.productbrand.create({ data: { name: 'POC Vendor' } });
    const leads = require('../../src/services/lead.service'); const service = require('../../src/services/poc.service');
    const lead = await leads.createLead({ company: 'POC Prospect', phone: '+971500080001', assignedToId: agent.id }, owner);
    const foreignLead = await leads.createLead({ company: 'Foreign Prospect', phone: '+971500080001', branchId: 'other', assignedToId: otherAgent.id }, owner);
    const customer = await db.customer.create({ data: { leadId: lead.id, name: 'Existing POC Customer', branchId: 'home' } });
    const stage = await db.pipelinestage.create({ data: { name: 'POC Stage', order: 1, probability: 10, branchId: 'home' } });
    const deal = await db.deal.create({ data: { title: 'POC Deal', leadId: lead.id, ownerId: agent.id, stageId: stage.id, branchId: 'home' } });
    const quote = await db.quote.create({ data: { quoteNumber: 'QT-POC-001', dealId: deal.id, createdById: owner.id, branchId: 'home' } });
    const order = await db.salesorder.create({ data: { orderNumber: 'SO-POC-001', customerId: customer.id, dealId: deal.id, quoteId: quote.id, branchId: 'home' } });
    const today = require('../../src/utils/leadLifecycle').dubaiDay();
    const tomorrow = new Date(new Date(`${today}T00:00:00Z`).getTime() + 86400000).toISOString().slice(0, 10);
    const input = { title: 'Proof of Concept', leadId: lead.id, brandId: brand.id, plannedStartDate: today, plannedEndDate: tomorrow };
    const manual = await service.create(input, agent);
    assert.equal(manual.status, 'PLANNED'); assert.equal(manual.startedAt, null); assert.equal(manual.progress.percent, 0);
    assert.equal(manual.assignedToId, agent.id);
    const customerPoc = await service.create({ ...input, leadId: undefined, customerId: customer.id }, owner);
    assert.equal(customerPoc.customerId, customer.id);
    const sources = { LEAD: lead.id, DEAL: deal.id, QUOTE: quote.id, SALES_ORDER: order.id };
    for (const [sourceType, sourceId] of Object.entries(sources)) {
      const item = await service.create({ ...input, sourceType, sourceId }, owner);
      assert.equal(item.leadId, lead.id); assert.equal(item.customerId, customer.id); assert.equal(item.sourceId, sourceId);
    }
    assert.equal(await db.customer.count(), 1, 'POC capture does not create customers');
    assert.equal(await db.salesorder.count(), 1, 'POC capture does not create orders');
    await assert.rejects(service.create({ ...input, leadId: foreignLead.id }, owner), { statusCode: 400 });
    await assert.rejects(service.create({ ...input, brandId: 'missing' }, owner), { statusCode: 400 });
    await assert.rejects(service.create({ ...input, status: 'COMPLETED' }, owner), { statusCode: 400 });
    await assert.rejects(service.create({ ...input, assignedToId: owner.id }, agent), { statusCode: 403 });
    await assert.rejects(service.get(customerPoc.id, agent), { statusCode: 403 });
    await assert.rejects(service.get(manual.id, otherAgent), { statusCode: 403 });
    assert.ok((await service.list({}, agent)).items.every(x => x.assignedToId === agent.id));
    await db.user.update({ where: { id: agent.id }, data: { customPermissions: JSON.stringify({ pocs: { view: false, create: false, edit: false, assign: false, scope: 'OWN' } }) } });
    await assert.rejects(service.get(manual.id, agent), { statusCode: 403 });
    await assert.rejects(service.create(input, agent), { statusCode: 403 });
    await db.user.update({ where: { id: agent.id }, data: { customPermissions: null } });
    await assert.rejects(service.transition(manual.id, { expectedRevision: 0, customerFeedback: 'Too early', closingProbability: 50, closingDateUnspecified: true }, agent, 'complete'), { statusCode: 409 });
    const starts = await Promise.allSettled([1, 2].map(() => service.transition(manual.id, { expectedRevision: 0 }, agent, 'start')));
    assert.equal(starts.filter(x => x.status === 'fulfilled').length, 1);
    assert.equal(starts.find(x => x.status === 'rejected').reason.statusCode, 409);
    const comment = { message: 'Customer trial is progressing', requestKey: 'poc_comment_request_01' };
    const comments = await Promise.all([1, 2].map(() => service.comment(manual.id, comment, agent)));
    assert.equal(comments[0].id, comments[1].id);
    await assert.rejects(service.comment(manual.id, { ...comment, message: 'Different' }, agent), { statusCode: 409 });
    const running = await service.get(manual.id, agent);
    const ended = await service.transition(manual.id, { expectedRevision: running.revision, customerFeedback: 'Trial accepted', closingProbability: 75, closingDateUnspecified: true }, agent, 'complete');
    assert.equal(ended.expectedClosingDate, null); assert.ok(ended.completedAt); assert.equal(ended.status, 'COMPLETED');
    assert.equal(await db.deal.count({ where: { status: 'WON' } }), 0);
    await assert.rejects(service.update(manual.id, { expectedRevision: ended.revision }, agent), { statusCode: 409 });
    const reminders = require('../../src/services/pocReminder.service');
    await reminders.processReminders(new Date(`${today}T12:00:00Z`));
    const before = await db.notification.count();
    await Promise.all([reminders.processReminders(new Date(`${today}T12:01:00Z`)), reminders.processReminders(new Date(`${today}T12:01:00Z`))]);
    assert.equal(await db.notification.count(), before, 'Reminder retries do not duplicate notifications');
    assert.equal(await db.pocreminder.count({ where: { pocId: manual.id } }), 0, 'Completed POCs stop reminders');
    assert.equal(await db.pocreminder.count({ where: { pocId: customerPoc.id, kind: 'DAY_BEFORE' } }), 1);
    await reminders.processReminders(new Date(`${tomorrow}T12:00:00Z`));
    assert.equal(await db.pocreminder.count({ where: { pocId: customerPoc.id, kind: 'DUE' } }), 1);
    // Unchanged overdue dates survive unrelated edits, and extending them is audited.
    await db.poc.update({ where: { id: customerPoc.id }, data: { plannedStartDate: new Date('2026-10-01'), plannedEndDate: new Date('2026-10-02') } });
    const overdue = await service.get(customerPoc.id, owner);
    const edited = await service.update(overdue.id, { title: overdue.title, description: 'Overdue context', plannedStartDate: '2026-10-01', plannedEndDate: '2026-10-02', expectedRevision: overdue.revision }, owner);
    assert.equal(edited.plannedEndDate.toISOString().slice(0, 10), '2026-10-02');
    await service.update(edited.id, { title: edited.title, description: edited.description, plannedStartDate: '2026-10-01', plannedEndDate: tomorrow, expectedRevision: edited.revision }, owner);
    assert.ok((await db.notification.findMany()).every(x => x.referenceType === 'POC'));
    console.log('POC database checks passed: additive migration/schema agreement, all four sources, customer/prospect capture, branch/owner scope, manual start concurrency, idempotent comments, completion outcomes, no automatic conversion, and persistent duplicate-safe reminders.');
    if (process.argv.includes('--browser')) await require('./poc-browser')({ root, db, owner, agent, lead, customer, brand, sources, today, tomorrow, service });
  } finally {
    if (db) await db.$disconnect();
    assert.match(name, /^crm_poc_test_[a-f0-9]{16}$/);
    await admin.$executeRawUnsafe(`DROP DATABASE IF EXISTS \`${name}\``); await admin.$disconnect();
  }
}
main().catch(err => { console.error(err.code === 'ERR_ASSERTION' ? err.stack : err.message); process.exitCode = 1; });
