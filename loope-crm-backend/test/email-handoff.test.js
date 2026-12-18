const test = require('node:test');
const assert = require('node:assert/strict');
const handoff = require('../src/utils/emailHandoff');
test('helper capabilities expire, are single-use and contain no credentials', () => {
  const now = Date.now(), payload = { from: 'staff@example.test', pdfBase64: 'cGRm' };
  const issued = handoff.issue('user-one', payload, now);
  assert.match(issued.launchUrl, /^loope-po-email:\/\/open\/[a-f0-9]{64}$/);
  const token = issued.launchUrl.split('/').pop();
  assert.equal(handoff.redeem(token, now + 1), payload);
  assert.throws(() => handoff.redeem(token, now + 2), { statusCode: 410 });
  const expired = handoff.issue('user-one', payload, now).launchUrl.split('/').pop();
  assert.throws(() => handoff.redeem(expired, now + 120001), { statusCode: 410 });
  assert.throws(() => handoff.redeem('bad-token'), { statusCode: 404 });
});
test('old handoffs are evicted when a user opens too many drafts', () => {
  const urls = Array.from({ length: 6 }, () => handoff.issue('user-two', {}).launchUrl);
  assert.throws(() => handoff.redeem(urls[0].split('/').pop()), { statusCode: 410 });
  assert.deepEqual(handoff.redeem(urls[5].split('/').pop()), {});
});
