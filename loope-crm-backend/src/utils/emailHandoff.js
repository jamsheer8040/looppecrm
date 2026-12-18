const { randomBytes } = require('node:crypto');
const { fail } = require('./leadLifecycle');
const tickets = new Map();
const ttl = 120000;
function prune(now) { for (const [key, value] of tickets) if (value.expires <= now) tickets.delete(key); }
function issue(ownerId, payload, now = Date.now()) {
  prune(now);
  // Bound retained PDF data, both globally and per user.
  const owned = [...tickets].filter(([, value]) => value.ownerId === ownerId);
  while (owned.length >= 5) tickets.delete(owned.shift()[0]);
  if (tickets.size >= 100) fail('Email helper is busy. Try again shortly.', 429);
  const ticket = randomBytes(32).toString('hex');
  tickets.set(ticket, { ownerId, payload, expires: now + ttl });
  return { launchUrl: `loope-po-email://open/${ticket}`, expiresInSeconds: ttl / 1000 };
}
function redeem(ticket, now = Date.now()) {
  prune(now);
  if (!/^[a-f0-9]{64}$/.test(ticket || '')) fail('Invalid email helper ticket', 404);
  const entry = tickets.get(ticket);
  if (!entry) fail('This email request expired or was already opened. Open it again from the CRM.', 410);
  tickets.delete(ticket); return entry.payload;
}
module.exports = { issue, redeem };
