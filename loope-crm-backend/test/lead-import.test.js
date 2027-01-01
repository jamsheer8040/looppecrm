const { test } = require('node:test');
const assert = require('node:assert/strict');
const loadModule = require('./helpers/load-module');
const imp = require('../src/utils/leadImport');
const csv = s => Buffer.from(s, 'utf8');

test('CSV files: quotes, line breaks in cells, ; separators, BOM and Arabic text', async () => {
  assert.deepEqual(imp.parseCsv('a,b\r\n"x, ""y""","line1\nline2"\r\n'), [['a', 'b'], ['x, "y"', 'line1\nline2']]);
  assert.deepEqual(imp.parseCsv('\uFEFFName;Phone\nA;1'), [['Name', 'Phone'], ['A', '1']]);
  assert.deepEqual(imp.parseCsv('sep=;\nName;Phone'), [['Name', 'Phone']]);
  assert.throws(() => imp.parseCsv('a,"b'), { message: /unclosed quote/ });
  const [s] = await imp.readSheets(csv('Name,Phone\nشركة النور,0501234567'), 'x.csv');
  assert.equal(s.rows[1][0], 'شركة النور');
  await assert.rejects(imp.readSheets(Buffer.from([0x4e, 0x2c, 0xe4, 0xc7, 0x0a]), 'x.csv'), { message: /CSV UTF-8/ });
  await assert.rejects(imp.readSheets(Buffer.from([0xd0, 0xcf, 0x11]), 'x.xls'), { message: /Save As/ });
  await assert.rejects(imp.readSheets(csv('hello'), 'x.pdf'), { message: /Excel/ });
  await assert.rejects(imp.readSheets(csv('PK not a zip'), 'x.xlsx'), { statusCode: 400 });
});

test('The template opens as Excel and its columns match by themselves', async () => {
  const sheets = await imp.readSheets(imp.templateWorkbook(), 'Lead_Import_Template.xlsx');
  assert.deepEqual(sheets.map(s => s.name), ['Leads', 'Guide']);
  const map = imp.suggestMapping(sheets[0].rows[0]);
  assert.equal(Object.keys(map).length, imp.FIELDS.length - 1);
  assert.throws(() => imp.splitTable(sheets[0].rows), { message: /no leads/ });
});

test('Headings are found under a title, and common names are recognised', () => {
  const t = imp.splitTable([['Exhibition list'], [], ['Company Name', 'Contact Person', 'Mobile No.', 'E-mail'], ['Acme', 'Sara Ahmed', 501234567, ''], [null, '']]);
  assert.deepEqual(imp.suggestMapping(t.headers), { company: 0, contactName: 1, phone: 2, email: 3 });
  assert.deepEqual(t.data.map(d => d.row), [4]);
  assert.throws(() => imp.splitTable([['Phone'], ...Array.from({ length: 1001 }, () => ['1'])]), { message: /up to 1000/ });
  assert.throws(() => imp.checkMapping({ phone: 9 }, 2), { statusCode: 400 });
  assert.throws(() => imp.checkMapping({ constructor: 0 }, 2), { statusCode: 400 });
});

test('Phones and dates as people type them', () => {
  assert.equal(imp.importPhone('04 333 1234').phone, '+97143331234');
  assert.equal(imp.importPhone(97143331234).phone, '+97143331234');
  assert.equal(imp.importPhone('+971 (0)50 123 4567').phone, '+971501234567');
  assert.deepEqual(imp.importPhone('0501234567 / 0559876543').others, ['0559876543']);
  assert.match(imp.importPhone('9.71501E+11').error, /shortened/);
  assert.equal(imp.importDate('05/03/2027'), '2027-03-05');
  assert.equal(imp.importDate(new Date('2027-03-05T00:00:00Z')), '2027-03-05');
  assert.equal(imp.importDate('5-Mar-2027'), '2027-03-05');
  assert.equal(imp.importDate('31/02/2027'), null);
});

const ctx = { sources: [{ value: 'IMPORT', label: 'External Import' }, { value: 'WEB', label: 'Web Form' }], industries: ['Retail'], brands: ['Hikvision'], canAssign: true, defaultSource: 'IMPORT', defaultAssigneeId: 'me',
  people: [{ id: 'me', name: 'Me', email: 'me@x.test' }, { id: 'u2', name: 'Sam Lee', email: 'sam@x.test' }] };
const row = (o, c = ctx) => { const keys = Object.keys(o); return imp.buildLead({ row: 2, cells: Object.values(o) }, Object.fromEntries(keys.map((k, i) => [k, i])), c, new Date('2027-01-01T08:00:00Z')); };

test('A row becomes a lead, with clear problems and warnings', () => {
  const ok = row({ contactName: 'Sara Al Ahmed', phone: 501234567, email: 'bad', source: 'web form', industry: 'retail', brandName: 'hikvision', nextFollowUpDate: '05/03/2027', assignedTo: 'SAM@x.test' });
  assert.deepEqual(ok.errors, []);
  assert.equal(ok.phone, '+971501234567');
  assert.deepEqual([ok.data.company, ok.data.firstName, ok.data.lastName], ['Sara Al Ahmed', 'Sara', 'Al Ahmed']);
  assert.deepEqual([ok.data.source, ok.data.industry, ok.data.brandName, ok.data.status, ok.data.nextFollowUpDate, ok.data.assignedToId], ['WEB', 'Retail', 'Hikvision', 'FOLLOW_UP', '2027-03-05', 'u2']);
  assert.match(ok.data.notes, /Email in file: bad/);
  assert.match(row({ company: 'A', phone: '' }).errors[0], /missing/);
  assert.match(row({ company: 'A', phone: '447911123456' }).errors[0], /Add \+/);
  assert.match(row({ company: 'A', phone: '0501234567', status: 'Lost' }).errors[0], /Lost or Archived/);
  assert.match(row({ company: 'A', phone: '0501234567', status: 'Follow Up' }).errors[0], /follow-up date/);
  assert.match(row({ company: 'A', phone: '0501234567', nextFollowUpDate: '01/12/2026' }).errors[0], /today or later/);
  assert.match(row({ company: 'A', phone: '0501234567', status: 'Hot' }).errors[0], /not known/);
  const agent = row({ company: 'A', phone: '0501234567', assignedTo: 'Sam Lee' }, { ...ctx, canAssign: false });
  assert.equal(agent.data.assignedToId, 'me'); assert.equal(agent.warnings.length, 1);
});

function importer({ role = 'MANAGER', rules = { assign: true }, taken = [] } = {}) {
  const created = [], notices = [];
  const db = { productbrand: { findMany: async () => [] }, lead: { findMany: async ({ where }) => taken.filter(p => where.normalizedPhone.in.includes(p)).map(normalizedPhone => ({ normalizedPhone })) },
    user: { findMany: async () => [{ id: 'u2', name: 'Sam', email: 's@x', role: 'AGENT', branchId: 'b1', allowedBranches: [] }, { id: 'far', name: 'Far', email: 'f@x', role: 'AGENT', branchId: 'b2', allowedBranches: [] }] } };
  const service = loadModule('src/services/leadImport.service.js', {
    '@prisma/client': { PrismaClient: class { constructor() { return db; } } },
    './leadSources.service': { list: async () => ctx.sources }, './industries.service': { list: async () => ['Retail'] },
    './lead.service': { leadPermission: async () => rules, notifyAssignee: async (l, u, n) => notices.push([u, n]),
      createLead: async (data, user, opts) => { if (data.company === 'Breaks') throw new Error('db'); created.push({ data, opts }); return { ...data }; } }
  });
  const user = { id: 'me', name: 'Me', role, branchId: 'b1' };
  const go = (text, options = {}, branch = 'b1') => service.run({ buffer: csv(text), originalname: 'l.csv' }, JSON.stringify(options), user, { headers: { 'x-branch-id': branch } });
  return { go, created, notices };
}

test('Checking saves nothing; importing skips duplicates and keeps going after a failed row', async () => {
  const t = importer({ taken: ['+971500000001'] });
  const file = 'Company,Phone\nOld,0500000001\nA,0500000002\nA again,050 000 0002\nBreaks,0500000003\nB,0500000004\nNo phone,';
  const preview = await t.go(file);
  assert.equal(t.created.length, 0);
  assert.deepEqual(preview.counts, { total: 6, ready: 3, duplicates: 2, errors: 1, created: 0, warnings: 0 });
  assert.match(preview.rows[2].messages[0], /row 3/);
  const done = await t.go(file, { save: true, mapping: preview.mapping, assignedToId: 'u2' });
  assert.deepEqual(done.rows.map(r => r.status), ['DUPLICATE', 'CREATED', 'DUPLICATE', 'ERROR', 'CREATED', 'ERROR']);
  assert.ok(t.created.every(c => c.opts.quiet && c.data.branchId === 'b1' && c.data.assignedToId === 'u2'));
  assert.deepEqual(t.notices, [['u2', 2]]);
});

test('Older leads stored without the + are still recognised', async () => {
  const r = await importer({ taken: ['971500000001'] }).go('Company,Phone\nOld,0500000001');
  assert.equal(r.counts.duplicates, 1);
});

test('Import respects branch and assignment rules', async () => {
  const file = 'Company,Phone\nA,0500000002';
  await assert.rejects(importer().go(file, { assignedToId: 'far' }), { message: /this branch/ });
  await assert.rejects(importer({ role: 'AGENT', rules: {} }).go(file, { assignedToId: 'u2' }), { statusCode: 403 });
  await assert.rejects(importer({ role: 'SUPER' }).go(file, {}, 'all'), { message: /one branch/ });
  await assert.rejects(importer().go(file, { branchId: 'b2' }), { message: /Invalid import options/ });
  await assert.rejects(importer().go(file, { source: 'NOPE' }), { message: /lead source/ });
});
