// Explicit integration run: node test/integration/lead-foundation.mysql.js
// Creates and removes only a uniquely named test database on the private local instance.
const fs = require('node:fs');
const path = require('node:path');
const { randomBytes } = require('node:crypto');
const { spawnSync } = require('node:child_process');
const assert = require('node:assert/strict');
const { PrismaClient } = require('@prisma/client');
const { normalizeLeadPhone } = require('../../src/utils/leadPhone');
const { checkLeadPhones } = require('../../scripts/lead-foundation-preflight');

async function main() {
  const root = path.resolve(__dirname, '../..');
  const settings = JSON.parse(fs.readFileSync(path.join(root, '.local/local-test/settings.json'), 'utf8'));
  const name = `crm_lead_foundation_test_${randomBytes(8).toString('hex')}`;
  assert.match(name, /^crm_lead_foundation_test_[a-f0-9]{16}$/);
  const base = `mysql://root:${settings.dbPassword}@127.0.0.1:3319/`;
  const admin = new PrismaClient({ datasources: { db: { url: base + 'mysql' } } });
  let db;
  const privateDirectory = path.join(root, '.local/test-attachments', name);
  process.env.LEAD_ATTACHMENTS_DIRECTORY = privateDirectory;
  process.env.JWT_SECRET = randomBytes(32).toString('hex');
  function cli(args, expected = 0) {
    const result = spawnSync(process.execPath, [require.resolve('prisma/build/index.js'), ...args], { cwd: root, env: { ...process.env, DATABASE_URL: base + name }, encoding: 'utf8', windowsHide: true });
    if (result.status !== expected) throw new Error('Prisma integration step failed: ' + result.stderr + result.stdout);
  }
  try {
    await admin.$executeRawUnsafe(`CREATE DATABASE \`${name}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
    db = new PrismaClient({ datasources: { db: { url: base + name } } });
    cli(['db', 'execute', '--file', 'prisma/migrations/20261022000000_initial_baseline/migration.sql']);
    const phones = ['0502029780', '502029780', '+971502029780', '00971502029780', '971502029780', '+44 20 7946 0958'];
    for (let i = 0; i < phones.length; i++) {
      await db.branch.create({ data: { id: `branch-${i}`, name: `Test ${i}`, code: `T${i}`, color: '#6366f1' } });
      await db.$executeRaw`INSERT INTO \`lead\` (id, company, phone, branchId, updatedAt) VALUES (${`legacy-${i}`}, 'Migration fixture', ${phones[i]}, ${`branch-${i}`}, NOW())`;
    }
    await db.$executeRaw`INSERT INTO \`lead\` (id, company, phone, branchId, updatedAt) VALUES ('conflict', 'Collision fixture', '+971502029780', 'branch-0', NOW())`;
    assert.equal((await checkLeadPhones(db)).issues[0].reason, 'DUPLICATE_PHONE_IN_BRANCH');
    await db.$executeRaw`DELETE FROM \`lead\` WHERE id = 'conflict'`;
    await db.$executeRaw`INSERT INTO \`lead\` (id, company, phone, branchId, updatedAt) VALUES ('invalid', 'Invalid fixture', NULL, 'branch-0', NOW())`;
    assert.equal((await checkLeadPhones(db)).issues[0].reason, 'INVALID_PHONE');
    await db.$executeRaw`DELETE FROM \`lead\` WHERE id = 'invalid'`;
    assert.equal((await checkLeadPhones(db)).issues.length, 0);
    cli(['db', 'execute', '--file', 'prisma/migrations/20261022010000_lead_identity/migration.sql']);
    cli(['db', 'execute', '--file', 'prisma/migrations/20261022020000_lead_lifecycle/migration.sql']);
    cli(['db', 'execute', '--file', 'prisma/migrations/20261023000000_poc/migration.sql']);
    for (let i = 0; i < phones.length; i++) {
      const lead = await db.lead.findUnique({ where: { id: `legacy-${i}` } });
      assert.equal(lead.phone, normalizeLeadPhone(phones[i]));
      assert.equal(lead.normalizedPhone, lead.phone);
      assert.equal(lead.createdById, null);
      assert.equal(lead.leadType, null);
    }
    cli(['migrate', 'diff', '--from-schema-datasource', 'prisma/schema.prisma', '--to-schema-datamodel', 'prisma/schema.prisma', '--exit-code']);
    process.env.DATABASE_URL = base + name;
    const actor = await db.user.create({ data: { id: 'actor', name: 'Test Owner', email: 'owner@example.test', passwordHash: 'not-used-for-sign-in', role: 'SUPER' } });
    const agent = await db.user.create({ data: { id: 'agent', name: 'Test Agent', email: 'agent@example.test', passwordHash: 'not-used-for-sign-in', role: 'AGENT', branchId: 'branch-0' } });
    const user = { ...actor, branchId: 'branch-0' };
    const service = require('../../src/services/lead.service');
    const lead = await service.createLead({ company: 'Identity fixture', phone: '0500002001' }, user);
    assert.equal(lead.leadType, null);
    assert.equal(lead.createdById, actor.id);
    assert.equal(lead.assignedToId, actor.id);
    assert.equal(await db.customer.count(), 0);
    assert.equal(await db.activity.count({ where: { leadId: lead.id } }), 1);
    await assert.rejects(service.createLead({ company: 'Duplicate fixture', phone: '+971500002001' }, user), { statusCode: 409 });
    const other = await service.createLead({ company: 'Other branch fixture', phone: '0500002001', branchId: 'branch-1' }, user);
    assert.equal(other.branchId, 'branch-1');
    await assert.rejects(service.updateLead(lead.id, { createdById: agent.id }, user), { statusCode: 400 });
    await service.updateLead(lead.id, { assignedToId: agent.id, status: 'CONTACTED' }, user);
    assert.equal((await db.lead.findUnique({ where: { id: lead.id } })).createdById, actor.id);
    assert.equal(await db.activity.count({ where: { leadId: lead.id } }), 2);
    const own = await service.getLeads({ page: 1, limit: 20 }, agent);
    assert.ok(own.leads.every(item => item.assignedToId === agent.id));
    await assert.rejects(service.deleteLead(lead.id, user), { statusCode: 403 });
    const results = await Promise.allSettled([1, 2].map(() => service.createLead({ company: 'Race fixture', phone: '0500002002' }, user)));
    assert.equal(results.filter(result => result.status === 'fulfilled').length, 1);
    assert.equal(results.find(result => result.status === 'rejected').reason.statusCode, 409);
    const race = await db.lead.findUnique({ where: { branchId_normalizedPhone: { branchId: 'branch-0', normalizedPhone: '+971500002002' } } });
    assert.equal(await db.activity.count({ where: { leadId: race.id } }), 1);
    await assert.rejects(service.createLead({ company: 'Rollback fixture', phone: '0500002003' }, { ...user, id: 'missing-user' }));
    assert.equal(await db.lead.count({ where: { normalizedPhone: '+971500002003' } }), 0);
    const { dubaiDay, dateKey } = require('../../src/utils/leadLifecycle');
    const today = dubaiDay();
    const tomorrow = new Date(new Date(`${today}T00:00Z`).getTime() + 86400000).toISOString().slice(0, 10);
    let item = await service.createLead({ company: 'Lifecycle fixture', phone: '0500002004' }, user);
    assert.equal(await db.leadstatushistory.count({ where: { leadId: item.id, source: 'CAPTURE' } }), 1);
    assert.equal(await db.leadstatushistory.count({ where: { source: 'LEGACY' } }), phones.length);
    await service.changeLeadStatus(item.id, 'QUALIFIED', user);
    await service.changeLeadStatus(item.id, 'NEW', user);
    item = await service.changeLeadStatus(item.id, 'FOLLOW_UP', user, { nextFollowUpDate: today });
    assert.equal(await db.leadfollowup.count({ where: { leadId: item.id } }), 0);
    const scheduledAt = item.followUpScheduledAt.toISOString();
    const scheduleVersion = item.scheduleRevision;
    item = await service.updateLead(item.id, { notes: 'Unrelated edit', nextFollowUpDate: today }, user);
    assert.equal(item.followUpScheduledAt.toISOString(), scheduledAt);
    assert.equal(item.scheduleRevision, scheduleVersion);
    await assert.rejects(service.changeLeadStatus(item.id, 'LOST', user), { statusCode: 400 });
    item = await service.changeLeadStatus(item.id, 'LOST', user, { closureReason: 'No budget' });
    assert.equal(item.nextFollowUpDate, null);
    const contact = (key, version = item.scheduleRevision, extra = {}) => ({ channel: 'WHATSAPP', occurredAt: '2026-10-20T08:00:00+04:00', notes: 'Discussed the requirement', idempotencyKey: key, expectedScheduleRevision: version, ...extra });
    await assert.rejects(service.completeFollowUp(item.id, contact('closed_request_0001'), user), { statusCode: 400 });
    item = await service.changeLeadStatus(item.id, 'FOLLOW_UP', user, { nextFollowUpDate: today });
    assert.equal(item.closureReason, null);
    assert.equal((await db.leadstatushistory.findFirst({ where: { leadId: item.id, toStatus: 'LOST' } })).reason, 'No budget');
    const oldVersion = item.scheduleRevision;
    item = await service.changeLeadStatus(item.id, 'FOLLOW_UP', user, { nextFollowUpDate: tomorrow });
    item = await service.changeLeadStatus(item.id, 'FOLLOW_UP', user, { nextFollowUpDate: today });
    await assert.rejects(service.completeFollowUp(item.id, contact('stale_request_0001', oldVersion), user), { statusCode: 409 });
    await assert.rejects(service.updateLead(item.id, { notes: 'Stale edit', expectedRevision: item.revision - 1 }, user), { statusCode: 409 });
    const pdf = { originalname: 'call.pdf', mimetype: 'application/pdf', buffer: Buffer.from('%PDF-1.7\nprivate test fixture') };
    const payload = contact('same_day_request_01', item.scheduleRevision, { nextFollowUpDate: today });
    const saved = await service.completeFollowUp(item.id, payload, user, pdf);
    assert.equal(saved.lead.status, 'FOLLOW_UP');
    assert.equal(dateKey(saved.lead.nextFollowUpDate), today);
    assert.equal(saved.lead.scheduleRevision, item.scheduleRevision + 1);
    assert.deepEqual(await service.completeFollowUp(item.id, payload, user, pdf), saved);
    await assert.rejects(service.completeFollowUp(item.id, { ...payload, notes: 'Changed payload' }, user, pdf), { statusCode: 409 });
    assert.equal(await db.leadfollowup.count({ where: { leadId: item.id } }), 1);
    const file = await service.getFollowUpAttachment(item.id, saved.contact.id, user);
    assert.equal(fs.readFileSync(file.path).toString(), pdf.buffer.toString());
    assert.equal(fs.readdirSync(privateDirectory).length, 1);
    const beforeNotes = await service.getLeadById(item.id, user);
    const note = { notes: 'Internal context, not a customer contact', idempotencyKey: 'internal_note_0001', expectedRevision: beforeNotes.revision };
    const noteResult = await service.addNote(item.id, note, user);
    assert.deepEqual(await service.addNote(item.id, note, user), noteResult);
    await assert.rejects(service.addNote(item.id, { ...note, notes: 'Different note' }, user), { statusCode: 409 });
    await assert.rejects(service.addNote(item.id, { ...note, idempotencyKey: 'denied_note_000001' }, agent), { statusCode: 403 });
    assert.equal(await db.leadfollowup.count({ where: { leadId: item.id } }), 1);
    await assert.rejects(service.getFollowUpAttachment(other.id, saved.contact.id, user), { statusCode: 404 });
    await assert.rejects(service.getFollowUpAttachment(item.id, saved.contact.id, agent), { statusCode: 403 });
    item = await service.getLeadById(item.id, user);
    assert.equal(JSON.stringify(item).includes('storageName'), false);
    assert.equal(JSON.stringify(item).includes('fingerprint'), false);
    assert.equal(item.followUps.length, 1);
    const simultaneous = await Promise.allSettled(['first_request_0001', 'second_request_001'].map(key => service.completeFollowUp(item.id, contact(key, item.scheduleRevision), user)));
    assert.equal(simultaneous.filter(x => x.status === 'fulfilled').length, 1);
    assert.equal(simultaneous.find(x => x.status === 'rejected').reason.statusCode, 409);
    item = await service.getLeadById(item.id, user);
    assert.equal(item.status, 'QUALIFIED'); assert.equal(item.nextFollowUpDate, null); assert.equal(item.followUps.length, 2);
    const duplicatePayload = contact('parallel_replay_001', item.scheduleRevision);
    const retries = await Promise.all([1, 2].map(() => service.completeFollowUp(item.id, duplicatePayload, user)));
    assert.deepEqual(retries[0], retries[1]);
    assert.equal(await db.leadfollowup.count({ where: { leadId: item.id } }), 3);
    item = await service.getLeadById(item.id, user);
    await assert.rejects(service.completeFollowUp(item.id, contact('rollback_request_01', item.scheduleRevision), { ...user, id: 'missing-user' }, pdf));
    assert.equal((await db.lead.findUnique({ where: { id: item.id } })).revision, item.revision);
    assert.equal(await db.leadfollowup.count({ where: { leadId: item.id } }), 3);
    assert.equal(fs.readdirSync(privateDirectory).length, 1);
    console.log('Lifecycle MySQL checks passed: legacy snapshots, six stages, closure/reopen history, schedule stability and away/back revisions, concurrent completion, idempotent retries, private attachment ownership, atomic rollback and file cleanup.');
    if (process.argv.includes('--browser')) await require('./lead-lifecycle-browser')({ db, user, service, today, root });
    console.log('MySQL integration passed: populated migration/backfill, schema agreement, immutable creator, atomic audit, no automatic customer, assignment, scoped reads, concurrent duplicates and rollback.');
  } finally {
    if (db) await db.$disconnect();
    assert.match(name, /^crm_lead_foundation_test_[a-f0-9]{16}$/);
    await admin.$executeRawUnsafe(`DROP DATABASE IF EXISTS \`${name}\``);
    await admin.$disconnect();
    if (fs.existsSync(privateDirectory)) {
      assert.equal(path.dirname(privateDirectory), path.join(root, '.local/test-attachments'));
      for (const file of fs.readdirSync(privateDirectory)) {
        assert.match(file, /^[a-f0-9-]{36}\.pdf$/);
        fs.unlinkSync(path.join(privateDirectory, file));
      }
      fs.rmdirSync(privateDirectory);
    }
  }
}

main().catch(err => { console.error(err.code === 'ERR_ASSERTION' ? err.stack : err.message); process.exitCode = 1; });
