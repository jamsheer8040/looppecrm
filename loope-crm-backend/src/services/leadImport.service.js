// Lead import from Excel or CSV. The same file is sent twice: once to check it, once to save it.
const { PrismaClient } = require('@prisma/client');
const { resolveActiveBranchId, allowedBranchIds } = require('../utils/branchScope');
const leadService = require('./lead.service');
const file = require('../utils/leadImport');

const prisma = new PrismaClient();
const fail = (message, statusCode = 400) => { throw { statusCode, message }; };
const OPTIONS = ['sheet', 'mapping', 'source', 'assignedToId', 'save'];

function readOptions(raw) {
  let input;
  try { input = raw ? JSON.parse(raw) : {}; } catch { fail('Invalid import options'); }
  if (!input || typeof input !== 'object' || Array.isArray(input) || Object.keys(input).some(k => !OPTIONS.includes(k))) fail('Invalid import options');
  for (const k of ['sheet', 'source', 'assignedToId']) if (input[k] != null && typeof input[k] !== 'string') fail('Invalid import options');
  return input;
}

async function run(upload, rawOptions, user, req) {
  const rules = await leadService.leadPermission(user, 'create');
  const branchId = resolveActiveBranchId(user, req);
  if (branchId === 'all') fail('Switch to one branch before importing leads');
  if (!upload) fail('Choose an Excel or CSV file');
  const options = readOptions(rawOptions);

  const sheets = await file.readSheets(upload.buffer, upload.originalname);
  const sheet = options.sheet ? sheets.find(s => s.name === options.sheet) : sheets[0];
  if (!sheet) fail('That sheet is not in the file');
  const { headers, data } = file.splitTable(sheet.rows);
  const mapping = options.mapping ? file.checkMapping(options.mapping, headers.length) : file.suggestMapping(headers);

  const [sources, industries, brands, users] = await Promise.all([
    require('./leadSources.service').list(), require('./industries.service').list(),
    prisma.productbrand.findMany({ select: { name: true } }),
    prisma.user.findMany({ where: { isActive: true, role: { not: 'EXTERNAL_ENGINEER' } }, select: { id: true, name: true, email: true, role: true, branchId: true, allowedBranches: true } })
  ]);
  const people = users.filter(u => u.role === 'SUPER' || allowedBranchIds(u).includes(branchId));
  const canAssign = ['SUPER', 'ADMIN', 'MANAGER'].includes(user.role) && !!rules.assign;
  const source = options.source || (sources.find(s => s.value === 'IMPORT') || sources[0])?.value;
  if (!sources.some(s => s.value === source)) fail('Choose a lead source from the list');
  // 'unassigned' leaves the imported leads without an owner.
  const assignee = options.assignedToId === 'unassigned' ? null : options.assignedToId || user.id;
  if (assignee !== user.id && !canAssign) fail('Lead assignment permission required', 403);
  if (assignee && assignee !== user.id && !people.some(u => u.id === assignee)) fail('Choose an active employee assigned to this branch');

  const ctx = { sources, industries: industries.map(i => i?.label || i?.name || i).filter(i => typeof i === 'string'), brands: brands.map(b => b.name), people, canAssign, defaultSource: source, defaultAssigneeId: assignee };
  const rows = data.map(d => file.buildLead(d, mapping, ctx));

  // A phone number can belong to one lead per branch, so repeats are skipped, never overwritten.
  // Some older leads store the number without the +, so both styles are looked up.
  const phones = [...new Set(rows.map(r => r.phone).filter(Boolean).flatMap(p => [p, p.slice(1)]))];
  const taken = new Set((await prisma.lead.findMany({ where: { branchId, normalizedPhone: { in: phones } }, select: { normalizedPhone: true } })).map(l => `+${l.normalizedPhone.replace(/^\+/, '')}`));
  const seen = new Map();
  for (const r of rows) {
    r.status = r.errors.length ? 'ERROR' : 'READY';
    if (r.status === 'ERROR') continue;
    if (taken.has(r.phone)) { r.status = 'DUPLICATE'; r.errors.push('This phone number already belongs to a lead in this branch'); }
    else if (seen.has(r.phone)) { r.status = 'DUPLICATE'; r.errors.push(`Same phone number as row ${seen.get(r.phone)}`); }
    else seen.set(r.phone, r.row);
  }

  if (options.save) await saveRows(rows, branchId, user);
  const count = status => rows.filter(r => r.status === status).length;
  const named = Object.fromEntries(people.map(u => [u.id, u.name]));
  return {
    sheets: sheets.map(s => s.name), sheet: sheet.name, mapping, source, canAssign,
    columns: headers.map((header, index) => ({ index, header, sample: sampleOf(data, index) })).filter(c => c.header || c.sample),
    fields: file.FIELDS.map(({ key, label, required }) => ({ key, label, required: !!required })),
    counts: { total: rows.length, ready: count('READY'), duplicates: count('DUPLICATE'), errors: count('ERROR'), created: count('CREATED'), warnings: rows.filter(r => r.warnings.length && ['READY', 'CREATED'].includes(r.status)).length },
    rows: rows.map(r => ({ row: r.row, company: r.company, phone: r.shownPhone, assignedTo: r.data.assignedToId ? named[r.data.assignedToId] || user.name || '' : 'Unassigned', status: r.status, messages: [...r.errors, ...r.warnings] }))
  };
}

const sampleOf = (data, index) => {
  for (const d of data) { const v = d.cells[index]; if (v != null && String(v).trim()) return (v instanceof Date ? v.toISOString().slice(0, 10) : String(v).trim()).slice(0, 60); }
  return '';
};

// Leads are saved one by one: a problem in one row never loses the others, and sending the file again only adds what is missing.
async function saveRows(rows, branchId, user) {
  const assigned = new Map();
  for (const r of rows) {
    if (r.status !== 'READY') continue;
    try {
      // quiet: no WhatsApp welcome message and no notification per lead.
      const lead = await leadService.createLead({ ...r.data, branchId }, user, { quiet: true });
      r.status = 'CREATED';
      if (lead.assignedToId && lead.assignedToId !== user.id) { const a = assigned.get(lead.assignedToId) || { first: lead, count: 0 }; a.count++; assigned.set(lead.assignedToId, a); }
    } catch (err) {
      if (!err.statusCode) console.error('[Lead import] Row', r.row, 'failed:', err.message);
      r.status = err.statusCode === 409 ? 'DUPLICATE' : 'ERROR';
      r.errors.push(err.statusCode ? err.message : 'This lead could not be saved. Try the file again.');
    }
  }
  for (const [userId, { first, count }] of assigned) await leadService.notifyAssignee(first, userId, count);
}

module.exports = { run };
