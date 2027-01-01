const { test } = require('node:test');
const assert = require('node:assert/strict');
const loadModule = require('./helpers/load-module');
const withMoney = require('./helpers/with-money');
const { lifecycleChange } = require('../src/utils/leadLifecycle');

// Builds an in-memory quote/lead/customer world. Writes are only recorded when the transaction commits.
function fixture({ quote: quoteOverrides = {}, lead: leadOverrides = {}, customer = null, claimCount = 1, leadUpdateCount = 1 } = {}) {
  const committed = [];
  const emitted = [];
  const lead = { id: 'lead', branchId: 'home', company: 'ABC Trading', phone: '0501234567', status: 'FOLLOW_UP', revision: 3,
    nextFollowUpDate: new Date('2099-01-01T00:00:00Z'), followUpScheduledAt: new Date(), scheduleRevision: 2, convertedAt: null, ...leadOverrides };
  const quote = { id: 'quote', quoteNumber: 'QT-2026-0001', status: 'ACCEPTED', branchId: 'home', dealId: 'deal', mode: 'SIMPLE', totalAmount: 100, notes: null,
    orderedAt: null, requiresApproval: false, sentAt: null, updatedAt: new Date('2026-11-24T08:00:00Z'),
    items: [{ productName: 'Laptop', quantity: 1, unitPrice: 100, totalPrice: 100 }],
    deal: { id: 'deal', leadId: 'lead', ownerId: 'agent', title: 'ABC deal', lead }, ...quoteOverrides };
  let savedCustomer = customer;
  const awards = [];
  const events = [];
  const makeTx = writes => ({
    user: { findUnique: async ({ where }) => ({ id: where.id, isActive: true, role: 'AGENT', branchId: 'home', allowedBranches: [] }) },
    quote: { updateMany: async args => { writes.push(['quote.claim', args]); return { count: claimCount }; } },
    lead: { findUnique: async () => lead, updateMany: async args => { writes.push(['lead', args]); return { count: leadUpdateCount }; } },
    customer: {
      findUnique: async () => savedCustomer,
      create: async args => { writes.push(['customer.create', args]); return { id: 'customer', ...args.data }; },
      update: async args => { writes.push(['customer.update', args]); return { ...savedCustomer, ...args.data }; }
    },
    executionstagetemplate: { findMany: async () => [] },
    salesorder: { create: async args => { writes.push(['order', args]); return { id: 'order', ...args.data }; } },
    pipelinestage: { findFirst: async () => ({ id: 'won-stage' }) },
    deal: { update: async args => { writes.push(['deal', args]); } },
    leadstatushistory: { create: async args => { writes.push(['history', args]); } },
    activity: { create: async args => { writes.push(['activity', args]); } },
    quoteevent: { create: async args => { writes.push(['quoteevent', args]); events.push(args.data); } }
  });
  const db = {
    quote: { findUnique: async () => quote, findFirst: async () => null },
    salesorder: { findFirst: async () => null },
    customer: { findUnique: async () => savedCustomer },
    quoteevent: { findUnique: async ({ where }) => events.find(e => e.requestKey === where.quoteId_requestKey.requestKey) || null },
    $transaction: async callback => {
      const writes = [];
      const result = await callback(makeTx(writes));
      committed.push(...writes);
      return result;
    }
  };
  const service = loadModule('src/services/quote.service.js', {
    '@prisma/client': { PrismaClient: class { constructor() { return withMoney(db); } } },
    '../socket': { getIo: () => null },
    '../utils/eventBus': { emit: (...args) => emitted.push(args) },
    './incentiveStars.service': { awardSafe: async a => { awards.push(a); } }
  });
  return { awards, service, committed, emitted, lead, quote, db };
}

const agent = { id: 'agent', role: 'AGENT', branchId: 'home' };
const kinds = writes => writes.map(([kind]) => kind);

test('Sales-order conversion creates one customer, marks the lead Converted and clears its follow-up atomically', async () => {
  const { service, committed } = fixture();
  const order = await service.convertToOrder('quote', agent);
  assert.equal(order.customerId, 'customer');
  assert.deepEqual(kinds(committed), ['quote.claim', 'customer.create', 'order', 'lead', 'history', 'activity', 'deal']);
  const claim = committed.find(([k]) => k === 'quote.claim')[1];
  assert.deepEqual(claim.where, { id: 'quote', status: 'ACCEPTED', orderedAt: null });
  const created = committed.find(([k]) => k === 'customer.create')[1].data;
  assert.equal(created.leadId, 'lead'); assert.equal(created.branchId, 'home'); assert.equal(created.status, 'APPROVED');
  const leadWrite = committed.find(([k]) => k === 'lead')[1];
  assert.deepEqual(leadWrite.where, { id: 'lead', revision: 3 });
  assert.equal(leadWrite.data.status, 'QUALIFIED');
  assert.equal(leadWrite.data.nextFollowUpDate, null);
  assert.equal(leadWrite.data.followUpScheduledAt, null);
  assert.ok(leadWrite.data.convertedAt instanceof Date);
  assert.equal(leadWrite.data.convertedOrderId, 'order');
  const history = committed.find(([k]) => k === 'history')[1].data;
  assert.equal(history.source, 'SALES_ORDER');
  assert.equal(history.fromStatus, 'FOLLOW_UP'); assert.equal(history.toStatus, 'QUALIFIED');
  assert.match(history.reason, /pending follow-up cleared/);
});

test('An existing customer for the lead is reused and approved, never duplicated', async () => {
  const { service, committed } = fixture({ customer: { id: 'existing', accountManagerId: 'sara', leadId: 'lead', branchId: 'home', status: 'UNAPPROVED' } });
  const order = await service.convertToOrder('quote', agent);
  assert.equal(order.customerId, 'existing');
  assert.ok(!kinds(committed).includes('customer.create'));
  assert.equal(committed.find(([k]) => k === 'customer.update')[1].data.status, 'APPROVED');
});

test('A second order for an already converted lead keeps the original conversion and schedule untouched', async () => {
  const convertedAt = new Date('2026-11-01T00:00:00Z');
  const { service, committed } = fixture({ lead: { convertedAt, status: 'QUALIFIED', nextFollowUpDate: null },
    customer: { id: 'existing', accountManagerId: 'sara', leadId: 'lead', branchId: 'home', status: 'APPROVED' } });
  await service.convertToOrder('quote', agent);
  assert.deepEqual(kinds(committed), ['quote.claim', 'order', 'deal']);
});

test('An already converted or concurrently claimed quotation is rejected with 409 and commits nothing', async () => {
  const already = fixture({ quote: { orderedAt: new Date() } });
  await assert.rejects(already.service.convertToOrder('quote', agent), { statusCode: 409 });
  assert.equal(already.committed.length, 0);
  const unsentDraft = fixture({ quote: { status: 'DRAFT', sentAt: null, requiresApproval: false } });
  await assert.rejects(unsentDraft.service.convertToOrder('quote', agent), { statusCode: 400 });
  assert.equal(unsentDraft.committed.length, 0);
  const raced = fixture({ claimCount: 0 });
  await assert.rejects(raced.service.convertToOrder('quote', agent), { statusCode: 409 });
  assert.equal(raced.committed.length, 0);
});

test('A quotation marked as Sent can convert to Sales Order directly and becomes ACCEPTED', async () => {
  const { service, committed } = fixture({ quote: { status: 'DRAFT', sentAt: new Date(), requiresApproval: false } });
  const order = await service.convertToOrder('quote', agent);
  assert.equal(order.customerId, 'customer');
  const claim = committed.find(([k]) => k === 'quote.claim')[1];
  assert.deepEqual(claim.where, { id: 'quote', status: 'DRAFT', orderedAt: null, sentAt: { not: null } });
  assert.equal(claim.data.status, 'ACCEPTED');
  assert.ok(claim.data.orderedAt instanceof Date);
});

test('A concurrent lead edit rolls back the whole conversion, including the customer and order', async () => {
  const { service, committed, emitted } = fixture({ leadUpdateCount: 0 });
  await assert.rejects(service.convertToOrder('quote', agent), { statusCode: 409 });
  assert.equal(committed.length, 0);
  assert.equal(emitted.length, 0);
});

test('Conversion refuses Lost/Archived leads, foreign customers and other agents’ deals before committing', async () => {
  for (const options of [
    { lead: { status: 'LOST', closureReason: 'Budget', nextFollowUpDate: null } },
    { customer: { id: 'foreign', accountManagerId: 'sara', leadId: 'lead', branchId: 'other', status: 'APPROVED' } },
    { quote: { deal: { id: 'deal', leadId: 'lead', ownerId: 'someone-else', title: 'x' } } }
  ]) {
    const { service, committed } = fixture(options);
    await assert.rejects(service.convertToOrder('quote', agent), err => [400, 403, 409].includes(err.statusCode));
    assert.equal(committed.length, 0);
  }
});

test('Converted leads cannot be rescheduled or change stage, but unrelated edits stay allowed', () => {
  const lead = { status: 'QUALIFIED', revision: 1, convertedAt: new Date(), closureReason: null, nextFollowUpDate: null };
  assert.throws(() => lifecycleChange(lead, { status: 'FOLLOW_UP', nextFollowUpDate: '2099-01-01' }, 'u'), { statusCode: 400 });
  assert.throws(() => lifecycleChange(lead, { status: 'LOST', closureReason: 'x' }, 'u'), { statusCode: 400 });
  assert.equal(lifecycleChange(lead, { status: 'QUALIFIED' }, 'u').status, 'QUALIFIED');
  assert.equal(lifecycleChange(lead, {}, 'u').statusHistory, undefined);
});

const sent = { channel: 'EMAIL', note: ' Sent to purchasing ', requestKey: 'request-key-000000001' };

test('Marking Sent records one event and the current-version marker, and retries do not add another', async () => {
  const { service, committed, db } = fixture({ quote: { status: 'APPROVED' } });
  db.quote.findUnique = async args => args.include?.events ? { id: 'quote', branchId: 'home', deal: { ownerId: 'agent' } } : { id: 'quote', branchId: 'home', status: 'APPROVED', requiresApproval: true, updatedAt: new Date(1), deal: { ownerId: 'agent' } };
  await service.markQuoteSent('quote', sent, agent);
  await service.markQuoteSent('quote', sent, agent);
  assert.deepEqual(kinds(committed), ['quote.claim', 'quoteevent']);
  const marker = committed[0][1];
  assert.deepEqual(marker.where, { id: 'quote', status: 'APPROVED', updatedAt: new Date(1) });
  assert.equal(marker.data.sentById, 'agent');
  const event = committed[1][1].data;
  assert.equal(event.type, 'SENT'); assert.equal(event.channel, 'EMAIL'); assert.equal(event.note, 'Sent to purchasing');
});

test('Marking Sent is refused while approval is pending or refused, and for invalid payloads', async () => {
  for (const status of ['PENDING_APPROVAL', 'REJECTED', 'EXPIRED']) {
    const { service, committed } = fixture({ quote: { status, requiresApproval: true } });
    await assert.rejects(service.markQuoteSent('quote', sent, agent), { statusCode: 400 });
    assert.equal(committed.length, 0);
  }
  const draftNeedingApproval = fixture({ quote: { status: 'DRAFT', requiresApproval: true } });
  await assert.rejects(draftNeedingApproval.service.markQuoteSent('quote', sent, agent), { statusCode: 400 });
  for (const payload of [{ ...sent, channel: 'FAX' }, { ...sent, requestKey: 'short' }, { ...sent, extra: 1 }, { ...sent, note: 'x'.repeat(1001) }]) {
    await assert.rejects(fixture().service.markQuoteSent('quote', payload, agent), { statusCode: 400 });
  }
  const other = fixture({ quote: { deal: { ownerId: 'someone-else' } } });
  await assert.rejects(other.service.markQuoteSent('quote', sent, agent), { statusCode: 403 });
});

test('A quotation changed after loading cannot be marked Sent', async () => {
  const { service, committed } = fixture({ claimCount: 0 });
  await assert.rejects(service.markQuoteSent('quote', sent, agent), { statusCode: 409 });
  assert.equal(committed.length, 0);
});

test('Lead lists exclude converted leads by default and show them only through the explicit filter', async () => {
  const calls = [];
  const db = { lead: { findMany: async args => { calls.push(args.where); return []; }, count: async () => 0 } };
  const service = loadModule('src/services/lead.service.js', {
    '@prisma/client': { PrismaClient: class { constructor() { return withMoney(db); } } },
    './privilege.service': { getUserPermissions: async () => ({ effectivePermissions: { leads: { view: true, scope: 'ALL' } } }) }
  });
  const manager = { id: 'm', role: 'SUPER', branchId: 'home' };
  await service.getLeads({}, manager);
  await service.getLeads({ converted: 'true' }, manager);
  await service.getLeads({ converted: '' }, manager);
  assert.deepEqual(calls[0].AND.at(-1), { convertedAt: null });
  assert.deepEqual(calls[1].AND.at(-1), { convertedAt: { not: null } });
  assert.deepEqual(calls[2].AND.at(-1), { convertedAt: null });
  await assert.rejects(service.getLeads({ converted: 'maybe' }, manager), { statusCode: 400 });
});

test('converting a sent quote gives margin stars once, only with every cost known', async () => {
  const margin = async quote => {
    const { service, awards } = fixture({ quote });
    await service.convertToOrder('quote', agent);
    assert.equal(awards.filter(a => a.ruleKey === 'ORDER_CLOSED').length, 1);
    return awards.filter(a => a.ruleKey === 'QUOTE_HIGH_MARGIN').map(a => [a.userId, a.metricValue, a.dedupeKey]);
  };
  const items = unitCost => [{ id: 'i', productName: 'Laptop', quantity: 1, unitCost, unitPrice: 100, totalPrice: 100 }];
  const sent = { status: 'DRAFT', sentAt: new Date() };
  assert.deepEqual(await margin({ ...sent, items: items(60) }), [['agent', 40, 'QUOTE_HIGH_MARGIN:quote']]);
  assert.deepEqual(await margin({ ...sent, items: items(0) }), []);
  // Accepted earlier: the stars were decided then.
  assert.deepEqual(await margin({ items: items(60) }), []);
});
