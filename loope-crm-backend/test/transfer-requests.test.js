const { test } = require('node:test');
const assert = require('node:assert/strict');
const loadModule = require('./helpers/load-module');
const { mergePermissions } = require('../src/utils/permissionMap');

// A small in-memory database that understands the filters used here.
const matches = (row, where = {}) => Object.entries(where).every(([key, want]) => {
  if (key === 'OR') return want.some(w => matches(row, w));
  if (key === 'AND') return want.every(w => matches(row, w));
  if (key === 'lead' || key === 'customer' || key === 'renewedTo' || key === 'allowedBranches') return true;
  if (want && typeof want === 'object' && !(want instanceof Date)) {
    if ('in' in want) return want.in.includes(row[key]);
    if ('notIn' in want) return !want.notIn.includes(row[key]);
    if ('not' in want) return row[key] !== want.not;
  }
  return (row[key] ?? null) === (want ?? null);
});
function table(rows, name) {
  const apply = (row, data) => { for (const [k, v] of Object.entries(data)) row[k] = v?.increment ? (row[k] || 0) + v.increment : v; return row; };
  return {
    rows,
    findUnique: async ({ where }) => { const r = rows.find(x => matches(x, where)); return r ? { ...r } : null; },
    findFirst: async ({ where }) => { const r = rows.find(x => matches(x, where)); return r ? { ...r } : null; },
    findMany: async ({ where } = {}) => rows.filter(x => matches(x, where)).map(r => ({ ...r })),
    updateMany: async ({ where, data }) => { const hit = rows.filter(x => matches(x, where)); hit.forEach(r => apply(r, data)); return { count: hit.length }; },
    update: async ({ where, data }) => apply(rows.find(x => matches(x, where)), data),
    create: async ({ data }) => { const r = { id: `${name}${rows.length + 1}`, ...data }; rows.push(r); return r; },
    createMany: async ({ data }) => { rows.push(...data); }
  };
}
const person = (id, role = 'AGENT', branchId = 'home', extra = {}) => ({ id, name: id.toUpperCase(), role, branchId, allowedBranches: [], isActive: true, ...extra });

function world({ allowed = true } = {}) {
  const users = [person('ann'), person('bob'), person('mia', 'MANAGER'), person('eng', 'ENGINEER'), person('far', 'AGENT', 'other'), person('gone', 'AGENT', 'home', { isActive: false })];
  const db = {
    user: table(users), customer: table([{ id: 'c1', name: 'ABC', branchId: 'home', accountManagerId: 'ann', leadId: null }]),
    lead: table([{ id: 'l1', company: 'ABC', branchId: 'home', status: 'NEW', convertedAt: null, assignedToId: 'ann', linkedCustomerId: 'c1', revision: 1 }, { id: 'l2', company: 'XYZ', branchId: 'home', status: 'NEW', convertedAt: null, assignedToId: 'ann', revision: 1 }]),
    deal: table([{ id: 'd1', title: 'Big', branchId: 'home', status: 'OPEN', ownerId: 'ann', leadId: 'l1' }, { id: 'd2', title: 'Won', branchId: 'home', status: 'WON', ownerId: 'ann', leadId: 'l1' }]),
    quote: table([{ id: 'q1', quoteNumber: 'QT-1', branchId: 'home', status: 'DRAFT', orderedAt: null, assignedToId: 'ann', leadId: 'l1' }]),
    salesorder: table([{ id: 'o1', orderNumber: 'SO-1', branchId: 'home', status: 'NEW', assignedToId: 'ann', customerId: 'c1' }]),
    amccontract: table([{ id: 'a1', contractNumber: 'AMC-1', branchId: 'home', status: 'ACTIVE', ownerId: 'ann', customerId: 'c1', revision: 1 }]),
    amcevent: table([]), activity: table([], 'act'), transferrequest: table([], 't')
  };
  const requests = db.transferrequest, name = id => ({ id, name: id?.toUpperCase() });
  const people = r => r && ({ ...r, from: name(r.fromId), to: name(r.toId), decidedBy: r.decidedById ? name(r.decidedById) : null });
  for (const m of ['findUnique', 'findFirst']) { const base = requests[m]; requests[m] = async a => people(await base(a)); }
  const list = requests.findMany; requests.findMany = async a => (await list(a)).map(people);
  const create = requests.create;
  requests.create = async a => {
    if (requests.rows.some(r => r.openKey && r.openKey === a.data.openKey)) throw { code: 'P2002' };
    return people(await create({ data: { status: 'PENDING', createdAt: new Date(), ...a.data } }));
  };
  // Rolls everything back when the work fails.
  db.$transaction = async work => {
    const before = Object.entries(db).filter(([, t]) => t.rows).map(([, t]) => [t, t.rows.map(r => ({ ...r }))]);
    try { return await work(db); } catch (err) { for (const [t, rows] of before) t.rows.splice(0, t.rows.length, ...rows); throw err; }
  };
  const notes = [];
  const service = loadModule('src/services/transfer.service.js', {
    '@prisma/client': { PrismaClient: class { constructor() { return db; } } },
    './privilege.service': { getUserPermissions: async () => ({ effectivePermissions: { transfers: { request: allowed } } }) },
    '../utils/assignee': { notifyAssigned: async (to, actor, title) => { if (to !== actor.id) notes.push([to, title]); } }
  });
  const u = id => users.find(x => x.id === id);
  return { db, notes, service, u, get: (t, id) => db[t].rows.find(r => r.id === id) };
}
const ask = (toId = 'bob') => ({ toId, reason: 'Their area' });

test('nothing moves until the colleague accepts', async () => {
  const { service, u, get, notes, db } = world();
  const r = await service.request('deal', 'd1', ask(), u('ann'));
  assert.equal(get('deal', 'd1').ownerId, 'ann');
  assert.equal((await service.waiting(u('bob'))).incoming[0].id, r.id);
  assert.equal((await service.waiting(u('ann'))).outgoing.length, 1);
  await assert.rejects(service.accept(r.id, u('ann')), { statusCode: 403 });
  await assert.rejects(service.accept(r.id, u('far')), { statusCode: 404 });
  await service.accept(r.id, u('bob'));
  assert.equal(get('deal', 'd1').ownerId, 'bob');
  // One document only: the account and the rest stay.
  assert.equal(get('customer', 'c1').accountManagerId, 'ann');
  assert.equal(get('quote', 'q1').assignedToId, 'ann');
  assert.match(db.activity.rows[0].description, /ANN to BOB\. Reason: Their area/);
  assert.deepEqual(notes.map(n => n[0]), ['bob', 'ann']);
  await assert.rejects(service.accept(r.id, u('bob')), { statusCode: 409 });
  assert.equal((await service.recordTransfers('deal', 'd1', u('bob'))).history[0].status, 'ACCEPTED');
});

test('a customer transfer brings its open records', async () => {
  const { service, u, get } = world();
  const r = await service.request('customer', 'c1', ask(), u('ann'));
  await service.accept(r.id, u('bob'));
  assert.equal(get('customer', 'c1').accountManagerId, 'bob');
  for (const [t, id, f] of [['deal', 'd1', 'ownerId'], ['quote', 'q1', 'assignedToId'], ['salesorder', 'o1', 'assignedToId'], ['amccontract', 'a1', 'ownerId'], ['lead', 'l1', 'assignedToId']]) assert.equal(get(t, id)[f], 'bob', t);
  assert.equal(get('deal', 'd2').ownerId, 'ann', 'a won deal keeps its owner');
});

test('a lead moves the account only when the sender manages it', async () => {
  const own = world();
  assert.equal((await own.service.recordTransfers('lead', 'l1', own.u('ann'))).movesAccount, true);
  await own.service.accept((await own.service.request('lead', 'l1', ask(), own.u('ann'))).id, own.u('bob'));
  assert.equal(own.get('customer', 'c1').accountManagerId, 'bob');

  const other = world();
  other.get('customer', 'c1').accountManagerId = 'mia';
  assert.equal((await other.service.recordTransfers('lead', 'l1', other.u('ann'))).movesAccount, false);
  await other.service.accept((await other.service.request('lead', 'l1', ask(), other.u('ann'))).id, other.u('bob'));
  assert.equal(other.get('lead', 'l1').assignedToId, 'bob');
  assert.equal(other.get('lead', 'l1').revision, 2);
  assert.equal(other.get('customer', 'c1').accountManagerId, 'mia');
});

test('each other document type can be transferred', async () => {
  for (const [type, t, id, f] of [['quote', 'quote', 'q1', 'assignedToId'], ['order', 'salesorder', 'o1', 'assignedToId'], ['contract', 'amccontract', 'a1', 'ownerId']]) {
    const { service, u, get } = world();
    await service.accept((await service.request(type, id, ask(), u('ann'))).id, u('bob'));
    assert.equal(get(t, id)[f], 'bob', type);
    assert.equal(get('customer', 'c1').accountManagerId, 'ann');
  }
});

test('who can ask, and whom', async () => {
  const { service, u } = world();
  const no = (type, id, input, by, code) => assert.rejects(service.request(type, id, input, u(by)), { statusCode: code });
  await no('deal', 'd1', ask('mia'), 'bob', 403);        // not theirs
  await no('deal', 'd2', ask('bob'), 'ann', 403);   // already won
  await no('deal', 'd1', ask('ann'), 'ann', 400);
  for (const to of ['eng', 'far', 'gone', 'nobody']) await no('deal', 'd1', ask(to), 'ann', 400);
  await no('deal', 'd1', { toId: 'bob', reason: '  ' }, 'ann', 400);
  await no('invoice', 'd1', ask(), 'ann', 404);
  await service.request('deal', 'd1', ask(), u('ann'));
  await no('deal', 'd1', ask('mia'), 'ann', 409);   // one at a time
  const off = world({ allowed: false });
  await assert.rejects(off.service.request('deal', 'd1', ask(), off.u('ann')), { statusCode: 403 });
  assert.equal((await off.service.recordTransfers('deal', 'd1', off.u('ann'))).canRequest, false);
});

test('decline needs a reason and changes nothing; cancel frees the record', async () => {
  const { service, u, get } = world();
  const r = await service.request('deal', 'd1', ask(), u('ann'));
  await assert.rejects(service.decline(r.id, {}, u('bob')), { statusCode: 400 });
  await assert.rejects(service.decline(r.id, { reason: 'x' }, u('ann')), { statusCode: 403 });
  await service.decline(r.id, { reason: 'Too busy' }, u('bob'));
  assert.equal(get('deal', 'd1').ownerId, 'ann');
  assert.equal(get('transferrequest', r.id).response, 'Too busy');
  const again = await service.request('deal', 'd1', ask(), u('ann'));
  await assert.rejects(service.cancel(again.id, u('bob')), { statusCode: 403 });
  await service.cancel(again.id, u('ann'));
  await service.request('deal', 'd1', ask(), u('ann'));
});

test('managers see and settle requests in their branch only', async () => {
  const { service, u, get, db } = world();
  const r = await service.request('deal', 'd1', ask(), u('ann'));
  assert.equal((await service.waiting(u('mia'))).team.length, 1);
  db.user.rows.push(person('oth', 'MANAGER', 'other'));
  assert.equal((await service.waiting(u('oth'))).team.length, 0);
  await assert.rejects(service.accept(r.id, u('oth')), { statusCode: 404 });
  await service.accept(r.id, u('mia'));
  assert.equal(get('deal', 'd1').ownerId, 'bob');
  assert.equal(get('transferrequest', r.id).decidedById, 'mia');
});

test('a request is closed when the owner changed or the record finished', async () => {
  for (const change of [{ ownerId: 'mia' }, { status: 'WON' }]) {
    const { service, u, get } = world();
    const r = await service.request('deal', 'd1', ask(), u('ann'));
    Object.assign(get('deal', 'd1'), change);
    const before = get('deal', 'd1').ownerId;
    await assert.rejects(service.accept(r.id, u('bob')), { statusCode: 409 });
    assert.equal(get('deal', 'd1').ownerId, before);
    assert.equal(get('transferrequest', r.id).status, 'CANCELLED');
  }
  const { service, u, get } = world();
  const r = await service.request('deal', 'd1', ask(), u('ann'));
  get('deal', 'd1').ownerId = 'mia';
  assert.equal((await service.waiting(u('bob'))).incoming.length, 0);
  assert.equal(get('transferrequest', r.id).openKey, null);
});

test('someone who has since left cannot be given the record', async () => {
  const { service, u, get } = world();
  const r = await service.request('deal', 'd1', ask(), u('ann'));
  u('bob').isActive = false;
  await assert.rejects(service.accept(r.id, u('mia')), { statusCode: 409 });
  assert.equal(get('deal', 'd1').ownerId, 'ann');
});

test('the privilege is known, and off for agents by default', async () => {
  const db = { roleprivilege: { findUnique: async () => null } };
  const { getRolePermissions } = loadModule('src/services/privilege.service.js', { '@prisma/client': { PrismaClient: class { constructor() { return db; } } } });
  assert.equal((await getRolePermissions('AGENT')).transfers.request, false);
  assert.equal((await getRolePermissions('MANAGER')).transfers.request, true);
  assert.equal(mergePermissions(await getRolePermissions('AGENT'), { transfers: { request: true } }).transfers.request, true);
});
