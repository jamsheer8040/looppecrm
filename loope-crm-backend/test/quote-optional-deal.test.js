const { test } = require('node:test');
const assert = require('node:assert/strict');
const loadModule = require('./helpers/load-module');

function service(quote, { customer, lead } = {}) {
  const db = { quote: { findUnique: async () => quote } };
  return loadModule('src/services/quote.service.js', {
    '@prisma/client': { PrismaClient: class { constructor() { return db; } } },
    './customer.service': { getCustomerById: async () => customer },
    './lead.service': { getLeadById: async () => lead }
  });
}
const agent = { id: 'agent1', role: 'AGENT', branchId: 'b1' };
const base = { id: 'q1', branchId: 'b1', dealId: null, leadId: 'l1', createdById: 'someone', sections: [], items: [] };

test('A quotation without a deal must still name a customer or lead', async () => {
  const s = service(null);
  await assert.rejects(s.createQuoteFor({}, agent, { mode: 'SIMPLE', items: [] }), { message: /customer, lead or deal/ });
  await assert.rejects(service(null, { customer: { id: 'c1', leadId: null, branchId: 'b1' } }).createQuoteFor({ customerId: 'c1' }, agent, {}), { message: /no lead record/ });
});

test('Agents open a deal-less quotation only for leads or customers they are responsible for', async () => {
  // Not theirs
  await assert.rejects(service({ ...base, lead: { assignedToId: 'other', customer: { accountManagerId: 'other' } } }).getQuoteById('q1', agent), /Unauthorized/);
  // Lead they own / customer they manage / quotation they created
  for (const q of [{ lead: { assignedToId: 'agent1' } }, { lead: { assignedToId: 'x', customer: { accountManagerId: 'agent1' } } }, { createdById: 'agent1', lead: {} }]) {
    const out = await service({ ...base, ...q }).getQuoteById('q1', agent);
    assert.equal(out.id, 'q1');
  }
  // Deal owner still works for quotations with a deal
  assert.equal((await service({ ...base, dealId: 'd1', deal: { ownerId: 'agent1' }, lead: {} }).getQuoteById('q1', agent)).id, 'q1');
});
