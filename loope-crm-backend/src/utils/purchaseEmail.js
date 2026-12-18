const { randomUUID } = require('node:crypto');
const { fail } = require('./leadLifecycle');
function address(value) {
  if (typeof value !== 'string' || value.length > 254 || !/^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(value)) fail('Enter a valid supplier email address');
  return value;
}
function header(value) {
  const chunks = []; let chunk = '';
  for (const char of String(value).replace(/[\r\n]/g, ' ')) {
    if (Buffer.byteLength(chunk + char, 'utf8') > 36 && chunk) { chunks.push(chunk); chunk = ''; }
    chunk += char;
  }
  if (chunk) chunks.push(chunk);
  return chunks.map(part => `=?UTF-8?B?${Buffer.from(part).toString('base64')}?=`).join('\r\n ');
}
const base64 = value => Buffer.from(value).toString('base64').match(/.{1,76}/g)?.join('\r\n') || '';
module.exports = function purchaseEmail({ from, fromName, to, subject, body, pdf, number }) {
  address(from); address(to);
  if (typeof subject !== 'string' || !subject.trim() || subject.length > 200 || /[\r\n]/.test(subject)) fail('Enter a subject up to 200 characters on one line');
  if (typeof body !== 'string' || !body.trim() || body.length > 10000) fail('Enter a message up to 10,000 characters');
  const boundary = `po_${randomUUID().replaceAll('-', '')}`, filename = number.replace(/[^A-Za-z0-9_-]/g, '_') + '.pdf';
  return Buffer.from([
    `From: ${header(fromName)} <${from}>`, `To: ${to}`, `Subject: ${header(subject.trim())}`,
    `Date: ${new Date().toUTCString()}`, 'X-Unsent: 1', 'MIME-Version: 1.0',
    `Content-Type: multipart/mixed; boundary="${boundary}"`, '',
    `--${boundary}`, 'Content-Type: text/plain; charset="UTF-8"', 'Content-Transfer-Encoding: base64', '', base64(body), '',
    `--${boundary}`, `Content-Type: application/pdf; name="${filename}"`, 'Content-Transfer-Encoding: base64', `Content-Disposition: attachment; filename="${filename}"`, '', base64(pdf), '', `--${boundary}--`, ''
  ].join('\r\n'), 'utf8');
};
