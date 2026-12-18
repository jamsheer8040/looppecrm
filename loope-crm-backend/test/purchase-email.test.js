const test = require('node:test');
const assert = require('node:assert/strict');
const email = require('../src/utils/purchaseEmail');
const input = { from: 'staff@example.test', fromName: 'Sales User', to: 'supplier@example.test', subject: 'Purchase Order PO-2026-00001', body: 'Please find the PO attached.\nRegards, Sales User', pdf: Buffer.from('%PDF-test'), number: 'PO-2026-00001' };
test('PO email is an unsent MIME draft with a PDF attachment and UTF-8 message', () => {
  const draft = email(input).toString();
  assert.match(draft, /X-Unsent: 1\r\n/); assert.match(draft, /From: .*<staff@example.test>/);
  assert.match(draft, /To: supplier@example.test/); assert.match(draft, /Content-Type: multipart\/mixed/);
  assert.match(draft, /filename="PO-2026-00001.pdf"/);
  assert.ok(draft.includes(input.pdf.toString('base64'))); assert.ok(draft.includes(Buffer.from(input.body).toString('base64').slice(0, 60)));
});
test('PO email rejects header injection, missing recipients and empty messages', () => {
  for (const change of [{ to: 'supplier@example.test\r\nBcc: other@example.test' }, { to: '' }, { from: 'bad\r\n' }, { subject: 'PO\nBcc: leak@example.test' }, { body: '' }]) assert.throws(() => email({ ...input, ...change }), { statusCode: 400 });
});
