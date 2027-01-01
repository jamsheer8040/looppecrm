// Reads lead lists from Excel (.xlsx) or CSV and turns each row into lead fields. No database access here.
const { unzipSync, zipSync, strToU8 } = require('fflate');
const { leadFields } = require('./leadFields');
const { lifecycleChange } = require('./leadLifecycle');
const fail = (message, statusCode = 400) => { throw { statusCode, message }; };

const MAX_ROWS = 1000;
const MAX_COLUMNS = 100;
const MAX_UNPACKED = 60 * 1024 * 1024;

// aliases are compared after headerKey(): lower case, letters and digits only.
const FIELDS = [
  { key: 'company', label: 'Lead Name / Company', aliases: ['leadname', 'lead', 'company', 'companyname', 'organization', 'organisation', 'business', 'businessname', 'account', 'accountname', 'client', 'clientname', 'customer', 'customername'], help: 'Company or person. If empty, the contact name is used.', example: 'Al Noor Trading LLC' },
  { key: 'contactName', label: 'Contact Name (full)', aliases: ['contactname', 'contact', 'contactperson', 'fullname', 'name', 'person'], help: 'Split into first and last name.', example: 'Sara Ahmed' },
  { key: 'firstName', label: 'First Name', aliases: ['firstname', 'givenname', 'forename'], example: 'Sara' },
  { key: 'lastName', label: 'Last Name', aliases: ['lastname', 'surname', 'familyname'], example: 'Ahmed' },
  { key: 'phone', label: 'Phone / WhatsApp', required: true, aliases: ['phonewhatsapp', 'phone', 'phonenumber', 'phoneno', 'mobile', 'mobilenumber', 'mobileno', 'mob', 'whatsapp', 'whatsappnumber', 'tel', 'telephone', 'contactnumber', 'contactno', 'cell'], help: 'Required. UAE numbers as 05x or 971; other countries need + and the country code.', example: '0501234567' },
  { key: 'email', label: 'Email', aliases: ['email', 'emailaddress', 'mail', 'emailid'], example: 'sara@example.com' },
  { key: 'subject', label: 'Requirement', aliases: ['requirement', 'requirements', 'subject', 'inquiry', 'enquiry', 'interest', 'interestedin', 'product', 'service'], example: 'CCTV for new office' },
  { key: 'urgency', label: 'Urgency', aliases: ['urgency', 'priority'], help: 'Low, Normal, High or Urgent.', example: 'Normal' },
  { key: 'industry', label: 'Industry', aliases: ['industry', 'sector', 'businesstype'], example: 'Construction' },
  { key: 'brandName', label: 'Brand', aliases: ['brand', 'brandname'], help: 'A brand that is not in the CRM yet is added.', example: '' },
  { key: 'city', label: 'City', aliases: ['city', 'town', 'emirate', 'location'], example: 'Dubai' },
  { key: 'country', label: 'Country', aliases: ['country'], example: 'UAE' },
  { key: 'source', label: 'Lead Source', aliases: ['leadsource', 'source', 'channel'], help: 'One of the lead sources in Settings.', example: '' },
  { key: 'status', label: 'Status', aliases: ['status', 'leadstatus', 'stage'], help: 'New, Contacted, Qualified or Follow Up. Empty means New.', example: 'New' },
  { key: 'nextFollowUpDate', label: 'Next Follow-up Date', aliases: ['nextfollowupdate', 'nextfollowup', 'followupdate', 'followup'], help: 'DD/MM/YYYY, today or later.', example: '' },
  { key: 'assignedTo', label: 'Assigned To', aliases: ['assignedto', 'assignee', 'owner', 'leadowner', 'salesperson', 'agent'], help: 'Name or email of a CRM user in this branch.', example: '' },
  { key: 'notes', label: 'Notes', aliases: ['notes', 'note', 'remarks', 'remark', 'comments', 'comment', 'description'], example: 'Met at exhibition' }
];
const FIELD = Object.fromEntries(FIELDS.map(f => [f.key, f]));
const headerKey = v => String(v ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
const same = v => String(v ?? '').trim().toLowerCase();

// ─── Reading files ───────────────────────────────────────────────────────────
function parseCsv(text) {
  text = text.replace(/^\uFEFF/, '');
  let delimiter = null;
  const hint = /^sep=(.)\r?\n/i.exec(text);
  if (hint) { delimiter = hint[1]; text = text.slice(hint[0].length); }
  if (!delimiter) {
    // Excel uses ; in some regions. Count separators outside quotes on the first line.
    const first = (/^(?:"(?:[^"]|"")*"|[^"\r\n])*/.exec(text.trimStart()) || [''])[0].replace(/"(?:[^"]|"")*"/g, '');
    delimiter = [',', ';', '\t'].map(d => [d, first.split(d).length]).sort((a, b) => b[1] - a[1])[0][0];
  }
  const rows = []; let row = [], cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false; } else cell += ch;
    } else if (ch === '"' && cell.trim() === '') { cell = ''; quoted = true; }
    else if (ch === delimiter) { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += ch;
  }
  if (quoted) fail('This CSV file has an unclosed quote. Save it again from Excel and retry.');
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

function decodeText(buffer) {
  if (buffer[0] === 0xff && buffer[1] === 0xfe) return new TextDecoder('utf-16le').decode(buffer);
  if (buffer.includes(0)) fail('This is not a readable CSV file. Upload an Excel (.xlsx) or CSV file.');
  try { return new TextDecoder('utf-8', { fatal: true }).decode(buffer); }
  catch { fail('Some letters in this CSV cannot be read safely. In Excel choose Save As → "CSV UTF-8", or upload the .xlsx file.'); }
}

// Returns [{ name, rows }], leaving out empty sheets.
async function readSheets(buffer, filename = '') {
  if (!buffer?.length) fail('This file is empty');
  if (buffer[0] === 0xd0 && buffer[1] === 0xcf) fail('Old .xls and password-protected files cannot be read. In Excel choose Save As → "Excel Workbook (.xlsx)" without a password.');
  let sheets;
  if (buffer[0] === 0x50 && buffer[1] === 0x4b) {
    try {
      let size = 0; let workbook = false;
      unzipSync(buffer, { filter: f => { size += f.originalSize; if (f.name === 'xl/workbook.xml') workbook = true; return false; } });
      if (!workbook) fail('This is not an Excel workbook. Upload an .xlsx or CSV file.');
      if (size > MAX_UNPACKED) fail('This workbook is too large. Copy only the leads into a new file.', 413);
      const read = require('read-excel-file/node');
      sheets = (await (read.default || read)(buffer)).map(s => ({ name: s.sheet, rows: s.data }));
    } catch (err) {
      if (err.statusCode) throw err;
      fail('This Excel file could not be read. Open it in Excel, save it again as .xlsx and retry.');
    }
  } else {
    if (!/\.(csv|txt|tsv)$/i.test(filename)) fail('Upload an Excel (.xlsx) or CSV file');
    sheets = [{ name: 'CSV', rows: parseCsv(decodeText(buffer)) }];
  }
  sheets = sheets.filter(s => s.rows.some(r => r.some(v => cellText(v))));
  if (!sheets.length) fail('No data was found in this file');
  return sheets;
}

function cellText(value) {
  if (value == null) return '';
  if (value instanceof Date) return Number.isFinite(value.getTime()) ? value.toISOString().slice(0, 10) : '';
  if (typeof value === 'number') return Number.isInteger(value) ? value.toFixed(0) : String(value);
  return String(value).trim();
}

// ─── Columns ─────────────────────────────────────────────────────────────────
function suggestMapping(headers) {
  const keys = headers.map(headerKey); const used = new Set(); const mapping = {};
  for (const f of FIELDS) {
    for (const name of [headerKey(f.label), ...f.aliases]) {
      const i = keys.findIndex((k, n) => k === name && !used.has(n));
      if (i >= 0) { mapping[f.key] = i; used.add(i); break; }
    }
  }
  return mapping;
}

// The heading row is the one (near the top) that matches the most known column names; titles above it are ignored.
function splitTable(rows) {
  const top = rows.slice(0, 15).map((r, i) => ({ i, r, filled: r.filter(v => cellText(v)).length })).filter(x => x.filled);
  if (!top.length) fail('Add a heading row with the column names (Lead Name, Phone…) at the top of the sheet');
  let best = top[0], score = 0;
  for (const x of top) { const s = Object.keys(suggestMapping(x.r.map(cellText))).length; if (s > score) { best = x; score = s; } }
  const width = Math.min(MAX_COLUMNS, Math.max(...rows.map(r => r.length)));
  const headers = Array.from({ length: width }, (_, i) => cellText(best.r[i]));
  const data = rows.slice(best.i + 1).map((cells, n) => ({ row: best.i + n + 2, cells })).filter(x => x.cells.some(v => cellText(v)));
  if (!data.length) fail('There are no leads under the heading row');
  if (data.length > MAX_ROWS) fail(`This file has ${data.length} leads. Import up to ${MAX_ROWS} at a time.`);
  return { headers, data };
}

function checkMapping(mapping, width) {
  if (!mapping || typeof mapping !== 'object' || Array.isArray(mapping)) fail('Match the columns first');
  const out = {};
  for (const [key, index] of Object.entries(mapping)) {
    if (!Object.hasOwn(FIELD, key)) fail('Unknown lead field');
    if (index === null || index === '') continue;
    if (!Number.isInteger(index) || index < 0 || index >= width) fail('Match the columns again');
    out[key] = index;
  }
  return out;
}

// ─── Values ──────────────────────────────────────────────────────────────────
// Lead lists hold landlines and numbers typed without +, which the lead form does not need to handle.
function importPhone(value) {
  let text = cellText(value).replace(/[\u200e\u200f\u202a-\u202e\u00a0]/g, ' ').trim();
  if (/^\d+(\.\d+)?e\+?\d+$/i.test(text)) return { error: 'Excel shortened this phone number. Format the column as Text and enter it again' };
  const parts = text.split(/\s*[/,;\n|]\s*/).filter(Boolean);
  text = parts[0] || '';
  const digits = text.replace(/\D/g, '');
  if (/^[+\d\s().-]+$/.test(text)) {
    if (/^0[234679]\d{7}$/.test(digits)) text = `+971${digits.slice(1)}`;
    else if (/^971[234679]\d{7}$/.test(digits)) text = `+${digits}`;
    else if (/^9710\d{8,9}$/.test(digits)) text = `+971${digits.slice(4)}`; // +971 (0)50…
  }
  if (/^[1-9]\d{9,14}$/.test(digits) && !text.startsWith('+') && !/^9715\d{8}$/.test(digits)) return { phone: text, error: 'Add + before the country code, for example +44 7911 123456' };
  return { phone: text, others: parts.slice(1) };
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
// Text dates are read day first (UAE style). Returns null when it is not a real date.
function importDate(value) {
  const text = cellText(value).replace(/[ T]\d{1,2}:\d{2}.*$/, '');
  let y, m, d, x;
  if ((x = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(text))) [, y, m, d] = x;
  else if ((x = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/.exec(text))) [, d, m, y] = x;
  else if ((x = /^(\d{1,2})[-\s]([a-z]{3})[a-z]*[-\s,]+(\d{4})$/i.exec(text))) { d = x[1]; m = MONTHS.indexOf(x[2].toLowerCase()) + 1; y = x[3]; }
  else return null;
  const out = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  const date = new Date(`${out}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === out ? out : null;
}

const STATUS = { new: 'NEW', open: 'NEW', contacted: 'CONTACTED', qualified: 'QUALIFIED', followup: 'FOLLOW_UP', lost: 'LOST', archived: 'ARCHIVED' };

// ctx: { sources, industries, brands, people, canAssign, defaultSource, defaultAssigneeId }
function buildLead({ row, cells }, mapping, ctx, now = new Date()) {
  const errors = [], warnings = [];
  const get = key => mapping[key] === undefined ? '' : cellText(cells[mapping[key]]);
  const data = {};
  for (const key of ['company', 'firstName', 'lastName', 'subject', 'city', 'country']) if (get(key)) data[key] = get(key).replace(/\s+/g, ' ');
  const contact = get('contactName').replace(/\s+/g, ' ');
  if (contact && !data.firstName && !data.lastName) { const [first, ...rest] = contact.split(' '); data.firstName = first; if (rest.length) data.lastName = rest.join(' '); }
  if (!data.company) data.company = contact || [data.firstName, data.lastName].filter(Boolean).join(' ');
  if (!data.company) errors.push('Lead name is missing');

  const notes = get('notes') ? [get('notes')] : [];
  const p = importPhone(mapping.phone === undefined ? '' : cells[mapping.phone]);
  if (p.error) errors.push(p.error);
  else if (!p.phone) errors.push('Phone number is missing');
  else { data.phone = p.phone; if (p.others.length) { notes.push(`Other phone: ${p.others.join(', ')}`); warnings.push('Only the first phone number is used; the others go to notes'); } }

  const email = get('email');
  if (email) { if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) data.email = email; else { notes.push(`Email in file: ${email}`); warnings.push('Email is not valid, so it goes to notes'); } }
  const urgency = get('urgency').toUpperCase();
  if (urgency) { if (['LOW', 'NORMAL', 'HIGH', 'URGENT'].includes(urgency)) data.urgency = urgency; else if (urgency === 'MEDIUM') data.urgency = 'NORMAL'; else warnings.push(`Urgency "${get('urgency')}" is not known; Normal is used`); }
  const industry = get('industry');
  if (industry) data.industry = ctx.industries.find(x => same(x) === same(industry)) || industry;
  const brand = get('brandName');
  if (brand) { const known = ctx.brands.find(b => same(b) === same(brand)); data.brandName = known || brand; if (!known) warnings.push(`New brand "${brand}" will be added`); }

  data.source = ctx.defaultSource;
  const source = get('source');
  if (source) { const known = ctx.sources.find(s => same(s.value) === same(source) || same(s.label) === same(source)); if (known) data.source = known.value; else warnings.push(`Source "${source}" is not in Settings; the chosen source is used`); }

  const date = get('nextFollowUpDate');
  if (date) { const parsed = importDate(cells[mapping.nextFollowUpDate]); if (parsed) data.nextFollowUpDate = parsed; else errors.push(`"${date}" is not a date (use DD/MM/YYYY)`); }
  const status = get('status');
  if (status) { data.status = STATUS[headerKey(status)]; if (!data.status) { delete data.status; errors.push(`Status "${status}" is not known (New, Contacted, Qualified or Follow Up)`); } }
  else data.status = date ? 'FOLLOW_UP' : 'NEW';

  data.assignedToId = ctx.defaultAssigneeId;
  const person = get('assignedTo');
  if (person) {
    const hits = ctx.people.filter(u => same(u.email) === same(person) || same(u.name) === same(person));
    if (!ctx.canAssign) { if (!(hits.length === 1 && hits[0].id === ctx.defaultAssigneeId)) warnings.push('You cannot assign leads to others; this one is yours'); }
    else if (hits.length === 1) data.assignedToId = hits[0].id;
    else warnings.push(`${hits.length ? 'More than one user is called' : 'No active user in this branch is called'} "${person}"; the chosen person is used`);
  }
  if (notes.length) data.notes = notes.join('\n');

  let phone = null;
  if (!errors.length) {
    // The same checks as saving, so the preview and the import agree.
    try {
      const checked = leadFields(data, true);
      phone = checked.normalizedPhone;
      lifecycleChange({ status: null, revision: 0 }, checked, 'preview', 'CAPTURE', now);
    } catch (err) { if (!err.statusCode) throw err; errors.push(err.message); }
  }
  return { row, data, phone, company: data.company || '', shownPhone: phone || p.phone || cellText(cells[mapping.phone]), errors, warnings };
}

// ─── Template workbook ───────────────────────────────────────────────────────
const xml = v => String(v).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const column = i => (i >= 26 ? String.fromCharCode(64 + Math.floor(i / 26)) : '') + String.fromCharCode(65 + i % 26);
function sheetXml(rows, widths) {
  const cols = widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" style="1" customWidth="1"/>`).join('');
  const body = rows.map((r, y) => `<row r="${y + 1}">${r.map((v, x) => v === '' ? '' : `<c r="${column(x)}${y + 1}" t="inlineStr" s="${y ? 1 : 2}"><is><t>${xml(v)}</t></is></c>`).join('')}</row>`).join('');
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${cols}</cols><sheetData>${body}</sheetData></worksheet>`;
}
// Every column is formatted as Text so Excel keeps the leading 0 of phone numbers.
function templateWorkbook() {
  const listed = FIELDS.filter(f => f.key !== 'contactName');
  const head = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'; const main = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'; const rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'; const pkg = 'http://schemas.openxmlformats.org/package/2006';
  const type = 'application/vnd.openxmlformats-officedocument.spreadsheetml';
  const files = {
    '[Content_Types].xml': `${head}<Types xmlns="${pkg}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${type}.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="${type}.worksheet+xml"/><Override PartName="/xl/worksheets/sheet2.xml" ContentType="${type}.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="${type}.styles+xml"/></Types>`,
    '_rels/.rels': `${head}<Relationships xmlns="${pkg}/relationships"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    'xl/workbook.xml': `${head}<workbook xmlns="${main}" xmlns:r="${rel}"><sheets><sheet name="Leads" sheetId="1" r:id="rId1"/><sheet name="Guide" sheetId="2" r:id="rId2"/></sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': `${head}<Relationships xmlns="${pkg}/relationships"><Relationship Id="rId1" Type="${rel}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${rel}/worksheet" Target="worksheets/sheet2.xml"/><Relationship Id="rId3" Type="${rel}/styles" Target="styles.xml"/></Relationships>`,
    'xl/styles.xml': `${head}<styleSheet xmlns="${main}"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="49" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="49" fontId="1" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1"/></cellXfs></styleSheet>`,
    'xl/worksheets/sheet1.xml': sheetXml([listed.map(f => f.label)], listed.map(f => Math.max(16, f.label.length + 4))),
    'xl/worksheets/sheet2.xml': sheetXml([['Column', 'What to enter', 'Example'], ...listed.map(f => [f.label, f.help || 'Optional', f.example])], [26, 80, 28])
  };
  return Buffer.from(zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, strToU8(v)]))));
}

module.exports = { FIELDS, MAX_ROWS, parseCsv, readSheets, splitTable, suggestMapping, checkMapping, importPhone, importDate, buildLead, templateWorkbook };
