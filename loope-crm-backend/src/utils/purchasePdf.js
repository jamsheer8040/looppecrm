const PDFDocument = require('pdfkit');
const path = require('node:path');
const defaultIssuer = require('../../assets/purchase-issuer.json');
const DEFAULT_LOGO = path.resolve(__dirname, '../../assets/po-reference-logo.png');
const date = value => new Date(value).toLocaleDateString('en-GB', { timeZone: 'Asia/Dubai' }).replaceAll('/', '-');
const { decimalsOf } = require('./quoteCurrency');
const ones = ['zero','one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve','thirteen','fourteen','fifteen','sixteen','seventeen','eighteen','nineteen'];
const tens = ['', '', 'twenty','thirty','forty','fifty','sixty','seventy','eighty','ninety'];
function words(n) {
  if (n < 20) return ones[n];
  if (n < 100) return tens[Math.floor(n / 10)] + (n % 10 ? ' ' + ones[n % 10] : '');
  if (n < 1000) return ones[Math.floor(n / 100)] + ' hundred' + (n % 100 ? ' ' + words(n % 100) : '');
  for (const [scale, name] of [[1e12, 'trillion'], [1e9, 'billion'], [1e6, 'million'], [1000, 'thousand']]) if (n >= scale) return words(Math.floor(n / scale)) + ' ' + name + (n % scale ? ' ' + words(n % scale) : '');
}
function amountInWords(value, currency, decimals = 2) {
  const [whole, fraction = ''] = String(value).split('.');
  const units = words(Number(whole)), minor = Number(fraction.padEnd(decimals, '0').slice(0, decimals));
  const result = currency === 'AED' ? `${units} dirhams${minor ? ' and ' + words(minor) + ' fils' : ''} only` : `${units} ${currency}${minor ? ' and ' + minor + '/' + 10 ** decimals : ''} only`;
  return result[0].toUpperCase() + result.slice(1);
}
module.exports = function purchasePdf(order, branch, { issuer = defaultIssuer, logo = DEFAULT_LOGO } = {}) {
  const decimals = decimalsOf(order.currency);
  const amount = value => Number(value).toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margins: { top: 145, bottom: 105, left: 40, right: 40 }, bufferPages: true, info: { Title: `Purchase Order ${order.number}`, Author: issuer.name } });
    const chunks = []; doc.on('data', chunk => chunks.push(chunk)); doc.on('error', reject); doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.registerFont('Body', path.resolve(__dirname, '../../assets/fonts/DejaVuSans.ttf')).font('Body');
    const ink = '#1c2c35', muted = '#687780', teal = '#087f89', pale = '#f2f4f6', width = 515, right = 555, bottom = 735;
    const text = (value, x, y, w, size = 9, color = ink, align = 'left') => doc.fontSize(size).fillColor(color).text(String(value || '-'), x, y, { width: w, align, lineBreak: true });
    const newPage = () => { doc.addPage(); doc.y = 145; };
    doc.on('pageAdded', () => { doc.y = 145; });
    let supplier; try { supplier = JSON.parse(order.supplierSnapshot); } catch { supplier = order.supplier; }
    text('TO', 40, 150, 270, 8, muted);
    let leftY = 168;
    for (const [index, value] of [supplier.name, supplier.contactName, supplier.address, supplier.email, supplier.phone].filter(Boolean).entries()) {
      text(value, 40, leftY, 275, index === 0 ? 10 : 8.5); leftY = doc.y + 4;
    }
    const metadataY = doc.bufferedPageRange().count > 1 ? leftY + 12 : 150;
    text('PURCHASE ORDER DETAILS', 350, metadataY, 205, 8, muted);
    let metaY = metadataY + 20;
    for (const [label, value] of [['PO No', order.number], ['PO Date', date(order.createdAt)], ['Quote Ref', order.quoteRef || '-'], ['Expected Delivery', date(order.expectedDate)], ['Currency', order.currency], ['Status', order.status.replaceAll('_', ' ')], ...(order.salesOrder ? [['Sales Order', order.salesOrder.orderNumber]] : [])]) {
      text(label, 340, metaY, 95, 8, muted); text(value, 435, metaY, 120, 8, ink, 'right'); metaY = Math.max(metaY + 16, doc.y + 5);
    }
    doc.y = Math.max(leftY, metaY, 277) + 15;
    const widths = [24, 208, 34, 64, 42, 65, 78]; let x = 40;
    const columns = widths.map((w, i) => { const col = { x, width: w, label: ['#', 'Description', 'Qty', 'Unit Cost', 'VAT %', 'VAT Amt', 'Amount'][i] }; x += w; return col; });
    const header = () => { const y = doc.y; doc.rect(40, y, width, 25).fill(ink); columns.forEach((col, i) => text(col.label, col.x + 5, y + 8, col.width - 10, 7.5, '#ffffff', i >= 2 ? 'right' : 'left')); doc.y = y + 34; };
    if (doc.y > bottom - 60) newPage(); header();
    order.items.forEach((item, index) => {
      doc.fontSize(8.5); const height = Math.max(43, doc.heightOfString(item.name, { width: 198 }) + 20);
      if (doc.y + height > bottom) { newPage(); header(); }
      const y = doc.y;
      [index + 1, item.name, item.quantity, amount(item.unitCost), Number(item.taxRate).toFixed(2), amount(item.taxTotal), amount(item.total)].forEach((value, i) => text(value, columns[i].x + 5, y, columns[i].width - 10, i === 1 ? 8.5 : 8, ink, i >= 2 ? 'right' : 'left'));
      doc.moveTo(40, y + height - 9).lineTo(right, y + height - 9).strokeColor('#d9dfe3').stroke(); doc.y = y + height;
    });
    const inWords = amountInWords(order.total, order.currency, decimals);
    doc.fontSize(9); const summaryHeight = Math.max(94, doc.heightOfString(inWords, { width: 260 }) + 30);
    if (doc.y + summaryHeight > bottom) newPage();
    const summaryY = doc.y + 12;
    text('AMOUNT IN WORDS', 40, summaryY, 265, 8, muted); text(inWords, 40, summaryY + 17, 260, 9);
    text('Sub Total', 340, summaryY, 100, 9, muted); text(amount(order.subtotal), 450, summaryY, 105, 9, ink, 'right');
    text('VAT', 340, summaryY + 20, 100, 9, muted); text(amount(order.taxTotal), 450, summaryY + 20, 105, 9, ink, 'right');
    doc.rect(330, summaryY + 39, 225, 29).fill(ink); text(`TOTAL (${order.currency})`, 340, summaryY + 48, 100, 10, '#ffffff'); text(amount(order.total), 445, summaryY + 48, 100, 10, '#ffffff', 'right');
    doc.y = summaryY + summaryHeight;
    if (order.notes) {
      let lines = [];
      for (const paragraph of String(order.notes).split('\n')) { let line = ''; for (const word of paragraph.split(' ')) { const candidate = line ? line + ' ' + word : word; if (doc.fontSize(8.5).widthOfString(candidate) > 465 && line) { lines.push(line); line = word; } else line = candidate; } lines.push(line); }
      while (lines.length) { if (doc.y > bottom - 62) newPage(); const count = Math.max(1, Math.min(lines.length, Math.floor((bottom - doc.y - 42) / 13))); const section = lines.splice(0, count).join('\n'), y = doc.y;
        const height = count * 13 + 35; doc.rect(40, y, width, height).fill(pale); doc.rect(40, y, 3, height).fill(teal); text('NOTES / DELIVERY INSTRUCTIONS', 55, y + 10, 480, 8, muted); text(section, 55, y + 27, 480, 8.5); doc.y = y + height + 12;
      }
    }
    const pages = doc.bufferedPageRange();
    for (let page = 0; page < pages.count; page++) {
      doc.switchToPage(page);
      doc.page.margins.bottom = 0;
      doc.image(logo, 40, 40, { fit: [110, 70] });
      text('PURCHASE ORDER', 280, 31, 275, 22, ink, 'right');
      text(issuer.name, 250, 83, 305, 9, ink, 'right'); text(issuer.address, 250, 96, 305, 8, muted, 'right'); text(`Tel: ${issuer.phone}   |   TRN ${issuer.trn}`, 235, 108, 320, 8, muted, 'right');
      doc.moveTo(40, 130).lineTo(right, 130).strokeColor(teal).stroke();
      // Explicit lineBreak:false keeps footer text outside the automatic body flow.
      doc.fontSize(8).fillColor(muted).text('This is a computer generated purchase order.', 40, 765, { width, lineBreak: false });
      doc.moveTo(40, 797).lineTo(right, 797).strokeColor('#d3dce0').stroke();
      doc.fontSize(8).fillColor(teal).text(issuer.website, 40, 805, { width: 300, lineBreak: false }); doc.fillColor(muted).text(`Page ${page + 1} of ${pages.count}`, 430, 805, { width: 125, align: 'right', lineBreak: false });
    }
    doc.end();
  });
};

module.exports.amountInWords = amountInWords;
