const { test } = require('node:test');
const assert = require('node:assert/strict');
const loadModule = require('./helpers/load-module');
const withMoney = require('./helpers/with-money');
const { leadFields } = require('../src/utils/leadFields');

function buildLeadService({ existingByPhone = null, customers = {}, leadsById = {}, matchCustomers = [], matchLeads = [] } = {}) {
  const created = [];
  const db = {
    user: { findUnique: async ({ where }) => ({ id: where.id, branchId: 'home', isActive: true }) },
    customer: {
      findUnique: async ({ where }) => customers[where.id] || null,
      findMany: async () => matchCustomers
    },
    lead: {
      findUnique: async ({ where }) => {
        if (where.id) return leadsById[where.id] || null;
        if (where.branchId_normalizedPhone) return existingByPhone;
        return null;
      },
      findMany: async () => matchLeads,
      create: async ({ data }) => {
        created.push(data);
        return { id: 'lead_new', ...data };
      }
    }
  };
  const service = loadModule('src/services/lead.service.js', {
    '@prisma/client': { PrismaClient: class { constructor() { return withMoney(db); } } },
    './settings.service': { getLeadConfig: async () => null },
    './privilege.service': { getUserPermissions: async () => ({ effectivePermissions: { leads: { create: true, view: true, edit: true, assign: true, scope: 'ALL' } } }) },
    '../utils/eventBus': { emit() {} }
  });
  return { service, created, user: { id: 'actor', role: 'ADMIN', branchId: 'home' } };
}

test('leadFields validates subject, urgency, linkedCustomerId, and parentLeadId', () => {
  const parsed = leadFields({ company: 'Gulf Tech', phone: '0501234567', subject: 'Urgent pricing', urgency: 'urgent', linkedCustomerId: 'cust_1' }, true);
  assert.equal(parsed.subject, 'Urgent pricing');
  assert.equal(parsed.urgency, 'URGENT');
  assert.equal(parsed.linkedCustomerId, 'cust_1');
  assert.equal(parsed.normalizedPhone, '+971501234567');
  assert.throws(() => leadFields({ company: 'Gulf Tech', phone: '0501234567', urgency: 'ASAP' }, true), { statusCode: 400 });
});

test('Linking a new lead to an existing customer reuses the customer phone without 409 conflict and inherits firm industry', async () => {
  const { service, created, user } = buildLeadService({
    customers: { cust_1: { id: 'cust_1', branchId: 'home', leadId: 'lead_origin', accountManagerId: 'manager_1', lead: { industry: 'Healthcare' } } },
    existingByPhone: { id: 'lead_origin', linkedCustomerId: null, parentLeadId: null, customer: { id: 'cust_1' } }
  });
  const saved = await service.createLead({
    company: 'Al Noor Medical Center',
    subject: 'Urgent server pricing',
    urgency: 'URGENT',
    phone: '0501112222',
    linkedCustomerId: 'cust_1'
  }, user);
  assert.equal(saved.linkedCustomerId, 'cust_1');
  assert.equal(saved.parentLeadId, 'lead_origin');
  assert.equal(created[0].industry, 'Healthcare');
  assert.equal(created[0].phone, '+971501112222');
  assert.equal(created[0].normalizedPhone, null);
  assert.equal(created[0].assignedToId, 'manager_1'); // goes to the customer's account manager
});

test('Linking a repeat inquiry to an existing company lead flattens to root lead and shares phone safely', async () => {
  const { service, created, user } = buildLeadService({
    leadsById: { lead_1: { id: 'lead_1', branchId: 'home', linkedCustomerId: null, parentLeadId: null, customer: null } },
    existingByPhone: { id: 'lead_1', linkedCustomerId: null, parentLeadId: null, customer: null }
  });
  const saved = await service.createLead({
    company: 'New Company Co',
    subject: 'Urgent second requirement',
    urgency: 'URGENT',
    phone: '0503334444',
    parentLeadId: 'lead_1'
  }, user);
  assert.equal(saved.parentLeadId, 'lead_1');
  assert.equal(created[0].normalizedPhone, null);
});

test('Linking refuses phone collisions belonging to an unrelated customer or lead', async () => {
  const { service, user } = buildLeadService({
    customers: { cust_1: { id: 'cust_1', branchId: 'home', leadId: 'lead_1' } },
    existingByPhone: { id: 'lead_other', linkedCustomerId: 'cust_other', parentLeadId: null, customer: { id: 'cust_other' } }
  });
  await assert.rejects(
    service.createLead({ company: 'Al Noor', phone: '0509998888', linkedCustomerId: 'cust_1' }, user),
    { statusCode: 409 }
  );
});

test('convertToOrder reuses linkedCustomerId on repeat-inquiry leads without creating a duplicate customer', async () => {
  const committed = [];
  const existingCustomer = { id: 'cust_existing', leadId: 'lead_origin', branchId: 'home', status: 'APPROVED', accountManagerId: 'sara' };
  const lead = {
    id: 'lead_repeat',
    branchId: 'home',
    company: 'Al Noor',
    phone: '+971501112222',
    status: 'QUALIFIED',
    revision: 1,
    linkedCustomerId: 'cust_existing',
    parentLeadId: 'lead_origin',
    convertedAt: null
  };
  const quote = {
    id: 'quote_1',
    quoteNumber: 'QT-2026-0099',
    status: 'ACCEPTED',
    branchId: 'home',
    dealId: 'deal_1',
    leadId: 'lead_repeat',
    mode: 'SIMPLE',
    totalAmount: 500,
    orderedAt: null,
    requiresApproval: false,
    sentAt: null,
    items: [{ productName: 'Server', quantity: 1, unitPrice: 500, totalPrice: 500 }],
    deal: { id: 'deal_1', leadId: 'lead_repeat', ownerId: 'agent', title: 'Server deal', lead },
    lead
  };
  const db = {
    quote: { findUnique: async () => quote },
    salesorder: { findFirst: async () => null },
    customer: { findUnique: async () => existingCustomer },
    $transaction: async cb => cb({
      user: { findUnique: async () => ({ id: 'sara', isActive: true, role: 'AGENT', branchId: 'home', allowedBranches: [] }) },
      quote: { updateMany: async () => ({ count: 1 }) },
      lead: { findUnique: async () => lead, updateMany: async () => ({ count: 1 }) },
      customer: {
        findUnique: async ({ where }) => (where.id === 'cust_existing' ? existingCustomer : null),
        create: async () => assert.fail('Must not create a duplicate customer'),
        update: async () => existingCustomer
      },
      executionstagetemplate: { findMany: async () => [] },
      salesorder: { create: async ({ data }) => { committed.push(data); return { id: 'order_1', ...data }; } },
      pipelinestage: { findFirst: async () => ({ id: 'won' }) },
      deal: { update: async () => {} },
      leadstatushistory: { create: async () => {} },
      activity: { create: async () => {} }
    })
  };
  const quoteService = loadModule('src/services/quote.service.js', {
    '@prisma/client': { PrismaClient: class { constructor() { return withMoney(db); } } },
    '../socket': { getIo: () => null },
    '../utils/eventBus': { emit() {} }
  });
  const order = await quoteService.convertToOrder('quote_1', { id: 'agent', role: 'AGENT', branchId: 'home' });
  assert.equal(order.customerId, 'cust_existing');
  assert.equal(committed[0].customerId, 'cust_existing');
});
