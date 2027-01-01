const { test } = require('node:test');
const assert = require('node:assert/strict');
const loadModule = require('./helpers/load-module');
const { dubaiDay } = require('../src/utils/leadLifecycle');
const { addDays, band } = require('../src/utils/flagRules');

// A small in-memory database that understands the filters used here, including those on linked records.
const val = v => v instanceof Date ? v.getTime() : v ?? null;
const matches = (row, where = {}) => Object.entries(where).every(([key, want]) => {
  if (want === undefined) return true;
  if (key === 'OR') return want.some(w => matches(row, w));
  if (key === 'AND') return want.every(w => matches(row, w));
  if (want && typeof want === 'object' && !(want instanceof Date)) {
    const have = row[key];
    if ('none' in want) return !(have || []).some(x => matches(x, want.none));
    if ('some' in want) return (have || []).some(x => matches(x, want.some));
    if ('is' in want) return (have ?? null) === want.is;
    const ops = { in: w => w.includes(have), notIn: w => !w.includes(have), not: w => val(have) !== val(w), lte: w => have != null && val(have) <= val(w), lt: w => have != null && val(have) < val(w), gte: w => have != null && val(have) >= val(w) };
    if (Object.keys(want).every(k => k in ops)) return Object.entries(want).every(([k, w]) => ops[k](w));
    return Boolean(have) && matches(have, want);
  }
  return val(row[key]) === val(want);
});
function table(rows = [], fill = r => r) {
  return {
    rows,
    findUnique: async ({ where }) => { const r = rows.find(x => matches(x, where)); return r ? fill({ ...r }) : null; },
    findMany: async ({ where } = {}) => rows.map(r => fill({ ...r })).filter(x => matches(x, where)),
    updateMany: async ({ where, data }) => { const hit = rows.filter(x => matches(x, where)); hit.forEach(r => Object.assign(r, data)); return { count: hit.length }; },
    deleteMany: async () => ({ count: 0 }),
    create: async ({ data }) => { const r = { id: rows.length + 1, createdAt: new Date(), ...data }; rows.push(r); return fill({ ...r }); }
  };
}
const today = dubaiDay(), d = n => new Date(`${addDays(today, n)}T00:00:00Z`), ago = days => new Date(Date.now() - days * 86400000);
const person = (id, role = 'AGENT', branchId = 'home', extra = {}) => ({ id, name: id.toUpperCase(), role, branchId, allowedBranches: [], isActive: true, ...extra });

function world(records = {}, { permissions = null } = {}) {
  const users = [person('ann'), person('bob'), person('mia', 'MANAGER'), person('adm', 'ADMIN'), person('far', 'AGENT', 'other'), person('ext', 'EXTERNAL_ENGINEER')];
  const u = id => users.find(x => x.id === id);
  const notes = [], finished = [], transfers = { incoming: [], outgoing: [], team: [] };
  const db = { activity: table(), amcevent: table(), flagaction: table() };
  db.user = table(users, r => ({ ...r, flagActions: db.flagaction.rows.filter(a => a.userId === r.id) }));
  for (const t of ['quote', 'task', 'ticket', 'amccontract', 'amcschedule', 'poc', 'salesorder', 'purchaseorder']) db[t] = table((records[t] || []).map(r => ({ branchId: 'home', ...r })));
  db.lead = table((records.lead || []).map(r => ({ branchId: 'home', convertedAt: null, ...r })));
  db.leadacceptance = table(records.leadacceptance || [], r => ({ ...r, lead: db.lead.rows.find(l => l.id === r.leadId), user: u(r.userId), assignedBy: u(r.assignedById) }));
  db.leadacceptance.upsert = async ({ where, create, update }) => { const r = db.leadacceptance.rows.find(x => x.leadId === where.leadId); if (r) Object.assign(r, update); else db.leadacceptance.rows.push(create); };
  db.flag = table([], r => ({ ...r, createdBy: u(r.createdById), assignee: u(r.assigneeId) }));
  const create = db.flag.create;
  db.flag.create = async a => { if (a.data.openKey && db.flag.rows.some(r => r.openKey === a.data.openKey)) throw { code: 'P2002' }; return create({ data: { status: 'OPEN', ...a.data, id: `f${db.flag.rows.length + 1}` } }); };
  const all = { view: true, approve: true, approve_quote: true, assign: true };
  const service = loadModule('src/services/flag.service.js', {
    '@prisma/client': { PrismaClient: class { constructor() { return db; } } },
    './privilege.service': { getUserPermissions: async () => ({ effectivePermissions: permissions || Object.fromEntries(['leads', 'quotes', 'tasks', 'tickets', 'contracts', 'pocs', 'orders', 'purchases'].map(m => [m, all])) }) },
    './ticketSettings.service': { getSettings: async () => ({ amc: { expiringDays: 30 } }) },
    './transfer.service': { waiting: async () => transfers },
    './notification.service': { createNotification: async (to, n) => notes.push([to, n.title]) },
    './task.service': { completeTask: async id => { finished.push(id); db.task.rows.find(t => t.id === id).status = 'DONE'; } }
  });
  const mine = async id => (await service.list(u(id))).mine;
  return { db, u, notes, finished, transfers, service, mine };
}
const task = (id, day, assignedToId = 'ann') => ({ id, title: id, assignedToId, status: 'TODO', priority: 'MEDIUM', dueDate: day === null ? null : d(day) });
const lead = (id, extra = {}) => ({ id, company: id, assignedToId: 'ann', status: 'NEW', urgency: 'NORMAL', ...extra });

test('late and urgent flags come first, then today, then coming up', async () => {
  const { mine } = world({ task: [task('soon', 2), task('late', -1), task('today', 0), task('far', 9), task('undated', null), { ...task('big', null), priority: 'HIGH' }],
    lead: [lead('call', { status: 'FOLLOW_UP', nextFollowUpDate: d(-4) }), lead('later', { status: 'FOLLOW_UP', nextFollowUpDate: d(1) }), lead('won', { status: 'FOLLOW_UP', nextFollowUpDate: d(-4), convertedAt: new Date() })] });
  const flags = await mine('ann');
  assert.deepEqual(flags.map(f => [f.record.id, f.band]), [['call', 'NOW'], ['late', 'NOW'], ['big', 'TODAY'], ['today', 'TODAY'], ['later', 'SOON'], ['soon', 'SOON']]);
  assert.equal((await mine('bob')).length, 0);
  assert.equal(band({ due: addDays(today, 5), near: true }, today), 'TODAY');
});

test('quotes, contracts, visits, POCs and orders raise flags at the right time', async () => {
  const quote = (id, sent, valid, extra) => ({ id, quoteNumber: id, assignedToId: 'ann', status: 'APPROVED', orderedAt: null, sentAt: ago(sent), validUntil: valid === null ? null : d(valid), leadId: 'l', lead: { company: 'ABC' }, ...extra });
  const contract = (id, end, extra) => ({ id, contractNumber: id, ownerId: 'ann', status: 'ACTIVE', endDate: d(end), renewedTo: null, branchId: 'home', ...extra });
  const order = (id, idle, stage = idle, extra) => ({ id, orderNumber: id, assignedToId: 'ann', status: 'PROCESSING', createdAt: ago(40), updatedAt: ago(idle), executionStages: [{ updatedAt: ago(stage) }], ...extra });
  const { mine } = world({
    quote: [quote('fresh', 1, 20), quote('quiet', 5, 20), quote('ending', 1, 2), quote('expired', 1, -1), quote('answered', 9, 1, { status: 'ACCEPTED' }), quote('unsent', 9, 1, { sentAt: null })],
    amccontract: [contract('near', 5), contract('month', 25), contract('year', 200), contract('renewed', 5, { renewedTo: { id: 'x' } })],
    amcschedule: [{ id: 'v1', visitNo: 1, dueDate: d(2), doneAt: null, ticketId: null, contract: contract('c', 200) }, { id: 'v2', visitNo: 2, dueDate: d(2), doneAt: null, ticketId: 't', contract: contract('c', 200) }, { id: 'v3', visitNo: 3, dueDate: d(-2), doneAt: null, ticketId: 't', contract: contract('c', 200) }],
    poc: [{ id: 'p1', title: 'P', assignedToId: 'ann', status: 'IN_PROGRESS', plannedEndDate: d(1) }, { id: 'p2', title: 'P', assignedToId: 'ann', status: 'COMPLETED', plannedEndDate: d(-1) }],
    salesorder: [order('stuck', 8), order('moving', 8, 1), order('finished', 8, 8, { status: 'COMPLETED' })]
  });
  const by = Object.fromEntries((await mine('ann')).map(f => [f.key.split(':')[1], f.band]));
  assert.deepEqual(by, { quiet: 'NOW', expired: 'NOW', ending: 'SOON', near: 'TODAY', month: 'SOON', v1: 'SOON', v3: 'NOW', p1: 'SOON', stuck: 'NOW' });
});

test('a snoozed ticket returns early when it gets worse', async () => {
  const w = world({ ticket: [{ id: 't1', ticketNumber: 'T1', title: 'Down', assignedToId: 'ann', status: 'ASSIGNED', resolutionWarnAt: ago(-1), resolutionDueAt: ago(-2) }, { id: 't2', ticketNumber: 'T2', title: 'Held', assignedToId: 'ann', status: 'ON_HOLD', resolutionDueAt: ago(2) }] });
  const [flag] = await w.mine('ann');
  assert.equal(flag.band, 'TODAY');
  await w.service.snooze({ key: flag.key, until: addDays(today, 5) }, w.u('ann'));
  assert.equal((await w.mine('ann')).length, 0);
  assert.equal((await w.service.list(w.u('ann'))).snoozed[0].hiddenUntil, addDays(today, 5));
  w.db.ticket.rows[0].resolutionDueAt = ago(0.01);
  assert.equal((await w.mine('ann'))[0].band, 'NOW');
});

test('snooze accepts only later days, only for your own flags, and can be undone', async () => {
  const { service, u, mine } = world({ task: [task('a', 0)] });
  const [flag] = await mine('ann');
  for (const until of [today, addDays(today, 91), '2026-02-31', 'soon', undefined]) await assert.rejects(service.snooze({ key: flag.key, until }, u('ann')), { statusCode: 400 });
  await assert.rejects(service.snooze({ key: flag.key, until: addDays(today, 1) }, u('bob')), { statusCode: 409 });
  await service.snooze({ key: flag.key, until: addDays(today, 1) }, u('ann'));
  await service.wake({ key: flag.key }, u('ann'));
  assert.equal((await mine('ann')).length, 1);
});

test('"Yes, I did" finishes tasks and restarts reminders', async () => {
  const w = world({ task: [task('a', 0)], quote: [{ id: 'q', quoteNumber: 'Q1', assignedToId: 'ann', status: 'APPROVED', orderedAt: null, sentAt: ago(9), validUntil: null, leadId: 'l' }], lead: [lead('f', { status: 'FOLLOW_UP', nextFollowUpDate: d(0) })] });
  const flags = await w.mine('ann'), key = kind => flags.find(f => f.kind === kind).key;
  await w.service.done({ key: key('TASK') }, w.u('ann'));
  assert.deepEqual(w.finished, ['a']);
  const r = await w.service.done({ key: key('QUOTE'), note: 'They decide Monday' }, w.u('ann'));
  assert.equal(r.until, addDays(today, 3));
  assert.equal(w.db.activity.rows[0].description, 'They decide Monday');
  // A follow-up is finished by logging the contact, never by a click alone.
  await assert.rejects(w.service.done({ key: key('FOLLOWUP') }, w.u('ann')), { statusCode: 400 });
  assert.deepEqual((await w.mine('ann')).map(f => f.kind), ['FOLLOWUP']);
  w.db.flagaction.rows[0].until = d(0); // three days later
  assert.equal((await w.mine('ann')).find(f => f.kind === 'QUOTE').band, 'TODAY');
});

test('a flag sent to a colleague is confirmed by the sender', async () => {
  const w = world(), ann = w.u('ann'), bob = w.u('bob');
  const { id } = await w.service.create({ title: 'Collect cheque', dueDate: addDays(today, 1), assigneeId: 'bob' }, ann);
  assert.equal((await w.service.list(ann)).waiting[0].to.name, 'BOB');
  const [got] = await w.mine('bob');
  await w.service.done({ key: got.key, note: 'Got it' }, bob);
  const [back] = await w.mine('ann');
  assert.equal(back.kind, 'FLAG_CONFIRM');
  await assert.rejects(w.service.sendBack(id, {}, ann), { statusCode: 400 });
  await assert.rejects(w.service.confirm(id, bob), { statusCode: 404 });
  await w.service.sendBack(id, { reason: 'Wrong amount' }, ann);
  assert.equal((await w.mine('bob'))[0].response, 'Wrong amount');
  await w.service.done({ key: got.key }, bob);
  await w.service.confirm(id, ann);
  await assert.rejects(w.service.confirm(id, ann), { statusCode: 409 });
  assert.equal((await w.mine('ann')).length + (await w.mine('bob')).length, 0);
  assert.deepEqual(w.notes.map(n => n[0]), ['bob', 'ann', 'bob', 'ann', 'bob']);
});

test('handing over keeps the flag with the sender until it is confirmed', async () => {
  const w = world({ task: [task('a', 0)] }), ann = w.u('ann'), bob = w.u('bob');
  const [flag] = await w.mine('ann');
  const input = { sourceKey: flag.key, title: 'Please do this', dueDate: today, assigneeId: 'bob' };
  await w.service.create(input, ann);
  const list = await w.service.list(ann);
  assert.deepEqual([list.mine.length, list.waiting.length], [0, 1]);
  await assert.rejects(w.service.create(input, ann), { statusCode: 409 });
  await w.service.giveBack('f1', { reason: 'On leave' }, bob);
  assert.equal((await w.mine('ann'))[0].kind, 'TASK');
  await w.service.create(input, ann);
  w.db.flag.rows[1].dueDate = d(-1); // the day passed
  assert.equal((await w.mine('ann'))[0].kind, 'FLAG_LATE');
  await w.service.done({ key: 'MANUAL:f2' }, bob);
  assert.deepEqual(await w.service.confirm('f2', ann), { sourceOpen: false });
  assert.deepEqual(w.finished, ['a']);
});

test('flags stay inside the branch', async () => {
  const w = world({ task: [{ ...task('x', 0, 'far'), branchId: 'other' }] }), ann = w.u('ann');
  const flag = extra => w.service.create({ title: 'T', dueDate: today, ...extra }, ann);
  await assert.rejects(flag({ assigneeId: 'far' }), { statusCode: 400 });
  await assert.rejects(flag({ assigneeId: 'ext' }), { statusCode: 400 });
  await assert.rejects(flag({ recordType: 'task', recordId: 'x' }), { statusCode: 404 });
  await assert.rejects(flag({ recordType: 'user', recordId: 'mia' }), { statusCode: 400 });
  await assert.rejects(flag({ dueDate: addDays(today, -1) }), { statusCode: 400 });
  await assert.rejects(flag({ title: ' ' }), { statusCode: 400 });
  assert.deepEqual((await w.service.people(ann)).map(p => p.id).sort(), ['adm', 'bob', 'mia']);
});

test('managers see only problems in their team', async () => {
  const w = world({ task: [task('old', -3), task('yesterday', -1), task('often', 0), { ...task('other', -9, 'far'), branchId: 'other' }] }), ann = w.u('ann');
  await w.service.create({ title: 'Private', dueDate: today }, ann);
  w.db.flag.rows[0].dueDate = d(-9);
  const often = (await w.mine('ann')).find(f => f.record?.id === 'often');
  const team = async id => (await w.service.list(w.u(id))).team.map(f => f.record.id).sort();
  assert.deepEqual(await team('mia'), ['old']);
  for (let i = 0; i < 3; i++) await w.db.flagaction.create({ data: { userId: 'ann', flagKey: often.key, action: 'SNOOZE', until: d(1) } });
  assert.deepEqual(await team('mia'), ['often', 'old']);
  assert.deepEqual(await team('ann'), []);
  await w.service.nudgePerson({ key: often.key, userId: 'ann' }, w.u('mia'));
  assert.deepEqual(w.notes, [['ann', 'MIA asks about this']]);
  await assert.rejects(w.service.nudgePerson({ key: often.key, userId: 'ann' }, w.u('bob')), { statusCode: 409 });
});

test('an assigned lead is accepted or refused by its new owner', async () => {
  const w = world({ lead: [lead('l1')] }), ann = w.u('ann');
  await w.service.askToAccept('l1', 'ann', 'mia');
  assert.deepEqual((await w.mine('ann'))[0].can, ['acceptLead', 'refuseLead', 'snooze']);
  assert.equal((await w.mine('mia')).length, 0);
  await assert.rejects(w.service.answerLead('l1', true, {}, w.u('bob')), { statusCode: 404 });
  await assert.rejects(w.service.answerLead('l1', false, {}, ann), { statusCode: 400 });
  w.db.leadacceptance.rows[0].assignedAt = ago(1.5);
  assert.equal((await w.mine('mia'))[0].kind, 'LEAD_UNANSWERED');
  await w.service.answerLead('l1', false, { reason: 'Too busy' }, ann);
  assert.equal((await w.mine('mia'))[0].kind, 'LEAD_REFUSED');
  assert.equal(w.db.lead.rows[0].assignedToId, 'ann'); // never without an owner
  await assert.rejects(w.service.answerLead('l1', true, {}, ann), { statusCode: 409 });
  w.db.lead.rows[0].assignedToId = 'bob';
  assert.equal((await w.mine('mia')).length, 0);
});

test('a lead refused back to an agent also reaches the managers', async () => {
  const w = world({ lead: [lead('l1')], leadacceptance: [{ leadId: 'l1', userId: 'ann', assignedById: 'bob', status: 'DECLINED', reason: 'No', assignedAt: new Date(), answeredAt: new Date() }] });
  assert.equal((await w.mine('mia'))[0].kind, 'LEAD_REFUSED');
  assert.equal((await w.mine('bob')).length, 0);
});

test('approvals go to people who may approve, and flags follow role permissions', async () => {
  const records = { quote: [{ id: 'q', quoteNumber: 'Q', status: 'PENDING_APPROVAL', totalAmount: 100, updatedAt: new Date(), createdBy: { name: 'ANN' } }], purchaseorder: [{ id: 'p', number: 'P', revision: 0, status: 'PENDING_APPROVAL', updatedAt: new Date(), createdBy: { name: 'ANN' } }], task: [task('a', 0, 'mia')] };
  assert.deepEqual((await world(records).mine('mia')).map(f => f.kind).sort(), ['PURCHASE_APPROVAL', 'QUOTE_APPROVAL', 'TASK']);
  assert.deepEqual((await world(records).mine('ann')).length, 0);
  assert.deepEqual((await world(records, { permissions: { quotes: { view: true } } }).mine('mia')).length, 0);
});

test('the morning summary is sent once, from eight in the morning, to people with something to do', async () => {
  const w = world({ task: [task('a', 0)] });
  const clock = hour => new Date(`${today}T${String(hour - 4).padStart(2, '0')}:05:00Z`);
  assert.equal(await w.service.sendDigests(clock(7)), 0);
  assert.equal(await w.service.sendDigests(clock(8)), 1);
  assert.equal(await w.service.sendDigests(clock(9)), 0);
  assert.deepEqual(w.notes, [['ann', '1 flag needs you today']]);
});

test('the record search asks only lists the person may view, and puts an exact match first', async () => {
  const asked = [];
  const list = (name, wrap, rows) => async q => { asked.push([name, q.search, q.limit]); return { [wrap]: rows }; };
  const allowed = { customers: { view: true }, quotes: { view: true }, orders: { view: true }, leads: { view: false }, deals: {} };
  const service = loadModule('src/services/flag.service.js', {
    '@prisma/client': { PrismaClient: class {} },
    './privilege.service': { getUserPermissions: async () => ({ effectivePermissions: allowed }) },
    './customer.service': { getCustomers: list('customer', 'customers', [{ id: 'c1', name: 'Gulf QT-1', company: 'Gulf LLC', phone: '050' }]) },
    './quote.service': { getQuotes: list('quote', 'quotes', [{ id: 'q9', quoteNumber: 'QT-10', lead: { company: 'Noor' } }, { id: 'q1', quoteNumber: 'QT-1', lead: { company: 'Noor' } }]) },
    './order.service': { getOrders: list('order', 'orders', []) }
  });
  const found = await service.search({ q: ' qt-1 ' }, person('ann'));
  assert.deepEqual(found, [{ type: 'quote', id: 'q1', label: 'QT-1 · Noor' }, { type: 'customer', id: 'c1', label: 'Gulf QT-1 · Gulf LLC' }, { type: 'quote', id: 'q9', label: 'QT-10 · Noor' }]);
  assert.deepEqual(asked, [['customer', 'qt-1', 4], ['quote', 'qt-1', 4], ['order', 'qt-1', 4]]);
  assert.deepEqual(await service.search({ q: 'q' }, person('ann')), []);
  assert.deepEqual(await service.search({ q: 'gulf' }, person('ext', 'EXTERNAL_ENGINEER')), []);
  await assert.rejects(service.search({ q: ['a', 'b'] }, person('ann')), { statusCode: 400 });
  assert.equal(asked.length, 3);
});

test('order search looks at the number, customer and deal, inside what the agent may see', async () => {
  let where;
  const db = { salesorder: { findMany: async a => { where = a.where; return []; }, count: async () => 0 } };
  const { getOrders } = loadModule('src/services/order.service.js', { '@prisma/client': { PrismaClient: class { constructor() { return db; } } } });
  await getOrders({ search: ' SO-1 ' }, person('ann'));
  assert.deepEqual(where.AND.at(-1).OR.map(o => Object.keys(o)[0]), ['orderNumber', 'customer', 'customer', 'deal']);
  assert.equal(where.AND.at(-1).OR[0].orderNumber.contains, 'SO-1');
  assert.ok(where.AND.some(w => w.OR?.some(o => o.assignedToId === 'ann')), 'still limited to own orders');
});
