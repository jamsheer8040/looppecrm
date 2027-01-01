const { test } = require('node:test');
const assert = require('node:assert/strict');
const loadModule = require('./helpers/load-module');
function fixture({ quoteView = true, parentDenied = false } = {}) {
  const calls = [];
  const db = { quote: { findMany: async args => { calls.push(args); return []; }, count: async () => 0 } };
  const service = loadModule('src/services/quote.service.js', {
    '@prisma/client': { PrismaClient: class { constructor() { return db; } } },
    './privilege.service': { getUserPermissions: async () => ({ effectivePermissions: { quotes: { view: quoteView } } }) },
    './lead.service': { getLeadById: async (id, user) => { calls.push({ parent: id, user: user.id }); if (parentDenied) throw { statusCode: 403, message: 'Lead access denied' }; } }
  });
  return { service, calls };
}
const agent = { id: 'employee', role: 'AGENT', branchId: 'home' };
test('Lead quote history keeps lead, branch and agent-responsibility restrictions together with bounded paging', async () => {
  const { service, calls } = fixture();
  await service.getQuotes({ leadId: 'lead', page: 2, limit: 5 }, agent);
  assert.deepEqual(calls[0], { parent: 'lead', user: agent.id });
  // Agents see quotations on deals they own, that they created, or (without a deal) on leads/customers they own.
  assert.deepEqual(calls[1].where, { branchId: 'home', leadId: 'lead', AND: [{ OR: [{ assignedToId: null }, { assignedToId: agent.id }, { deal: { ownerId: agent.id } }, { createdById: agent.id }, { lead: { assignedToId: agent.id } }, { lead: { customer: { accountManagerId: agent.id } } }] }] });
  assert.equal(calls[1].skip, 5); assert.equal(calls[1].take, 5);
});
test('Lead quote history rejects denied quote permission or parent lead access before querying quotes', async () => {
  for (const options of [{ quoteView: false }, { parentDenied: true }]) {
    const { service, calls } = fixture(options);
    await assert.rejects(service.getQuotes({ leadId: 'lead' }, agent), { statusCode: 403 });
    assert.ok(!calls.some(c => c.where));
  }
});
test('Lead quote history rejects malformed pagination and lead identifiers', async () => {
  for (const query of [{ leadId: [] }, { leadId: '' }, { leadId: 'lead', page: -1 }, { leadId: 'lead', limit: 101 }]) {
    await assert.rejects(fixture().service.getQuotes(query, agent), { statusCode: 400 });
  }
});
