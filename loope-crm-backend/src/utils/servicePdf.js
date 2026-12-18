// Service / job report for one engineer visit (A4), in the Looppe document style.
const PDFDocument = require('pdfkit');
const path = require('node:path');
const fsSync = require('node:fs');
const defaultIssuer = require('../../assets/purchase-issuer.json');
const DEFAULT_LOGO = path.resolve(__dirname, '../../assets/po-reference-logo.png');

const ink = '#1c2c35', muted = '#7b8a93', teal = '#087f89', pale = '#f2f4f6', headBg = '#d6e8f5', line = '#dde3e7';
const dt = v => v ? new Date(v).toLocaleString('en-GB', { timeZone: 'Asia/Dubai', day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '-';
const TYPE = { INSTALLATION: 'Installation', SUPPORT: 'Support / complaint', AMC_CALL: 'AMC call', PPM: 'Preventive maintenance', SITE_VISIT: 'Site visit', POC: 'POC' };
const spent = (a, b) => { if (!a || !b) return '-'; const m = Math.max(0, Math.round((new Date(b) - new Date(a)) / 60000)); return `${Math.floor(m / 60)}h ${m % 60}m`; };

function serviceReportPdf({ visit, ticket, issuer = defaultIssuer, logo = DEFAULT_LOGO, photoPath, signaturePath }) {
  const doc = new PDFDocument({ size: 'A4', margins: { top: 145, bottom: 105, left: 40, right: 40 }, bufferPages: true, info: { Title: `Service report ${ticket.ticketNumber}`, Author: issuer.name } });
  doc.registerFont('Body', path.resolve(__dirname, '../../assets/fonts/DejaVuSans.ttf'));
  const latin = v => /^[\x20-\x7E -ÿ–—‘’“”•€\n\r\t]*$/.test(v);
  const text = (value, x, y, w, size = 9, color = ink, align = 'left', bold = false) => {
    const str = String(value ?? '-');
    doc.font(latin(str) ? (bold ? 'Helvetica-Bold' : 'Helvetica') : 'Body');
    return doc.fontSize(size).fillColor(color).text(str, x, y, { width: w, align });
  };
  const done = new Promise((resolve, reject) => { const chunks = []; doc.on('data', c => chunks.push(c)); doc.on('error', reject); doc.on('end', () => resolve(Buffer.concat(chunks))); });
  doc.on('pageAdded', () => { doc.y = 145; });
  const bottom = 735;
  const section = title => { if (doc.y + 60 > bottom) doc.addPage(); doc.y += 10; text(title, 40, doc.y, 515, 8, muted, 'left', true); doc.y += 6; };

  // Customer and job details
  text('CUSTOMER / SITE', 40, 152, 270, 7.5, muted, 'left', true);
  let y = 168;
  [ticket.customer?.company || ticket.customer?.name, ticket.siteAddress, ticket.contactName ? `Contact: ${ticket.contactName}${ticket.contactPhone ? ` · ${ticket.contactPhone}` : ''}` : null]
    .filter(Boolean).forEach((v, i) => { text(v, 40, y, 280, i === 0 ? 11.5 : 9, ink, 'left', i === 0); y = doc.y + 3; });
  text('JOB DETAILS', 340, 152, 215, 7.5, muted, 'left', true);
  let my = 168;
  for (const [l, v] of [['Ticket', ticket.ticketNumber], ['Type', TYPE[ticket.type] || ticket.type], ['Engineer', `${visit.engineer?.name || '-'}${visit.engineer?.companyName ? ` (${visit.engineer.companyName})` : ''}`],
    ...(ticket.contract ? [['AMC contract', ticket.contract.contractNumber]] : []), ['Checked in', dt(visit.checkInAt)], ['Checked out', dt(visit.checkOutAt)], ['Time on site', spent(visit.checkInAt, visit.checkOutAt)]]) {
    text(l, 340, my, 90, 9, muted); text(v, 430, my, 125, 9, ink, 'right', true); my = Math.max(my + 16, doc.y + 4);
  }
  doc.y = Math.max(y, my) + 12;
  text(ticket.title, 40, doc.y, 515, 12, ink, 'left', true);
  const equipment = [ticket.contractAsset?.description || ticket.product?.name, ticket.contractAsset?.serialNumber || ticket.serialNumber].filter(Boolean).join(' · ');
  if (equipment) { doc.y += 2; text(`Equipment: ${equipment}`, 40, doc.y, 515, 9, muted); }

  section('REPORTED ISSUE');
  text(ticket.description || '-', 40, doc.y, 515, 9);
  section('WORK DONE');
  text(visit.workDone || '-', 40, doc.y, 515, 9);
  doc.y += 4;
  text(visit.outcome === 'RESOLVED' ? 'Outcome: issue resolved' : visit.outcome === 'FOLLOW_UP' ? 'Outcome: another visit needed' : 'Outcome: -', 40, doc.y, 515, 9, visit.outcome === 'RESOLVED' ? teal : ink, 'left', true);

  if (visit.parts?.length) {
    section('PARTS USED');
    const hy = doc.y; doc.rect(40, hy, 515, 22).fill(headBg);
    text('Part', 46, hy + 7, 360, 7.5, ink, 'left', true); text('Qty', 410, hy + 7, 60, 7.5, ink, 'right', true); text('Billing', 480, hy + 7, 70, 7.5, ink, 'left', true);
    doc.y = hy + 28;
    for (const p of visit.parts) {
      if (doc.y + 20 > bottom) doc.addPage();
      const ry = doc.y;
      text(p.description, 46, ry, 360, 8.5); text(Number(p.quantity).toString(), 410, ry, 60, 8.5, ink, 'right'); text(p.billable ? 'Billable' : 'Covered', 480, ry, 70, 8.5, p.billable ? ink : muted);
      doc.y = Math.max(doc.y, ry + 12) + 6;
      doc.moveTo(40, doc.y - 3).lineTo(555, doc.y - 3).strokeColor(line).lineWidth(0.6).stroke();
    }
  }

  // Photos (JPEG / PNG), up to six, two per row
  const photos = (visit.attachments || []).filter(a => { try { return fsSync.existsSync(photoPath(a.storedName)); } catch { return false; } });
  if (photos.length) {
    section('PHOTOS');
    photos.forEach((a, i) => {
      const col = i % 2;
      if (col === 0 && doc.y + 140 > bottom) doc.addPage();
      const py = doc.y, px = col ? 302 : 40;
      try { doc.image(photoPath(a.storedName), px, py, { fit: [250, 118], align: 'center', valign: 'center' }); } catch { /* unreadable image */ }
      text(`${a.kind === 'BEFORE' ? 'Before' : a.kind === 'AFTER' ? 'After' : 'Photo'} · ${a.fileName}`, px, py + 120, 250, 7.5, muted);
      if (col === 1 || i === photos.length - 1) doc.y = py + 134;
    });
  }

  // Customer sign-off
  if (doc.y + 120 > bottom) doc.addPage();
  const by = doc.y + 14;
  doc.rect(40, by, 515, 100).fill(pale);
  text('CUSTOMER SIGN-OFF', 54, by + 12, 300, 7.5, muted, 'left', true);
  text('I confirm the work described above was carried out.', 54, by + 28, 250, 8.5, muted);
  text('Name', 54, by + 52, 60, 8.5, muted); text(visit.signedByName || '', 110, by + 52, 180, 9, ink, 'left', true);
  text('Date', 54, by + 70, 60, 8.5, muted); text(visit.signedByName ? dt(visit.checkOutAt) : '', 110, by + 70, 180, 9);
  if (signaturePath) { try { doc.image(signaturePath, 330, by + 12, { fit: [210, 76], align: 'center', valign: 'center' }); } catch { /* missing signature */ } }
  else { doc.moveTo(330, by + 80).lineTo(540, by + 80).strokeColor('#cfd8dd').lineWidth(0.6).stroke(); text('Signature', 330, by + 84, 210, 7.5, muted, 'center'); }

  // Header and footer on every page
  const pages = doc.bufferedPageRange();
  for (let page = 0; page < pages.count; page++) {
    doc.switchToPage(page);
    doc.page.margins.bottom = 0;
    try { doc.image(logo, 40, 40, { fit: [120, 70] }); } catch { /* missing logo */ }
    text('SERVICE REPORT', 230, 34, 325, 22, ink, 'right', true);
    text(issuer.name, 250, 84, 305, 9.5, ink, 'right', true);
    text(issuer.address, 250, 97, 305, 8.5, muted, 'right');
    text([issuer.phone ? `Tel: ${issuer.phone}` : '', issuer.trn ? `TRN ${issuer.trn}` : ''].filter(Boolean).join('   |   ') || ' ', 235, 109, 320, 8.5, muted, 'right');
    doc.moveTo(40, 132).lineTo(555, 132).strokeColor(teal).lineWidth(1).stroke();
    doc.moveTo(40, 795).lineTo(555, 795).strokeColor('#d3dce0').lineWidth(0.6).stroke();
    doc.font('Helvetica').fontSize(8).fillColor(teal).text(issuer.website || '', 40, 804, { width: 120, lineBreak: false });
    doc.fillColor(muted).text(issuer.officeAddress || issuer.address || '', 160, 804, { width: 280, align: 'center', lineBreak: false });
    doc.text(`Page ${page + 1} of ${pages.count}`, 445, 804, { width: 110, align: 'right', lineBreak: false });
  }
  doc.end();
  return done;
}

module.exports = { serviceReportPdf };
