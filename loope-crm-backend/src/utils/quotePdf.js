// Customer-facing quotation PDF (A4), matching the approved Looppe quotation layout.
// Quote prices are VAT-exclusive; VAT is added at the configured rate (assets/purchase-issuer.json).
const PDFDocument = require('pdfkit');
const path = require('node:path');
const defaultIssuer = require('../../assets/purchase-issuer.json');
const DEFAULT_LOGO = path.resolve(__dirname, '../../assets/po-reference-logo.png');
const { amountInWords } = require('./purchasePdf');
const { afterDiscount, roundTo } = require('./quoteDiscount');
const { decimalsOf } = require('./quoteCurrency');

const date = value => value ? new Date(value).toLocaleDateString('en-GB', { timeZone: 'Asia/Dubai', day: '2-digit', month: 'short', year: 'numeric' }) : '-';
const longDateValue = value => value ? new Date(value).toLocaleDateString('en-GB', { timeZone: 'Asia/Dubai', day: 'numeric', month: 'long', year: 'numeric' }) : '-';
const amountIn = decimals => value => Number(value || 0).toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });

// One PDF line per quote item; group-priced sections keep each item on its own line with a shared group total across the rows.
// decimals: of the currency the customer sees (OMR has 3).
function quoteLines(quote, vatRate, decimals = 2) {
  const pick = (record, own, company) => Number((quote.currency ? record[own] : record[company]) || 0);
  const raw = [];
  const fromItem = item => ({ name: item.productName, sku: item.sku || item.product?.sku || '', description: item.description || '', quantity: Number(item.quantity) || 0, net: pick(item, 'currencyTotalPrice', 'totalPrice') });
  if (quote.mode === 'SECTIONED') {
    for (const section of quote.sections || []) {
      if (section.pricingMode === 'GROUP_PRICE') {
        const items = section.items || [];
        const groupNet = pick(section, 'currencyGroupPrice', 'groupPrice');
        if (items.length === 0) {
          raw.push({ name: section.title || 'Group item', sku: '', description: '', quantity: 1, net: groupNet, groupSpan: 1, isGroupPrice: true, section: section.title });
        } else {
          items.forEach((item, idx) => {
            raw.push({
              ...fromItem(item),
              net: idx === 0 ? groupNet : 0,
              groupSpan: idx === 0 ? items.length : 0,
              isGroupPrice: true,
              section: section.title
            });
          });
        }
      } else {
        (section.items || []).forEach(item => raw.push({ ...fromItem(item), groupSpan: 1, isGroupPrice: false, section: section.title }));
      }
    }
  } else {
    (quote.items || []).forEach(item => raw.push({ ...fromItem(item), groupSpan: 1, isGroupPrice: false }));
  }
  // Prices shown are after every discount: the item's own and the global one.
  return raw.map(entry => {
    const line = { ...entry, net: afterDiscount(entry.net, quote.globalDiscount, decimals) };
    const groupSpan = line.groupSpan !== undefined ? line.groupSpan : 1;
    const vat = groupSpan === 0 ? 0 : roundTo(line.net * vatRate / 100, decimals);
    // Unit price shown after any line discount, so Qty × Unit Price equals the line's net value.
    // For group-priced sections, unitPrice holds the fixed section group price on the first row.
    const unitPrice = groupSpan === 0
      ? 0
      : line.isGroupPrice
        ? line.net
        : (line.quantity ? line.net / line.quantity : line.net);
    return { ...line, unitPrice, vatRate, vat, total: roundTo(line.net + vat, decimals), groupSpan };
  });
}

// Group consecutive lines belonging to the same GROUP_PRICE block into one layout chunk.
function groupPdfChunks(lines) {
  const chunks = [];
  let i = 0;
  while (i < lines.length) {
    const span = Math.max(1, Number(lines[i].groupSpan) || 1);
    const items = [lines[i]];
    for (let k = 1; k < span && i + k < lines.length && lines[i + k].groupSpan === 0; k++) {
      items.push(lines[i + k]);
    }
    chunks.push({ startIndex: i, items, head: lines[i] });
    i += items.length;
  }
  return chunks;
}

// Render chunked item groups across pages without splitting small groups awkwardly.
function renderChunkedPdfRows(doc, bottom, header, lines, measureRow, renderSlice) {
  for (const chunk of groupPdfChunks(lines)) {
    const measured = chunk.items.map((line, idx) => ({ line, ...measureRow(line, chunk.startIndex + idx) }));
    const totalH = measured.reduce((s, r) => s + r.height, 0);
    if (doc.y + totalH <= bottom) {
      renderSlice(measured, chunk.startIndex, chunk.head, true);
      continue;
    }
    let offset = 0;
    let printedTotals = false;
    while (offset < measured.length) {
      if (doc.y + measured[offset].height > bottom) { doc.addPage(); header(); }
      const slice = [];
      let acc = 0;
      while (offset + slice.length < measured.length && doc.y + acc + measured[offset + slice.length].height <= bottom) {
        acc += measured[offset + slice.length].height;
        slice.push(measured[offset + slice.length]);
      }
      if (slice.length === 0) slice.push(measured[offset]);
      renderSlice(slice, chunk.startIndex + offset, chunk.head, !printedTotals);
      printedTotals = true;
      offset += slice.length;
    }
  }
}

// Everything the quotation shows, shared by the PDF and the on-screen view so they never disagree.
function quoteDocument(quote, { customer, currency = 'AED', paymentTerms, issuer = defaultIssuer } = {}) {
  const vatRate = Number(issuer.vatRate ?? 5);
  const decimals = decimalsOf(currency);
  const lines = quoteLines(quote, vatRate, decimals);
  const subtotal = roundTo(lines.reduce((s, l) => s + l.net, 0), decimals);
  const vatTotal = roundTo(lines.reduce((s, l) => s + l.vat, 0), decimals);
  const total = roundTo(subtotal + vatTotal, decimals);
  const tc = quote.termsConfig && typeof quote.termsConfig === 'object' ? quote.termsConfig : null;
  const commercialTerms = tc
    ? [
        tc.paymentTerms?.enabled && tc.paymentTerms.value ? ['Payment terms', tc.paymentTerms.value] : null,
        tc.deliveryMethod?.enabled && tc.deliveryMethod.value ? ['Delivery Method', tc.deliveryMethod.value] : null,
        tc.deliveryPeriod?.enabled && tc.deliveryPeriod.value ? ['Delivery Period', tc.deliveryPeriod.value] : null,
        tc.warranty?.enabled && tc.warranty.value ? ['Warranty', tc.warranty.value] : null
      ].filter(Boolean)
    : [];
  const activePaymentTerms = tc ? (tc.paymentTerms?.enabled ? tc.paymentTerms.value : null) : (paymentTerms || issuer.defaultPaymentTerms || null);
  const customTerms = String(issuer.quoteTerms || '').split('\n').map(t => t.trim()).filter(Boolean);
  const terms = [
    ...(customTerms.length ? customTerms : tc ? commercialTerms.map(([k, v]) => `${k}: ${v}`) : [
      `Payment terms: ${activePaymentTerms || 'as agreed'}.`,
      `All prices are in ${currency} and include ${vatRate}% VAT as shown.`,
      `All payments / cheques should be made in favour of ${issuer.name}.`
    ]),
    ...(quote.notes ? [String(quote.notes).trim()] : [])
  ];
  return {
    quoteNumber: quote.quoteNumber,
    createdAtLong: longDateValue(quote.createdAt),
    validUntilLong: longDateValue(quote.validUntil),
    notes: quote.notes ? String(quote.notes).trim() : null,
    signatoryName: quote.createdBy?.name || issuer.signatoryName || issuer.name,
    issuer: { name: issuer.name, address: issuer.address, officeAddress: issuer.officeAddress || issuer.address, phone: issuer.phone, trn: issuer.trn, website: issuer.website },
    customer: { ...customer, lines: [customer.name, customer.contact, customer.address, customer.phone ? `Tel: ${customer.phone}` : null, customer.email, customer.trn ? `TRN: ${customer.trn}` : null].filter(Boolean) },
    details: [['Quotation No', quote.quoteNumber], ['Quotation Date', date(quote.createdAt)], ['Valid Until', date(quote.validUntil)], ['Reference', quote.deal?.title || '-'], ['Payment Terms', activePaymentTerms || '-'], ['Currency', currency]],
    currency, decimals, vatRate, lines, subtotal, vatTotal, total,
    amountInWords: amountInWords(total.toFixed(decimals), currency, decimals),
    terms,
    commercialTerms,
    bank: [['Bank', issuer.bankName], ['Account Name', issuer.bankAccountName], ['Account No', issuer.bankAccountNumber], ['IBAN', issuer.bankIban], ['SWIFT', issuer.bankSwift]].filter(([, v]) => v)
  };
}

function quotePdf(quote, { customer, currency = 'AED', paymentTerms, issuer = defaultIssuer, logo = DEFAULT_LOGO } = {}) {
  const data = quoteDocument(quote, { customer, currency, paymentTerms, issuer });
  const amount = amountIn(data.decimals);
  const { vatRate, lines, subtotal, vatTotal, total } = data;

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margins: { top: 145, bottom: 105, left: 40, right: 40 }, bufferPages: true, info: { Title: `Quotation ${quote.quoteNumber}`, Author: issuer.name } });
    const chunks = []; doc.on('data', c => chunks.push(c)); doc.on('error', reject); doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.registerFont('Body', path.resolve(__dirname, '../../assets/fonts/DejaVuSans.ttf')).font('Body');
    const ink = '#1c2c35', muted = '#7b8a93', teal = '#087f89', pale = '#f2f4f6', headBg = '#d6e8f5', width = 515, right = 555, bottom = 735;
    // Helvetica matches the approved layout; text outside its character set falls back to DejaVu.
    const latin = value => /^[\x20-\x7E\u00A0-\u00FF\u2013\u2014\u2018\u2019\u201C\u201D\u2022\u20AC\n\r\t]*$/.test(value);
    const text = (value, x, y, w, size = 9, color = ink, align = 'left', bold = false) => {
      const str = String(value ?? '-');
      doc.font(latin(str) ? (bold ? 'Helvetica-Bold' : 'Helvetica') : 'Body');
      return doc.fontSize(size).fillColor(color).text(str, x, y, { width: w, align, lineBreak: true });
    };
    doc.on('pageAdded', () => { doc.y = 145; });

    // Quotation for (left) and details (right)
    text('QUOTATION FOR', 40, 152, 270, 7.5, muted, 'left', true);
    let leftY = 168;
    const customerLines = data.customer.lines;
    customerLines.forEach((value, i) => { text(value, 40, leftY, 280, i === 0 ? 11.5 : 9, ink, 'left', i === 0 || /^TRN:/.test(value)); leftY = doc.y + 3; });

    text('QUOTATION DETAILS', 340, 152, 215, 7.5, muted, 'left', true);
    let metaY = 168;
    const details = data.details;
    for (const [label, value] of details) {
      text(label, 340, metaY, 100, 9, muted); text(value, 440, metaY, 115, 9, ink, 'right', true); metaY = Math.max(metaY + 16, doc.y + 4);
    }
    doc.y = Math.max(leftY, metaY) + 18;

    // Item table
    const widths = [26, 215, 36, 66, 40, 60, 72]; let x = 40;
    const columns = widths.map((w, i) => { const col = { x, width: w, label: ['#', 'Description', 'Qty', 'Unit Price', 'VAT %', 'VAT Amt', 'Amount'][i] }; x += w; return col; });
    const header = () => { const y = doc.y; doc.rect(40, y, width, 26).fill(headBg); columns.forEach((c, i) => text(c.label, c.x + 6, y + 9, c.width - 12, 7.5, ink, i >= 2 ? 'right' : 'left', true)); doc.y = y + 34; };
    header();
    const measureStandardRow = (line) => {
      doc.font(latin(line.name) ? 'Helvetica-Bold' : 'Body').fontSize(9);
      const nameH = doc.heightOfString(line.name, { width: widths[1] - 12 });
      doc.font(latin(line.description) ? 'Helvetica' : 'Body').fontSize(7.5);
      const descH = line.description ? doc.heightOfString(line.description, { width: widths[1] - 12 }) + 3 : 0;
      return { nameH, height: Math.max(34, nameH + descH + 18) };
    };
    const renderStandardSlice = (slice, startIdx, headLine, showGroupTotals) => {
      const totalH = slice.reduce((s, r) => s + r.height, 0);
      const startY = doc.y;
      let ry = startY;
      slice.forEach((r, idx) => {
        text(startIdx + idx + 1, columns[0].x + 6, ry, columns[0].width - 12, 9);
        text(r.line.name, columns[1].x + 6, ry, columns[1].width - 12, 9, ink, 'left', true);
        if (r.line.description) text(r.line.description, columns[1].x + 6, ry + r.nameH + 3, columns[1].width - 12, 7.5, muted);
        text(r.line.quantity, columns[2].x + 6, ry, columns[2].width - 12, 9, ink, 'right');
        if (idx < slice.length - 1) {
          doc.moveTo(40, ry + r.height - 10).lineTo(columns[3].x, ry + r.height - 10).strokeColor('#dde3e7').lineWidth(0.7).stroke();
        }
        ry += r.height;
      });
      if (slice.length > 1) {
        doc.moveTo(columns[3].x, startY - 4).lineTo(columns[3].x, startY + totalH - 10).strokeColor('#dde3e7').lineWidth(0.7).stroke();
      }
      if (showGroupTotals) {
        const priceY = slice.length > 1 ? startY + Math.max(0, (totalH - 22) / 2) : startY;
        [amount(headLine.unitPrice), `${headLine.vatRate}`, amount(headLine.vat), amount(headLine.total)].forEach((value, i) => {
          text(value, columns[i + 3].x + 6, priceY, columns[i + 3].width - 12, 9, ink, 'right', i === 3);
        });
      }
      doc.moveTo(40, startY + totalH - 10).lineTo(right, startY + totalH - 10).strokeColor('#dde3e7').lineWidth(0.7).stroke();
      doc.y = startY + totalH;
    };
    renderChunkedPdfRows(doc, bottom, header, lines, measureStandardRow, renderStandardSlice);

    // Amount in words and totals
    const inWords = data.amountInWords;
    if (doc.y + 100 > bottom) doc.addPage();
    const sy = doc.y + 10;
    text('AMOUNT IN WORDS', 40, sy, 270, 7.5, muted, 'left', true); doc.font('Helvetica-Oblique').fontSize(9).fillColor(ink).text(inWords, 40, sy + 14, { width: 250 });
    text('Sub Total', 340, sy, 110, 9.5, muted); text(amount(subtotal), 450, sy, 105, 9.5, ink, 'right');
    text(`VAT ${vatRate}%`, 340, sy + 20, 110, 9.5, muted); text(amount(vatTotal), 450, sy + 20, 105, 9.5, ink, 'right');
    doc.moveTo(330, sy + 42).lineTo(right, sy + 42).strokeColor('#dde3e7').stroke();
    text(`TOTAL (${currency})`, 340, sy + 52, 120, 11.5, ink, 'left', true); text(amount(total), 440, sy + 50, 115, 13, ink, 'right', true);
    doc.y = sy + 86;

    // Terms (left) and customer acceptance (right)
    // Company terms (one per line) replace the built-in ones when set in Settings → Company.
    const terms = data.terms;
    doc.font('Helvetica').fontSize(8.5);
    const termsH = terms.reduce((h, t) => h + doc.heightOfString(t, { width: 195 }) + 6, 0);
    const boxH = Math.max(130, termsH + 45);
    if (doc.y + boxH > bottom) doc.addPage();
    const by = doc.y;
    doc.rect(40, by, 250, boxH).fill(pale);
    doc.rect(305, by, 250, boxH).fill(pale);
    text('TERMS & CONDITIONS', 56, by + 14, 220, 7.5, muted, 'left', true);
    let ty = by + 32;
    terms.forEach((t, i) => { text(`${i + 1}.`, 56, ty, 14, 8.5, teal, 'left', true); text(t, 72, ty, 205, 8.5, ink); ty = doc.y + 6; });
    text('CUSTOMER ACCEPTANCE', 321, by + 14, 220, 7.5, muted, 'left', true);
    ['Name', 'Signature', 'Date', 'Stamp'].forEach((label, i) => {
      const ly = by + 38 + i * 24; text(label, 321, ly, 70, 8.5, muted);
      doc.moveTo(385, ly + 10).lineTo(540, ly + 10).strokeColor('#cfd8dd').lineWidth(0.6).stroke();
    });

    // Bank details for payment, when filled in under Settings → Company.
    const bank = data.bank;
    if (bank.length) {
      const bankH = 30 + bank.length * 15;
      doc.y = Math.max(doc.y, by + boxH) + 12;
      if (doc.y + bankH > bottom) doc.addPage();
      const ky = doc.y;
      doc.rect(40, ky, 250, bankH).fill(pale);
      text('BANK DETAILS', 56, ky + 12, 300, 7.5, muted, 'left', true);
      bank.forEach(([label, value], i) => {
        const bx = 56, byy = ky + 28 + i * 15;
        text(label, bx, byy, 80, 8.5, muted); text(value, bx + 78, byy, 150, 8.5, ink, 'left', true);
      });
    }

    // Header and footer on every page
    const pages = doc.bufferedPageRange();
    for (let page = 0; page < pages.count; page++) {
      doc.switchToPage(page);
      doc.page.margins.bottom = 0;
      doc.image(logo, 40, 40, { fit: [120, 70] });
      text('QUOTATION', 280, 34, 275, 26, ink, 'right', true);
      text(issuer.name, 250, 84, 305, 9.5, ink, 'right', true); text(issuer.address, 250, 97, 305, 8.5, muted, 'right'); text([issuer.phone ? `Tel: ${issuer.phone}` : '', issuer.trn ? `TRN ${issuer.trn}` : ''].filter(Boolean).join('   |   ') || ' ', 235, 109, 320, 8.5, muted, 'right');
      doc.moveTo(40, 132).lineTo(right, 132).strokeColor(teal).lineWidth(1).stroke();
      doc.font('Helvetica-Oblique').fontSize(8).fillColor(muted).text('This is a computer generated quotation and does not require a signature.', 40, 765, { width, lineBreak: false });
      doc.font('Helvetica');
      doc.moveTo(40, 795).lineTo(right, 795).strokeColor('#d3dce0').lineWidth(0.6).stroke();
      doc.fontSize(8).fillColor(teal).text(issuer.website, 40, 804, { width: 120, lineBreak: false });
      doc.fillColor(muted).text(issuer.officeAddress || issuer.address, 160, 804, { width: 280, align: 'center', lineBreak: false });
      doc.text(`Page ${page + 1} of ${pages.count}`, 445, 804, { width: 110, align: 'right', lineBreak: false });
    }
    doc.end();
  });
}

function classicQuotePdf(quote, { customer, currency = 'AED', paymentTerms, issuer = defaultIssuer, logo = DEFAULT_LOGO } = {}) {
  const data = quoteDocument(quote, { customer, currency, paymentTerms, issuer });
  const amount = amountIn(data.decimals);
  const { vatRate, lines, subtotal, vatTotal, total } = data;

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margins: { top: 135, bottom: 85, left: 40, right: 40 }, bufferPages: true, info: { Title: `Quotation ${quote.quoteNumber}`, Author: issuer.name } });
    const chunks = []; doc.on('data', c => chunks.push(c)); doc.on('error', reject); doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.registerFont('Body', path.resolve(__dirname, '../../assets/fonts/DejaVuSans.ttf')).font('Body');

    const ink = '#1e293b', muted = '#64748b', border = '#cbd5e1', navy = '#1e293b', tint = '#f8fafc', width = 515, right = 555, bottom = 745;
    const latin = value => /^[\x20-\x7E\u00A0-\u00FF\u2013\u2014\u2018\u2019\u201C\u201D\u2022\u20AC\n\r\t]*$/.test(value);
    const text = (value, x, y, w, size = 9, color = ink, align = 'left', bold = false) => {
      const str = String(value ?? '-');
      doc.font(latin(str) ? (bold ? 'Helvetica-Bold' : 'Helvetica') : 'Body');
      return doc.fontSize(size).fillColor(color).text(str, x, y, { width: w, align, lineBreak: true });
    };
    doc.on('pageAdded', () => { doc.y = 135; });

    // Bordered Quotation To (left) & Details (right) boxes
    const topY = 142;
    let leftY = topY + 24;
    data.customer.lines.forEach((value, i) => {
      text(value, 50, leftY, 240, i === 0 ? 10.5 : 8.5, ink, 'left', i === 0 || /^TRN:/.test(value));
      leftY = doc.y + 2;
    });
    let metaY = topY + 24;
    for (const [label, value] of data.details) {
      text(label, 315, metaY, 95, 8.5, muted);
      text(value, 410, metaY, 135, 8.5, ink, 'right', true);
      metaY = Math.max(metaY + 15, doc.y + 3);
    }
    const infoH = Math.max(leftY - topY, metaY - topY) + 8;
    doc.rect(40, topY, 260, infoH).strokeColor(border).lineWidth(0.8).stroke();
    doc.rect(305, topY, 250, infoH).strokeColor(border).lineWidth(0.8).stroke();
    doc.rect(40, topY, 260, 18).fillAndStroke(tint, border);
    doc.rect(305, topY, 250, 18).fillAndStroke(tint, border);
    text('QUOTATION TO', 50, topY + 5, 240, 7.5, ink, 'left', true);
    text('QUOTATION DETAILS', 315, topY + 5, 230, 7.5, ink, 'left', true);
    doc.y = topY + infoH + 14;

    // Classic bordered table
    const widths = [26, 215, 36, 66, 40, 60, 72];
    let x = 40;
    const columns = widths.map((w, i) => { const col = { x, width: w, label: ['#', 'Description', 'Qty', 'Unit Price', 'VAT %', 'VAT Amt', 'Amount'][i] }; x += w; return col; });
    const header = () => {
      const y = doc.y;
      doc.rect(40, y, width, 24).fill(navy);
      columns.forEach((c, i) => text(c.label, c.x + 5, y + 8, c.width - 10, 7.5, '#ffffff', i >= 2 ? 'right' : 'left', true));
      doc.y = y + 24;
    };
    header();
    const measureClassicRow = (line) => {
      doc.font(latin(line.name) ? 'Helvetica-Bold' : 'Body').fontSize(8.5);
      const nameH = doc.heightOfString(line.name, { width: widths[1] - 10 });
      doc.font(latin(line.description) ? 'Helvetica' : 'Body').fontSize(7.5);
      const descH = line.description ? doc.heightOfString(line.description, { width: widths[1] - 10 }) + 2 : 0;
      return { nameH, height: Math.max(26, nameH + descH + 12) };
    };
    const renderClassicSlice = (slice, startIdx, headLine, showGroupTotals) => {
      const totalH = slice.reduce((s, r) => s + r.height, 0);
      const startY = doc.y;
      let ry = startY;
      slice.forEach((r, idx) => {
        if ((startIdx + idx) % 2 === 1) {
          doc.rect(40, ry, slice.length > 1 ? columns[3].x - 40 : width, r.height).fill(tint);
        }
        if (idx < slice.length - 1) {
          doc.moveTo(40, ry + r.height).lineTo(columns[3].x, ry + r.height).strokeColor(border).lineWidth(0.5).stroke();
        }
        ry += r.height;
      });
      doc.rect(40, startY, width, totalH).strokeColor(border).lineWidth(0.6).stroke();
      columns.slice(1).forEach(c => doc.moveTo(c.x, startY).lineTo(c.x, startY + totalH).strokeColor(border).lineWidth(0.5).stroke());
      ry = startY;
      slice.forEach((r, idx) => {
        text(startIdx + idx + 1, columns[0].x + 5, ry + 6, columns[0].width - 10, 8.5, ink, 'left');
        text(r.line.name, columns[1].x + 5, ry + 6, columns[1].width - 10, 8.5, ink, 'left', true);
        if (r.line.description) text(r.line.description, columns[1].x + 5, ry + 6 + r.nameH + 2, columns[1].width - 10, 7.5, muted);
        text(r.line.quantity, columns[2].x + 5, ry + 6, columns[2].width - 10, 8.5, ink, 'right');
        ry += r.height;
      });
      if (showGroupTotals) {
        const priceY = slice.length > 1 ? startY + Math.max(6, (totalH - 10) / 2) : startY + 6;
        [amount(headLine.unitPrice), `${headLine.vatRate}`, amount(headLine.vat), amount(headLine.total)].forEach((value, i) => {
          text(value, columns[i + 3].x + 5, priceY, columns[i + 3].width - 10, 8.5, ink, 'right', i === 3);
        });
      }
      doc.y = startY + totalH;
    };
    renderChunkedPdfRows(doc, bottom, header, lines, measureClassicRow, renderClassicSlice);

    // Totals & Amount in words
    if (doc.y + 92 > bottom) doc.addPage();
    const sy = doc.y + 10;
    doc.rect(40, sy, 285, 68).strokeColor(border).lineWidth(0.8).stroke();
    text('AMOUNT IN WORDS', 50, sy + 8, 265, 7.5, muted, 'left', true);
    doc.font('Helvetica-Oblique').fontSize(8.5).fillColor(ink).text(data.amountInWords, 50, sy + 22, { width: 265 });

    doc.rect(335, sy, 220, 68).strokeColor(border).lineWidth(0.8).stroke();
    text('Sub Total', 345, sy + 8, 100, 9, muted); text(amount(subtotal), 445, sy + 8, 100, 9, ink, 'right');
    text(`VAT (${vatRate}%)`, 345, sy + 24, 100, 9, muted); text(amount(vatTotal), 445, sy + 24, 100, 9, ink, 'right');
    doc.rect(335, sy + 42, 220, 26).fill(navy);
    text(`TOTAL (${currency})`, 345, sy + 49, 105, 10, '#ffffff', 'left', true); text(amount(total), 445, sy + 48, 100, 11, '#ffffff', 'right', true);
    doc.y = sy + 80;

    // Terms & Customer Acceptance
    doc.font('Helvetica').fontSize(8);
    const termsH = data.terms.reduce((h, t) => h + doc.heightOfString(t, { width: 235 }) + 5, 0);
    const boxH = Math.max(115, termsH + 38);
    if (doc.y + boxH > bottom) doc.addPage();
    const by = doc.y;
    doc.rect(40, by, 260, boxH).strokeColor(border).lineWidth(0.8).stroke();
    doc.rect(305, by, 250, boxH).strokeColor(border).lineWidth(0.8).stroke();
    doc.rect(40, by, 260, 18).fillAndStroke(tint, border);
    doc.rect(305, by, 250, 18).fillAndStroke(tint, border);
    text('TERMS & CONDITIONS', 50, by + 5, 240, 7.5, ink, 'left', true);
    text('CUSTOMER ACCEPTANCE', 315, by + 5, 230, 7.5, ink, 'left', true);
    let ty = by + 26;
    data.terms.forEach((t, i) => { text(`${i + 1}. ${t}`, 50, ty, 240, 8, ink); ty = doc.y + 4; });
    ['Name', 'Signature', 'Date', 'Company Stamp'].forEach((label, i) => {
      const ly = by + 32 + i * 21;
      text(label, 315, ly, 80, 8, muted);
      doc.moveTo(395, ly + 9).lineTo(542, ly + 9).strokeColor(border).lineWidth(0.6).stroke();
    });

    if (data.bank.length) {
      const bankH = 26 + data.bank.length * 14;
      doc.y = Math.max(doc.y, by + boxH) + 10;
      if (doc.y + bankH > bottom) doc.addPage();
      const ky = doc.y;
      doc.rect(40, ky, 260, bankH).strokeColor(border).lineWidth(0.8).stroke();
      doc.rect(40, ky, 260, 18).fillAndStroke(tint, border);
      text('BANK DETAILS', 50, ky + 5, 240, 7.5, ink, 'left', true);
      data.bank.forEach(([label, value], i) => {
        const bx = 50, byy = ky + 24 + i * 14;
        text(label, bx, byy, 80, 8, muted); text(value, bx + 80, byy, 160, 8, ink, 'left', true);
      });
    }

    // Formal Classic Header & Footer on every page
    const pages = doc.bufferedPageRange();
    for (let page = 0; page < pages.count; page++) {
      doc.switchToPage(page);
      doc.page.margins.bottom = 0;
      text(issuer.name, 40, 34, 185, 11, ink, 'left', true);
      text(issuer.address, 40, 49, 185, 8, muted);
      text([issuer.phone ? `Tel: ${issuer.phone}` : '', issuer.trn ? `TRN: ${issuer.trn}` : ''].filter(Boolean).join(' · ') || ' ', 40, 61, 185, 8, muted);
      text('QUOTATION', 225, 82, 145, 18, navy, 'center', true);
      doc.image(logo, 445, 34, { fit: [110, 62], align: 'right', valign: 'top' });
      doc.moveTo(40, 108).lineTo(right, 108).strokeColor(navy).lineWidth(1.5).stroke();
      doc.moveTo(40, 111).lineTo(right, 111).strokeColor(border).lineWidth(0.6).stroke();
      doc.moveTo(40, 788).lineTo(right, 788).strokeColor(border).lineWidth(0.6).stroke();
      doc.fontSize(7.5).fillColor(muted).text(issuer.website || '', 40, 796, { width: 130, lineBreak: false });
      doc.text(issuer.officeAddress || issuer.address || '', 170, 796, { width: 270, align: 'center', lineBreak: false });
      doc.text(`Page ${page + 1} of ${pages.count}`, 445, 796, { width: 110, align: 'right', lineBreak: false });
    }
    doc.end();
  });
}

function regularQuotePdf(quote, { customer, currency = 'AED', paymentTerms, issuer = defaultIssuer, logo = DEFAULT_LOGO } = {}) {
  const data = quoteDocument(quote, { customer, currency, paymentTerms, issuer });
  const amount = amountIn(data.decimals);
  const { vatRate, lines, subtotal, vatTotal, total } = data;
  const longDate = value => value ? new Date(value).toLocaleDateString('en-GB', { timeZone: 'Asia/Dubai', day: 'numeric', month: 'long', year: 'numeric' }) : '-';

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margins: { top: 115, bottom: 75, left: 45, right: 45 }, bufferPages: true, info: { Title: `Quotation ${quote.quoteNumber}`, Author: issuer.name } });
    const chunks = []; doc.on('data', c => chunks.push(c)); doc.on('error', reject); doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.registerFont('Body', path.resolve(__dirname, '../../assets/fonts/DejaVuSans.ttf')).font('Body');

    const ink = '#111827', muted = '#4b5563', border = '#374151', tealHead = '#35b4c2', width = 505, left = 45, right = 550, bottom = 755;
    const latin = value => /^[\x20-\x7E\u00A0-\u00FF\u2013\u2014\u2018\u2019\u201C\u201D\u2022\u20AC\n\r\t]*$/.test(value);
    const text = (value, x, y, w, size = 9.5, color = ink, align = 'left', style = 'regular') => {
      const str = String(value ?? '-');
      const fontName = !latin(str)
        ? 'Body'
        : style === 'bold'
          ? 'Times-Bold'
          : style === 'italic'
            ? 'Times-Italic'
            : style === 'bolditalic'
              ? 'Times-BoldItalic'
              : 'Times-Roman';
      return doc.font(fontName).fontSize(size).fillColor(color).text(str, x, y, { width: w, align, lineBreak: true });
    };
    doc.on('pageAdded', () => { doc.y = 115; });

    // Centered QUOTATION title
    text('QUOTATION', left, 108, width, 14, ink, 'center', 'regular');

    // Two-column bordered customer + issuer/quote box
    const boxTop = 132;
    const leftW = 215, rightW = width - leftW;
    let ly = boxTop + 6;
    const custLines = [data.customer.name, data.customer.address].filter(Boolean);
    custLines.forEach((val, i) => { text(val, left + 6, ly, leftW - 12, 9.5, ink, 'left', i === 0 ? 'bold' : 'regular'); ly = doc.y + 2; });
    if (data.customer.contact && !custLines.includes(data.customer.contact)) {
      text(data.customer.contact, left + 6, ly, leftW - 12, 9, ink); ly = doc.y + 2;
    }

    let ry = boxTop + 6;
    text(issuer.name, left + leftW + 6, ry, rightW - 12, 9.5, ink, 'left', 'bold'); ry = doc.y + 2;
    text(`Quotation No: ${quote.quoteNumber}`, left + leftW + 6, ry, rightW - 12, 9.5, ink); ry = doc.y + 2;
    text(`Date: ${longDate(quote.createdAt)}`, left + leftW + 6, ry, rightW - 12, 9.5, ink); ry = doc.y + 2;

    const infoH = Math.max(ly - boxTop, ry - boxTop, 42) + 4;
    doc.rect(left, boxTop, leftW, infoH).strokeColor(border).lineWidth(0.7).stroke();
    doc.rect(left + leftW, boxTop, rightW, infoH).strokeColor(border).lineWidth(0.7).stroke();
    doc.y = boxTop + infoH + 6;

    // Salutation & opening sentence
    text('Dear Sir,', left, doc.y, width, 9.5, ink);
    doc.y += 6;
    text('At the outset, we thank you very much for the opportunity provided to us to participate in your requirements.', left, doc.y, width, 9.5, ink, 'left', 'regular');
    doc.y += 10;

    // Teal-header bordered 4-column table (SKU | Description | Qty | Total <currency>)
    const widths = [95, 290, 40, 80];
    let cx = left;
    const cols = widths.map((w, i) => { const c = { x: cx, w, label: ['SKU', 'Description', 'Qty', `Total ${currency}`][i] }; cx += w; return c; });
    const drawCols = (y, h) => {
      doc.rect(left, y, width, h).strokeColor(border).lineWidth(0.7).stroke();
      cols.slice(1).forEach(c => doc.moveTo(c.x, y).lineTo(c.x, y + h).strokeColor(border).lineWidth(0.7).stroke());
    };
    const header = () => {
      const y = doc.y;
      doc.rect(left, y, width, 20).fillAndStroke(tealHead, border);
      cols.slice(1).forEach(c => doc.moveTo(c.x, y).lineTo(c.x, y + 20).strokeColor(border).lineWidth(0.7).stroke());
      text(cols[0].label, cols[0].x + 4, y + 5, cols[0].w - 8, 9.5, ink, 'center', 'bold');
      text(cols[1].label, cols[1].x + 4, y + 5, cols[1].w - 8, 9.5, ink, 'center', 'bold');
      text(cols[2].label, cols[2].x + 4, y + 5, cols[2].w - 8, 9.5, ink, 'center', 'bold');
      text(cols[3].label, cols[3].x + 4, y + 5, cols[3].w - 8, 9.5, ink, 'right', 'bold');
      doc.y = y + 20;
    };
    header();

    const measureRegularRow = (line, index) => {
      const skuText = line.sku || (line.description ? line.name : String(index + 1));
      const descText = line.sku ? [line.name, line.description].filter(Boolean).join('\n') : (line.description || line.name);
      doc.font(latin(descText) ? 'Times-Roman' : 'Body').fontSize(9);
      const descH = doc.heightOfString(descText, { width: cols[1].w - 10 });
      doc.font(latin(skuText) ? 'Times-Roman' : 'Body').fontSize(9);
      const skuH = doc.heightOfString(skuText, { width: cols[0].w - 10 });
      return { skuText, descText, height: Math.max(20, Math.max(descH, skuH) + 10) };
    };
    const renderRegularSlice = (slice, _startIdx, headLine, showGroupTotal) => {
      const totalH = slice.reduce((s, r) => s + r.height, 0);
      const startY = doc.y;
      drawCols(startY, totalH);
      let ry = startY;
      slice.forEach((r, idx) => {
        text(r.skuText, cols[0].x + 5, ry + 5, cols[0].w - 10, 9, ink, 'left');
        text(r.descText, cols[1].x + 5, ry + 5, cols[1].w - 10, 9, ink, 'left');
        text(r.line.quantity, cols[2].x + 4, ry + 5, cols[2].w - 8, 9, ink, 'center');
        if (idx < slice.length - 1) {
          doc.moveTo(left, ry + r.height).lineTo(cols[3].x, ry + r.height).strokeColor(border).lineWidth(0.7).stroke();
        }
        ry += r.height;
      });
      if (showGroupTotal) {
        const totalY = slice.length > 1 ? startY + Math.max(5, (totalH - 10) / 2) : startY + 5;
        text(amount(headLine.net), cols[3].x + 5, totalY, cols[3].w - 10, 9, ink, 'right', 'bold');
      }
      doc.y = startY + totalH;
    };
    renderChunkedPdfRows(doc, bottom, header, lines, measureRegularRow, renderRegularSlice);

    // Summary rows integrated into the bordered table
    const summaryRows = [
      ['Total', amount(subtotal)],
      [`Vat ${vatRate}%`, amount(vatTotal)],
      ['Grand Total', amount(total)]
    ];
    const labelSpanW = widths[0] + widths[1] + widths[2];
    for (const [label, val] of summaryRows) {
      if (doc.y + 18 > bottom) doc.addPage();
      const y = doc.y;
      doc.rect(left, y, labelSpanW, 18).strokeColor(border).lineWidth(0.7).stroke();
      doc.rect(cols[3].x, y, cols[3].w, 18).strokeColor(border).lineWidth(0.7).stroke();
      text(label, left + 6, y + 4, labelSpanW - 12, 9.5, ink, 'right', 'bold');
      text(val, cols[3].x + 5, y + 4, cols[3].w - 10, 9.5, ink, 'right', 'bold');
      doc.y = y + 18;
    }

    // Closing, Cancellation Policy, Terms and Sign-off
    if (doc.y + 185 > bottom) doc.addPage();
    doc.y += 16;
    text('Thanking you and looking forward to your valuable order', left, doc.y, width, 9.5, ink);
    doc.y += 12;

    const cpY = doc.y;
    doc.font('Times-Roman').fontSize(9.5).fillColor(ink).text('Cancellation Policy:', left, cpY, { underline: true, continued: true })
      .text(` ${issuer.name} has a strict \u201cNO CANCELLATION/REFUND\u201d policy once the order is placed or payment is received`, { underline: false });
    doc.y += 12;

    const termPairs = [
      ...(data.customer.address ? [['Delivered Point', data.customer.address]] : []),
      ...data.commercialTerms,
      ...(quote.validUntil ? [['Validity of quote', longDate(quote.validUntil)]] : [])
    ];
    if (termPairs.length) {
      doc.font('Times-Bold').fontSize(10.5).fillColor(ink).text('Terms and conditions:', left, doc.y, { underline: true });
      doc.y += 4;
      for (const [k, v] of termPairs) {
        const ty = doc.y;
        text(k, left, ty, 105, 9.5, ink);
        text(`: ${v}`, left + 105, ty, width - 105, 9.5, ink);
        doc.y = ty + 14;
      }
    }
    if (quote.notes) {
      doc.y += 2;
      text(String(quote.notes).trim(), left, doc.y, width, 9, muted);
      doc.y += 6;
    }

    doc.y += 14;
    text(`For ${issuer.name}`, left, doc.y, 260, 9.5, ink, 'left', 'bolditalic');
    doc.y += 14;
    const repName = quote.createdBy?.name || issuer.signatoryName || issuer.name;
    text(repName, left, doc.y, 260, 9.5, ink, 'left', 'bold');
    const repPhone = issuer.phone || '';
    if (repPhone) {
      doc.y += 2;
      text(repPhone, left, doc.y, 260, 9.5, ink, 'left', 'bold');
    }

    // Header logo & footer on every page
    const pages = doc.bufferedPageRange();
    for (let page = 0; page < pages.count; page++) {
      doc.switchToPage(page);
      doc.page.margins.bottom = 0;
      doc.image(logo, left, 28, { fit: [130, 68] });
      doc.moveTo(left, 782).lineTo(right, 782).strokeColor('#cbd5e1').lineWidth(0.6).stroke();
      doc.font('Times-Roman').fontSize(7.5).fillColor(muted)
        .text(issuer.phone || '', left, 790, { width: 140, lineBreak: false })
        .text(issuer.website || '', left + 140, 790, { width: 165, align: 'center', lineBreak: false })
        .text(issuer.officeAddress || issuer.address || '', left + 305, 790, { width: 200, align: 'right', lineBreak: false });
    }
    doc.end();
  });
}

// Available templates. Add new layouts here and in src/services/documentTemplates.service.js.
const TEMPLATES = { standard: quotePdf, classic: classicQuotePdf, regular: regularQuotePdf };

module.exports = { quotePdf, classicQuotePdf, regularQuotePdf, quoteLines, quoteDocument, TEMPLATES };
