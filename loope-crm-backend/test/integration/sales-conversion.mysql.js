// Explicit integration run: node test/integration/sales-conversion.mysql.js
// Restores the latest local backup into a uniquely named disposable database, applies pending
// migrations there, checks the backfill, and exercises conversion/Sent rules against real MySQL.
// The disposable database is always dropped. crm_local is never modified by this script.
const fs = require('node:fs');
const path = require('node:path');
const { randomBytes } = require('node:crypto');
const { spawnSync } = require('node:child_process');
const assert = require('node:assert/strict');
const { PrismaClient } = require('@prisma/client');

async function main() {
  const root = path.resolve(__dirname, '../..');
  const settings = JSON.parse(fs.readFileSync(path.join(root, '.local/local-test/settings.json'), 'utf8'));
  const { folder, inventory } = JSON.parse(fs.readFileSync(path.join(root, '.local/sales-conversion-backup.json'), 'utf8'));
  const name = `crm_sales_conversion_test_${randomBytes(8).toString('hex')}`;
  assert.match(name, /^crm_sales_conversion_test_[a-f0-9]{16}$/);
  const base = `mysql://root:${settings.dbPassword}@127.0.0.1:3319/`;
  const mysqlEnv = { ...process.env, MYSQL_PWD: settings.dbPassword };
  const mysqlArgs = ['--no-defaults', '--host=127.0.0.1', '--port=3319', '--user=root'];
  const admin = new PrismaClient({ datasources: { db: { url: base + 'mysql' } } });
  const cli = (args, expected = 0) => {
    const result = spawnSync(process.execPath, [require.resolve('prisma/build/index.js'), ...args], { cwd: root, env: { ...process.env, DATABASE_URL: base + name }, encoding: 'utf8', windowsHide: true });
    if (result.status !== expected) throw new Error('Prisma step failed: ' + result.stderr + result.stdout);
    return result.stdout;
  };
  let db;
  try {
    await admin.$executeRawUnsafe(`CREATE DATABASE \`${name}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
    const restore = spawnSync(path.join(settings.mysqlBin, 'mysql.exe'), [...mysqlArgs, name],
      { env: mysqlEnv, input: fs.readFileSync(path.join(folder, 'crm_local.sql')), windowsHide: true, maxBuffer: 1 << 28 });
    if (restore.status !== 0) throw new Error('Restore failed: ' + restore.stderr);
    db = new PrismaClient({ datasources: { db: { url: base + name } } });

    // Snapshot before the migration, using raw SQL because the new columns do not exist yet.
    const before = await db.$queryRawUnsafe(`SELECT l.id, l.status, l.nextFollowUpDate, l.revision,
      (SELECT MIN(so.createdAt) FROM customer c JOIN salesorder so ON so.customerId = c.id WHERE c.leadId = l.id) AS firstOrderAt FROM \`lead\` l`);
    const historyBefore = Number((await db.$queryRawUnsafe('SELECT COUNT(*) AS n FROM leadstatushistory'))[0].n);

    console.log(cli(['migrate', 'deploy']).split('\n').filter(l => /migration|applied/i.test(l)).join('\n'));
    cli(['migrate', 'diff', '--from-schema-datasource', 'prisma/schema.prisma', '--to-schema-datamodel', 'prisma/schema.prisma', '--exit-code']);

    // Backfill: nothing deleted, counts unchanged, converted markers match real orders.
    assert.equal(await db.lead.count(), inventory.leads);
    assert.equal(await db.customer.count(), inventory.customers);
    assert.equal(await db.salesorder.count(), inventory.orders);
    let expectedHistory = 0;
    for (const row of before) {
      const lead = await db.lead.findUnique({ where: { id: row.id } });
      if (row.firstOrderAt) {
        assert.equal(lead.convertedAt.getTime(), new Date(row.firstOrderAt).getTime(), `converted time for ${row.id}`);
        assert.ok(lead.convertedOrderId);
        assert.equal(lead.nextFollowUpDate, null);
        assert.notEqual(lead.status, 'FOLLOW_UP');
        if (row.nextFollowUpDate || row.status === 'FOLLOW_UP') expectedHistory++;
      } else {
        assert.equal(lead.convertedAt, null);
        assert.equal(lead.status, row.status);
        assert.equal(lead.revision, row.revision);
      }
    }
    assert.equal(await db.leadstatushistory.count(), historyBefore + expectedHistory);
    for (const quote of await db.quote.findMany({ include: { salesorder: true } })) {
      assert.equal(!!quote.orderedAt, quote.salesorder.length > 0, `orderedAt for ${quote.quoteNumber}`);
    }
    const backfill = { convertedLeads: await db.lead.count({ where: { convertedAt: { not: null } } }), clearedSchedules: expectedHistory,
      orderedQuotes: await db.quote.count({ where: { orderedAt: { not: null } } }) };
    console.log('Backfill verified', backfill);

    // Live service rules on the disposable copy.
    process.env.DATABASE_URL = base + name;
    // No HTTP server here: stand in for the socket hub that server.js initializes.
    require('../../src/socket').getIo = () => ({ emit() {}, to() { return { emit() {} }; } });
    const quoteService = require('../../src/services/quote.service');
    const leadService = require('../../src/services/lead.service');
    const owner = await db.user.findFirst({ where: { role: 'SUPER' } });
    const branch = await db.branch.findFirst();
    const actor = { ...owner, branchId: branch.id, activeBranchId: branch.id };
    const stage = await db.pipelinestage.findFirst({ where: { branchId: branch.id } });
    const phone = `05${String(Date.now()).slice(-8)}`;
    const lead = await db.lead.create({ data: { company: 'Integration Conversion Fixture', phone, normalizedPhone: phone, branchId: branch.id, status: 'FOLLOW_UP',
      nextFollowUpDate: new Date('2099-01-01T00:00:00Z'), followUpScheduledAt: new Date(), scheduleRevision: 1, createdById: owner.id, assignedToId: owner.id } });
    const deal = await db.deal.create({ data: { title: 'Fixture deal', leadId: lead.id, ownerId: owner.id, stageId: stage.id, branchId: branch.id } });
    const quote = await db.quote.create({ data: { quoteNumber: `QT-IT-${randomBytes(4).toString('hex')}`, dealId: deal.id, createdById: owner.id, branchId: branch.id, status: 'ACCEPTED', totalAmount: 250,
      items: { create: [{ productName: 'Fixture item', quantity: 1, unitPrice: 250, totalPrice: 250 }] } } });

    // Sent marker and replay.
    const sent = { channel: 'EMAIL', requestKey: randomBytes(12).toString('hex') };
    await quoteService.markQuoteSent(quote.id, sent, actor);
    await quoteService.markQuoteSent(quote.id, sent, actor);
    assert.equal(await db.quoteevent.count({ where: { quoteId: quote.id, type: 'SENT' } }), 1);
    assert.ok((await db.quote.findUnique({ where: { id: quote.id } })).sentAt);

    // Two simultaneous conversions: exactly one order and one customer.
    const results = await Promise.allSettled([quoteService.convertToOrder(quote.id, actor), quoteService.convertToOrder(quote.id, actor)]);
    assert.equal(results.filter(r => r.status === 'fulfilled').length, 1, JSON.stringify(results.map(r => r.reason?.message)));
    assert.equal(results.find(r => r.status === 'rejected').reason.statusCode, 409);
    assert.equal(await db.salesorder.count({ where: { quoteId: quote.id } }), 1);
    assert.equal(await db.customer.count({ where: { leadId: lead.id } }), 1);
    const converted = await db.lead.findUnique({ where: { id: lead.id } });
    assert.ok(converted.convertedAt); assert.equal(converted.status, 'QUALIFIED'); assert.equal(converted.nextFollowUpDate, null);
    assert.equal(await db.leadstatushistory.count({ where: { leadId: lead.id, source: 'SALES_ORDER' } }), 1);

    // Converted leads leave the active list, appear under the filter, and cannot be rescheduled.
    const active = await leadService.getLeads({ search: 'Integration Conversion Fixture' }, actor);
    const convertedList = await leadService.getLeads({ search: 'Integration Conversion Fixture', converted: 'true' }, actor);
    assert.equal(active.leads.length, 0); assert.equal(convertedList.leads.length, 1);
    await assert.rejects(leadService.changeLeadStatus(lead.id, 'FOLLOW_UP', actor, { nextFollowUpDate: '2099-02-01', expectedRevision: converted.revision }), { statusCode: 400 });

    // A failing conversion rolls back the claim, customer and order.
    const lead2Phone = `05${String(Date.now() + 7).slice(-8)}`;
    const lead2 = await db.lead.create({ data: { company: 'Rollback fixture', phone: lead2Phone, normalizedPhone: lead2Phone, branchId: branch.id, status: 'LOST', closureReason: 'Fixture', createdById: owner.id } });
    const deal2 = await db.deal.create({ data: { title: 'Rollback deal', leadId: lead2.id, ownerId: owner.id, stageId: stage.id, branchId: branch.id } });
    const quote2 = await db.quote.create({ data: { quoteNumber: `QT-IT-${randomBytes(4).toString('hex')}`, dealId: deal2.id, createdById: owner.id, branchId: branch.id, status: 'ACCEPTED' } });
    await assert.rejects(quoteService.convertToOrder(quote2.id, actor), { statusCode: 400 });
    assert.equal((await db.quote.findUnique({ where: { id: quote2.id } })).orderedAt, null);
    assert.equal(await db.customer.count({ where: { leadId: lead2.id } }), 0);
    assert.equal(await db.salesorder.count({ where: { quoteId: quote2.id } }), 0);
    console.log('Live MySQL checks passed: Sent replay, concurrent conversion, Converted filter/lock, rollback');
  } finally {
    if (db) await db.$disconnect();
    await admin.$executeRawUnsafe(`DROP DATABASE IF EXISTS \`${name}\``);
    await admin.$disconnect();
  }
}

main().then(() => process.exit(0)).catch(err => { console.error(err); process.exit(1); });
