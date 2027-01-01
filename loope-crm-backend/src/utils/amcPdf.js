// AMC contract and utilisation statement PDFs (A4), in the same style as the quotation.
const PDFDocument = require('pdfkit');
const path = require('node:path');
const { decimalsOf } = require('./quoteCurrency');
const defaultIssuer = require('../../assets/purchase-issuer.json');
const DEFAULT_LOGO = path.resolve(__dirname, '../../assets/po-reference-logo.png');

const ink = '#1c2c35', muted = '#7b8a93', teal = '#087f89', pale = '#f2f4f6', headBg = '#d6e8f5', line = '#dde3e7';
const date = v => v ? new Date(v).toLocaleDateString('en-GB', { timeZone: 'UTC', day: '2-digit', month: 'short', year: 'numeric' }) : '-';
const amount = (v, currency) => { const d = decimalsOf(currency); return Number(v || 0).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }); };
const COVERAGE = { COMPREHENSIVE: 'Comprehensive (parts included)', NON_COMPREHENSIVE: 'Non-comprehensive (parts excluded)' };
const BILLING = { ONE_TIME: 'One-time', MONTHLY: 'Monthly', QUARTERLY: 'Quarterly', HALF_YEARLY: 'Half-yearly', YEARLY: 'Yearly' };
const TYPE = { AMC_CALL: 'Call', PPM: 'Preventive visit' };
const STATUS = { NEW: 'New', ASSIGNED: 'Assigned', SCHEDULED: 'Scheduled', IN_PROGRESS: 'In progress', ON_HOLD: 'On hold', RESOLVED: 'Resolved', CLOSED: 'Closed', REOPENED: 'Reopened', CANCELLED: 'Cancelled' };

function setup(title, { issuer = defaultIssuer }) {
  const doc = new PDFDocument({ size: 'A4', margins: { top: 145, bottom: 105, left: 40, right: 40 }, bufferPages: true, info: { Title: title, Author: issuer.name } });
  doc.registerFont('Body', path.resolve(__dirname, '../../assets/fonts/DejaVuSans.ttf'));
  const latin = v => /^[\x20-\x7E -ÿ–—‘’“”•€\n\r\t]*$/.test(v);
  const text = (value, x, y, w, size = 9, color = ink, align = 'left', bold = false) => {
    const str = String(value ?? '-');
    doc.font(latin(str) ? (bold ? 'Helvetica-Bold' : 'Helvetica') : 'Body');
    return doc.fontSize(size).fillColor(color).text(str, x, y, { width: w, align });
  };
  doc.on('pageAdded', () => { doc.y = 145; });
  return { doc, text };
}

function frame(doc, text, heading, { issuer = defaultIssuer, logo = DEFAULT_LOGO }) {
  const pages = doc.bufferedPageRange();
  for (let page = 0; page < pages.count; page++) {
    doc.switchToPage(page);
    doc.page.margins.bottom = 0;
    try { doc.image(logo, 40, 40, { fit: [120, 70] }); } catch { /* missing logo */ }
    text(heading, 230, 34, 325, 22, ink, 'right', true);
    text(issuer.name, 250, 84, 305, 9.5, ink, 'right', true);
    text(issuer.address, 250, 97, 305, 8.5, muted, 'right');
    text([issuer.phone ? `Tel: ${issuer.phone}` : '', issuer.trn ? `TRN ${issuer.trn}` : ''].filter(Boolean).join('   |   ') || ' ', 235, 109, 320, 8.5, muted, 'right');
    doc.moveTo(40, 132).lineTo(555, 132).strokeColor(teal).lineWidth(1).stroke();
    doc.moveTo(40, 795).lineTo(555, 795).strokeColor('#d3dce0').lineWidth(0.6).stroke();
    doc.font('Helvetica').fontSize(8).fillColor(teal).text(issuer.website || '', 40, 804, { width: 120, lineBreak: false });
    doc.fillColor(muted).text(issuer.officeAddress || issuer.address || '', 160, 804, { width: 280, align: 'center', lineBreak: false });
    doc.text(`Page ${page + 1} of ${pages.count}`, 445, 804, { width: 110, align: 'right', lineBreak: false });
  }
}

function parties(doc, text, c, details) {
  text('CUSTOMER', 40, 152, 270, 7.5, muted, 'left', true);
  let y = 168;
  [c.customer?.company || c.customer?.name, c.customer?.company && c.customer?.name !== c.customer?.company ? c.customer?.name : null, c.siteAddress, c.siteContactName ? `Site contact: ${c.siteContactName}${c.siteContactPhone ? ` · ${c.siteContactPhone}` : ''}` : null]
    .filter(Boolean).forEach((v, i) => { text(v, 40, y, 280, i === 0 ? 11.5 : 9, ink, 'left', i === 0); y = doc.y + 3; });
  text('CONTRACT DETAILS', 340, 152, 215, 7.5, muted, 'left', true);
  let my = 168;
  for (const [label, value] of details) { text(label, 340, my, 100, 9, muted); text(value, 430, my, 125, 9, ink, 'right', true); my = Math.max(my + 16, doc.y + 4); }
  doc.y = Math.max(y, my) + 16;
}

function table(doc, text, columns, rows, bottom = 735) {
  const header = () => { const y = doc.y; doc.rect(40, y, 515, 24).fill(headBg); columns.forEach(c => text(c.label, c.x + 5, y + 8, c.w - 10, 7.5, ink, c.align || 'left', true)); doc.y = y + 30; };
  header();
  rows.forEach(row => {
    doc.font('Helvetica').fontSize(8.5);
    const h = Math.max(22, ...columns.map((c, i) => doc.heightOfString(String(row[i] ?? '-'), { width: c.w - 10 }) + 12));
    if (doc.y + h > bottom) { doc.addPage(); header(); }
    const y = doc.y;
    columns.forEach((c, i) => text(row[i] ?? '-', c.x + 5, y, c.w - 10, 8.5, ink, c.align || 'left'));
    doc.moveTo(40, y + h - 6).lineTo(555, y + h - 6).strokeColor(line).lineWidth(0.6).stroke();
    doc.y = y + h;
  });
}
const cols = (widths, labels, aligns = []) => { let x = 40; return widths.map((w, i) => { const c = { x, w, label: labels[i], align: aligns[i] }; x += w; return c; }); };

function section(doc, text, title, bottom = 735) { if (doc.y + 60 > bottom) doc.addPage(); doc.y += 8; text(title, 40, doc.y, 515, 8, muted, 'left', true); doc.y += 6; }

function finish(doc) {
  // Collects the output; the caller ends the document once every page is drawn.
  return new Promise((resolve, reject) => { const chunks = []; doc.on('data', c => chunks.push(c)); doc.on('error', reject); doc.on('end', () => resolve(Buffer.concat(chunks))); });
}

function contractPdf({ contract: c, usage, currency = 'AED', issuer = defaultIssuer, logo = DEFAULT_LOGO }) {
  const { doc, text } = setup(`AMC Contract ${c.contractNumber}`, { issuer });
  const done = finish(doc);
  parties(doc, text, c, [['Contract No', c.contractNumber], ['Period', `${date(c.startDate)} – ${date(c.endDate)}`], ['Coverage', c.coverage === 'COMPREHENSIVE' ? 'Comprehensive' : 'Non-comprehensive'],
    ['Contract value', `${currency} ${amount(c.contractValue, currency)}`], ['Billing', BILLING[c.billingPlan] || c.billingPlan], ['Account owner', c.owner?.name || '-']]);
  text(c.title, 40, doc.y, 515, 12, ink, 'left', true); doc.y += 6;

  section(doc, text, 'ENTITLEMENT');
  const sla = c.sla ? Object.entries(c.sla).map(([p, v]) => `${p[0]}${p.slice(1).toLowerCase()}: response ${v.response / 60}h, resolution ${v.resolution / 60}h${v.allHours ? ' (24×7)' : ''}`).join('\n') : 'Standard service levels';
  const hours = c.coverageHours ? `${c.coverageHours.days.map(d => ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d]).join(', ')} ${c.coverageHours.start}–${c.coverageHours.end}` : 'Standard working hours';
  const modeEntitlementText = (unit, limitRaw, legacyAllowed = null) => {
    if (unit === 'CALLS' && limitRaw != null) return `${Number(limitRaw)} calls during the contract period`;
    if (unit === 'HOURS' && limitRaw != null) return `${Number(limitRaw)} hours during the contract period`;
    if (legacyAllowed != null) return `${legacyAllowed} calls (shared allowance)`;
    return 'Unlimited';
  };
  table(doc, text, cols([170, 345], ['Item', 'Included']), [
    ['Coverage', COVERAGE[c.coverage]],
    ['Remote support calls', modeEntitlementText(c.remoteCallUnit, c.remoteCallsLimit, c.callsAllowed)],
    ['Onsite support calls', modeEntitlementText(c.onsiteCallUnit, c.onsiteCallsLimit, c.callsAllowed)],
    ['Preventive maintenance visits', c.ppmVisits ? `${c.ppmVisits} planned visits` : 'None'],
    ['Response and resolution', sla],
    ['Coverage hours', hours],
    ...(c.extraCallRate != null ? [['Calls beyond the allowance', `${currency} ${amount(c.extraCallRate, currency)} per call`]] : [])
  ]);

  if (c.assets?.length) {
    section(doc, text, 'COVERED EQUIPMENT');
    table(doc, text, cols([26, 229, 40, 110, 110], ['#', 'Description', 'Qty', 'Serial no.', 'Location'], [null, null, 'right']),
      c.assets.map((a, i) => [i + 1, a.product?.name && a.product.name !== a.description ? `${a.description}\n${a.product.name}` : a.description, a.quantity, a.serialNumber || '-', a.location || '-']));
  }
  if (c.schedule?.length) {
    section(doc, text, 'PREVENTIVE MAINTENANCE SCHEDULE');
    table(doc, text, cols([60, 150, 305], ['Visit', 'Planned date', 'Status']), c.schedule.map(v => [v.visitNo, date(v.dueDate), v.doneAt ? `Done ${date(v.doneAt)}` : v.ticket ? `Ticket ${v.ticket.ticketNumber}` : 'Planned']));
  }
  const terms = String(c.terms || '').split('\n').map(t => t.trim()).filter(Boolean);
  if (terms.length) {
    section(doc, text, 'TERMS & CONDITIONS');
    terms.forEach((t, i) => { if (doc.y + 30 > 735) doc.addPage(); const y = doc.y; text(`${i + 1}.`, 40, y, 16, 8.5, teal, 'left', true); text(t, 58, y, 497, 8.5); doc.y += 4; });
  }
  // Signatures
  if (doc.y + 110 > 735) doc.addPage();
  const by = doc.y + 14;
  [[40, `For ${issuer.name}`], [305, `For ${c.customer?.company || c.customer?.name || 'the customer'}`]].forEach(([x, label]) => {
    doc.rect(x, by, 250, 92).fill(pale);
    text(label.toUpperCase(), x + 14, by + 12, 225, 7.5, muted, 'left', true);
    ['Name', 'Signature', 'Date'].forEach((l, i) => { const ly = by + 34 + i * 18; text(l, x + 14, ly, 60, 8.5, muted); doc.moveTo(x + 76, ly + 10).lineTo(x + 236, ly + 10).strokeColor('#cfd8dd').lineWidth(0.6).stroke(); });
  });
  frame(doc, text, 'AMC CONTRACT', { issuer, logo });
  doc.end();
  return done;
}

function statementPdf({ contract: c, usage, calls = [], currency = 'AED', issuer = defaultIssuer, logo = DEFAULT_LOGO }) {
  const { doc, text } = setup(`AMC Utilisation ${c.contractNumber}`, { issuer });
  const done = finish(doc);
  parties(doc, text, c, [['Contract No', c.contractNumber], ['Period', `${date(c.startDate)} – ${date(c.endDate)}`], ['Statement date', date(new Date())], ['Status', c.status[0] + c.status.slice(1).toLowerCase()]]);

  const fmtSummary = (m) => {
    if (!m || m.unit === 'UNLIMITED') return `${m?.callsUsed || 0} / Unlim.`;
    const suffix = m.unit === 'HOURS' ? 'h' : '';
    return `${m.used}${suffix} / ${m.allowed}${suffix}`;
  };
  // Summary tiles
  const tiles = [
    [usage.remote?.unit === 'SHARED' ? 'REMOTE (SHARED LIMIT)' : 'REMOTE SUPPORT', fmtSummary(usage.remote)],
    [usage.onsite?.unit === 'SHARED' ? 'ONSITE (SHARED LIMIT)' : 'ONSITE SUPPORT', fmtSummary(usage.onsite)],
    ['PREVENTIVE VISITS', `${usage.ppmDone} of ${usage.ppmPlanned} done`],
    ['BILLABLE EXTRAS', String(usage.callsBillable || 0)]
  ];
  const ty = doc.y;
  tiles.forEach(([label, value], i) => { const x = 40 + i * 130; doc.rect(x, ty, 125, 54).fill(pale); text(label, x + 10, ty + 10, 110, 7, muted, 'left', true); text(value, x + 10, ty + 26, 110, 14, ink, 'left', true); });
  doc.y = ty + 66;
  if (usage.callsOpen) { text(`${usage.callsOpen} call${usage.callsOpen === 1 ? ' is' : 's are'} open and will count when resolved.`, 40, doc.y, 515, 8.5, muted); doc.y += 4; }
  if (usage.callsBillable) { text(`${usage.callsBillable} extra call${usage.callsBillable === 1 ? ' was' : 's were'} raised beyond the allowance and ${usage.callsBillable === 1 ? 'is' : 'are'} billable.`, 40, doc.y, 515, 8.5, muted); doc.y += 4; }

  section(doc, text, 'ATTENDED CALLS AND VISITS');
  const modeCell = t => t.type !== 'AMC_CALL' ? (TYPE[t.type] || t.type) : `${t.callMode === 'ONSITE' ? 'Onsite' : 'Remote'}${t.hoursSpent ? ` (${Number(t.hoursSpent)}h)` : ''}`;
  const rows = calls.filter(t => t.status !== 'CANCELLED').map(t => [t.ticketNumber, modeCell(t), t.title, date(t.createdAt), t.resolvedAt ? date(t.resolvedAt) : STATUS[t.status] || t.status, t.assignedTo?.name || '-', t.isBillable ? 'Billable' : '']);
  if (rows.length) table(doc, text, cols([72, 62, 142, 66, 66, 67, 40], ['Ticket', 'Type', 'Description', 'Raised', 'Resolved', 'Engineer', '']), rows);
  else { text('No calls or visits recorded yet.', 40, doc.y, 515, 9, muted); }
  frame(doc, text, 'AMC UTILISATION', { issuer, logo });
  doc.end();
  return done;
}

module.exports = { contractPdf, statementPdf };
