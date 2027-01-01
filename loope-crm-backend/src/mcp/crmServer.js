// Read-only MCP server exposing Loope CRM to Claude. Every tool runs as the signed-in CRM user,
// through the same services the app uses, so branch scope, own-record rules and module permissions apply.
const { McpServer } = require('@modelcontextprotocol/sdk/server/mcp.js');
const { z } = require('zod');
const { PrismaClient } = require('@prisma/client');
const { allowedBranchIds } = require('../utils/branchScope');
const { loadMoney } = require('../utils/branchCurrency');

const prisma = new PrismaClient();
const READ_ONLY = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };
const branchArg = z.string().max(100).optional().describe('Branch ID to look in, or "all" for every branch you can access. Defaults to your home branch. Use list_branches to see IDs.');
const pageArgs = {
  page: z.number().int().min(1).max(1000).optional().describe('Page number, starting at 1'),
  limit: z.number().int().min(1).max(50).optional().describe('Results per page (max 50, default 20)')
};

const pick = (obj, keys) => obj ? Object.fromEntries(keys.filter(k => obj[k] !== undefined).map(k => [k, obj[k]])) : null;
const person = p => p ? p.name : null;
const day = d => d ? new Date(d).toISOString().slice(0, 10) : null;
const money = v => v === null || v === undefined ? null : Number(v);

function createCrmServer({ user, permissions }) {
  const server = new McpServer({ name: 'loope-crm', version: '1.0.0' }, {
    instructions: 'Read-only access to Loope CRM for the signed-in user. Use search_leads / list_due_followups for sales follow-up questions, list_deals for pipeline, list_quotes and list_orders for commercial status, search_tickets / ticket_sla_summary for service and support, and contract_utilisation for AMC contracts. Records are scoped to the user\'s branches and permissions; nothing can be changed through this connector.'
  });

  const fakeReq = branch => ({ headers: branch ? { 'x-branch-id': branch } : {}, query: {} });
  const can = (module, action = 'view') => user.role === 'SUPER' || !!permissions?.[module]?.[action];
  const requirePermission = module => { if (!can(module)) throw { statusCode: 403, message: `Your CRM role cannot view ${module}` }; };

  let codeFor = () => null; // base currency of a branch
  function tool(name, title, description, inputSchema, handler) {
    server.registerTool(name, { title, description, inputSchema, annotations: { ...READ_ONLY, title } }, async args => {
      try {
        ({ codeFor } = await loadMoney(prisma));
        const result = await handler(args || {});
        return { content: [{ type: 'text', text: JSON.stringify(result, null, 1) }] };
      } catch (err) {
        const message = err?.statusCode && err?.message ? err.message : (err?.message && /not found|unauthorized|access/i.test(err.message) ? err.message : 'The CRM could not complete this request');
        if (!err?.statusCode) console.error(`MCP tool ${name} failed:`, err);
        return { isError: true, content: [{ type: 'text', text: message }] };
      }
    });
  }

  tool('whoami', 'Who am I in the CRM', 'Shows the CRM account Claude is connected as, its role and the branches it can see.', {}, async () => {
    const ids = allowedBranchIds(user);
    const branches = await prisma.branch.findMany({ where: user.role === 'SUPER' ? {} : { id: { in: ids } }, select: { id: true, name: true, code: true }, orderBy: { name: 'asc' } });
    return { name: user.name, email: user.email, role: user.role, homeBranchId: user.branchId, branches, access: 'read-only' };
  });

  tool('list_branches', 'List branches', 'Lists the branches this CRM account can access, with their IDs for the branch parameter.', {}, async () => {
    const ids = allowedBranchIds(user);
    return prisma.branch.findMany({ where: user.role === 'SUPER' ? {} : { id: { in: ids } }, select: { id: true, name: true, code: true }, orderBy: { name: 'asc' } }).then(list => list.map(b => ({ ...b, currency: codeFor(b.id) })));
  });

  tool('dashboard_summary', 'Dashboard summary', 'Headline CRM figures: lead counts by stage, deal pipeline by stage, order and revenue totals, sales performance.', { branch: branchArg }, async ({ branch }) => {
    requirePermission('dashboard');
    const summary = await require('../services/dashboard.service').getSummary(user, fakeReq(branch));
    const { currency, leads, deals, orders, pipeline, salesPerformance } = summary;
    return { currency, leads, deals, orders: orders && { ...orders, recentOrders: undefined }, pipeline, salesPerformance };
  });

  const leadRow = l => ({
    id: l.id, name: l.company, contact: [l.firstName, l.lastName].filter(Boolean).join(' ') || null, phone: l.phone, email: l.email,
    stage: l.status, nextFollowUp: day(l.nextFollowUpDate), converted: !!l.convertedAt, score: l.score, brand: l.brand?.name || null,
    assignedTo: person(l.assignedTo), branch: l.branch?.name || l.branchId, updatedAt: l.updatedAt
  });

  tool('search_leads', 'Search leads', 'Search and filter leads. Converted leads (already turned into sales orders) are excluded unless converted=true.', {
    query: z.string().max(200).optional().describe('Text to match in name, company, phone or email'),
    stage: z.enum(['NEW', 'CONTACTED', 'QUALIFIED', 'FOLLOW_UP', 'LOST', 'ARCHIVED']).optional(),
    converted: z.boolean().optional().describe('true to list only converted leads'),
    branch: branchArg, ...pageArgs
  }, async ({ query, stage, converted, branch, page = 1, limit = 20 }) => {
    const result = await require('../services/lead.service').getLeads({ search: query, status: stage, converted: converted ? 'true' : undefined, page, limit }, user, fakeReq(branch));
    return { leads: result.leads.map(leadRow), pagination: result.pagination };
  });

  tool('list_due_followups', 'Due follow-ups', 'Active leads with a pending follow-up that is overdue, due today, or due in the next 7 days (Dubai calendar days).', {
    when: z.enum(['overdue', 'today', 'week']).describe('overdue, today, or week (today through the next 7 days)'),
    branch: branchArg, ...pageArgs
  }, async ({ when, branch, page = 1, limit = 20 }) => {
    const result = await require('../services/lead.service').getLeads({ due: when, page, limit }, user, fakeReq(branch));
    return { when, leads: result.leads.map(leadRow), pagination: result.pagination };
  });

  tool('get_lead', 'Lead details', 'Full lead record: contact details, stage, next follow-up, recent contacts, stage history and linked deals.', {
    lead_id: z.string().min(1).max(100)
  }, async ({ lead_id }) => {
    const l = await require('../services/lead.service').getLeadById(lead_id, user);
    return {
      ...leadRow(l), city: l.city, country: l.country, industry: l.industry, source: l.source, notes: l.notes,
      closureReason: l.closureReason, createdBy: person(l.createdBy), createdAt: l.createdAt,
      convertedOrder: l.convertedOrder ? pick(l.convertedOrder, ['id', 'orderNumber', 'createdAt']) : null,
      recentContacts: (l.followUps || []).slice(0, 15).map(f => ({ channel: f.channel, at: f.occurredAt, notes: f.notes, by: person(f.actor) })),
      stageHistory: (l.statusHistory || []).slice(0, 15).map(h => ({ from: h.fromStatus, to: h.toStatus, reason: h.reason, source: h.source, at: h.createdAt, by: person(h.actor) })),
      deals: (l.deals || []).map(d => ({ id: d.id, title: d.title, status: d.status, stage: d.stage?.name, value: money(d.value), currency: codeFor(d.branchId) }))
    };
  });

  tool('list_deals', 'List deals', 'Deals in the sales pipeline, newest first.', {
    status: z.enum(['OPEN', 'WON', 'LOST']).optional(),
    query: z.string().max(200).optional().describe('Text to match in the deal title'),
    branch: branchArg, ...pageArgs
  }, async ({ status, query, branch, page = 1, limit = 20 }) => {
    requirePermission('deals');
    const result = await require('../services/deal.service').getDeals({ status, search: query, page, limit }, user, fakeReq(branch));
    const deals = result.deals || result.items || [];
    return { deals: deals.map(d => ({ id: d.id, title: d.title, status: d.status, stage: d.stage?.name, value: money(d.value), currency: codeFor(d.branchId), probability: d.probability, expectedClose: day(d.expectedCloseDate), owner: person(d.owner), lead: d.lead?.company || null })), pagination: result.pagination };
  });

  tool('get_deal', 'Deal details', 'One deal with its stage, lead, quotations and tasks.', { deal_id: z.string().min(1).max(100) }, async ({ deal_id }) => {
    requirePermission('deals');
    const d = await require('../services/deal.service').getDealById(deal_id, user);
    return {
      id: d.id, title: d.title, status: d.status, stage: d.stage?.name, value: money(d.value), currency: codeFor(d.branchId), probability: d.probability,
      expectedClose: day(d.expectedCloseDate), notes: d.notes, lead: d.lead ? { id: d.lead.id, name: d.lead.company, stage: d.lead.status } : null,
      quotes: (d.quote || []).map(q => ({ id: q.id, number: q.quoteNumber, status: q.status, total: money(q.totalAmount), sentAt: q.sentAt })),
      tasks: (d.task || []).map(t => ({ title: t.title, status: t.status, due: day(t.dueDate), assignedTo: person(t.assignedTo) }))
    };
  });

  const quoteRow = q => ({ id: q.id, number: q.quoteNumber, status: q.status, sent: !!q.sentAt, sentAt: q.sentAt, total: money(q.totalAmount), currency: codeFor(q.branchId), ...(q.currency ? { customerCurrency: q.currency, customerTotal: money(q.currencyTotal), exchangeRate: money(q.exchangeRate) } : {}), deal: q.deal?.title || null, customer: q.lead?.customer?.name || q.lead?.company || [q.lead?.firstName, q.lead?.lastName].filter(Boolean).join(' ') || null, validUntil: day(q.validUntil), createdAt: q.createdAt, createdBy: q.createdBy?.name || null, assignedTo: person(q.assignedTo) });

  tool('list_quotes', 'List quotations', 'Quotations with status and whether staff marked them Sent.', {
    status: z.enum(['DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'REJECTED', 'ACCEPTED', 'EXPIRED']).optional(),
    query: z.string().max(200).optional().describe('Quote number or deal title'),
    lead_id: z.string().max(100).optional().describe('Only quotations for this lead'),
    branch: branchArg, ...pageArgs
  }, async ({ status, query, lead_id, branch, page = 1, limit = 20 }) => {
    requirePermission('quotes');
    const result = await require('../services/quote.service').getQuotes({ status, search: query, leadId: lead_id, page, limit }, user, fakeReq(branch));
    return { quotes: result.quotes.map(quoteRow), pagination: result.pagination };
  });

  tool('get_quote', 'Quotation details', 'One quotation with line items, totals, approval, sharing history and any sales order.', { quote_id: z.string().min(1).max(100) }, async ({ quote_id }) => {
    requirePermission('quotes');
    const q = await require('../services/quote.service').getQuoteById(quote_id, user);
    const items = q.mode === 'SECTIONED'
      ? (q.sections || []).map(s => ({ section: s.title, total: money(s.sectionTotal), items: (s.items || []).map(i => ({ product: i.productName, qty: i.quantity, unitPrice: money(i.unitPrice), total: money(i.totalPrice) })) }))
      : (q.items || []).map(i => ({ product: i.productName, qty: i.quantity, unitPrice: money(i.unitPrice), total: money(i.totalPrice) }));
    return {
      ...quoteRow(q), discountPercent: money(q.discountPercent), notes: q.notes, approvedBy: q.approvedBy?.name || null,
      sentBy: q.sentBy?.name || null, items,
      sharingHistory: (q.events || []).map(e => ({ type: e.type, channel: e.channel, note: e.note, at: e.createdAt, by: person(e.actor) })),
      salesOrders: (q.salesorder || []).map(o => ({ id: o.id, number: o.orderNumber, status: o.status }))
    };
  });

  tool('list_orders', 'List sales orders', 'Sales orders with status, customer and current execution stage.', {
    status: z.enum(['NEW', 'PROCESSING', 'QUALITY_CHECK', 'SHIPPING', 'DELIVERED', 'COMPLETED', 'CANCELLED']).optional(),
    customer_id: z.string().max(100).optional(),
    branch: branchArg, ...pageArgs
  }, async ({ status, customer_id, branch, page = 1, limit = 20 }) => {
    requirePermission('orders');
    const financials = can('orders', 'view_financials');
    const result = await require('../services/order.service').getOrders({ status, customerId: customer_id, page, limit }, user, fakeReq(branch));
    return { orders: result.orders.map(o => {
      const current = (o.executionStages || []).filter(s => s.status !== 'COMPLETED').sort((a, b) => a.order - b.order)[0];
      return { id: o.id, number: o.orderNumber, status: o.status, customer: o.customer?.name, assignedTo: person(o.assignedTo), deal: o.deal?.title, currentStage: current?.name || null, total: financials ? money(o.totalAmount) : undefined, currency: financials ? codeFor(o.branchId) : undefined, createdAt: o.createdAt };
    }), pagination: result.pagination };
  });

  tool('get_order', 'Sales order details', 'One sales order with items and execution stages.', { order_id: z.string().min(1).max(100) }, async ({ order_id }) => {
    requirePermission('orders');
    const financials = can('orders', 'view_financials');
    const o = await require('../services/order.service').getOrderById(order_id, user);
    return {
      id: o.id, number: o.orderNumber, status: o.status, customer: o.customer?.name, assignedTo: person(o.assignedTo), deal: o.deal?.title, notes: o.notes, createdAt: o.createdAt,
      total: financials ? money(o.totalAmount) : undefined, currency: financials ? codeFor(o.branchId) : undefined,
      items: (o.items || []).map(i => ({ product: i.productName, qty: i.quantity, unitPrice: financials ? money(i.unitPrice) : undefined, total: financials ? money(i.totalPrice) : undefined })),
      stages: (o.executionStages || []).map(s => ({ name: s.name, status: s.status, order: s.order }))
    };
  });

  tool('search_customers', 'Search customers', 'Customers (accounts created at sales-order time).', {
    query: z.string().max(200).optional(), branch: branchArg, ...pageArgs
  }, async ({ query, branch, page = 1, limit = 20 }) => {
    requirePermission('customers');
    const result = await require('../services/customer.service').getCustomers({ search: query, page, limit }, user, fakeReq(branch));
    const customers = result.customers || result.items || [];
    return { customers: customers.map(c => ({ id: c.id, name: c.name, company: c.company, phone: c.phone, email: c.email, status: c.status, orders: c._count?.salesorder ?? undefined })), pagination: result.pagination };
  });

  tool('list_tasks', 'List tasks', 'Tasks, soonest due first.', {
    status: z.enum(['TODO', 'IN_PROGRESS', 'DONE']).optional()
  }, async ({ status }) => {
    requirePermission('tasks');
    const tasks = await require('../services/task.service').getTasks({ status }, user);
    return tasks.slice(0, 100).map(t => ({ id: t.id, title: t.title, status: t.status, priority: t.priority, due: day(t.dueDate), assignedTo: person(t.assignedTo), deal: t.deal?.title || null, order: t.salesorder?.orderNumber || null }));
  });

  tool('list_pocs', 'List POCs', 'Proofs of concept with status, dates and assignee.', {
    status: z.enum(['PLANNED', 'IN_PROGRESS', 'COMPLETED']).optional(), query: z.string().max(200).optional(), branch: branchArg, ...pageArgs
  }, async ({ status, query, branch, page = 1, limit = 20 }) => {
    const result = await require('../services/poc.service').list({ status, search: query, page, limit }, user, fakeReq(branch));
    return result;
  });

  // ─── Service tickets and AMC contracts ─────────────────────────────────────
  const ticketRow = t => ({ id: t.id, number: t.ticketNumber, type: t.type, title: t.title, status: t.status, priority: t.priority, sla: t.sla,
    customer: t.customer?.name || t.lead?.company || t.contactName || null, assignedTo: person(t.assignedTo), createdAt: t.createdAt, resolutionDueAt: t.resolutionDueAt });

  tool('search_tickets', 'Search service tickets', 'Service tickets (installations, support, AMC calls, preventive visits, site visits, POC work) with status, priority and SLA state (ON_TRACK, AT_RISK, BREACHED, PAUSED, MET).', {
    query: z.string().max(200).optional().describe('Ticket number, title, customer or serial number'),
    view: z.enum(['open', 'mine', 'unassigned', 'breached']).optional().describe('Quick views; omit for all'),
    status: z.enum(['NEW', 'ASSIGNED', 'SCHEDULED', 'IN_PROGRESS', 'ON_HOLD', 'REOPENED', 'RESOLVED', 'CLOSED', 'CANCELLED']).optional(),
    type: z.enum(['INSTALLATION', 'SUPPORT', 'AMC_CALL', 'PPM', 'SITE_VISIT', 'POC']).optional(),
    priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']).optional(), branch: branchArg, ...pageArgs
  }, async ({ query, view, status, type, priority, branch, page = 1, limit = 20 }) => {
    requirePermission('tickets');
    const r = await require('../services/ticket.service').listTickets({ search: query, view, status, type, priority, page, limit }, user, fakeReq(branch));
    return { tickets: r.items.map(ticketRow), pagination: r.pagination };
  });

  tool('get_ticket', 'Service ticket details', 'One service ticket: customer, contract, SLA due dates, visits, parts, customer-visible replies and history.', { ticket_id: z.string().min(1).max(100) }, async ({ ticket_id }) => {
    requirePermission('tickets');
    const t = await require('../services/ticket.service').getTicket(ticket_id, user);
    return { ...ticketRow(t), description: t.description, category: t.category, source: t.source, contract: t.contract?.contractNumber || null, siteAddress: t.siteAddress,
      warranty: t.warrantyStatus, billable: t.isBillable, responseDueAt: t.responseDueAt, firstRespondedAt: t.firstRespondedAt, resolvedAt: t.resolvedAt, customerRating: t.csatRating,
      visits: (t.visits || []).map(v => ({ scheduledAt: v.scheduledAt, status: v.status, engineer: person(v.engineer), outcome: v.outcome, workDone: v.workDone })),
      parts: (t.parts || []).map(p => ({ description: p.description, quantity: Number(p.quantity), billable: p.billable })),
      replies: (t.comments || []).filter(c => !c.isInternal).map(c => ({ from: c.author?.name || c.portalContact?.name || c.senderName, at: c.createdAt, text: c.body })),
      history: (t.events || []).slice(0, 20).map(e => ({ at: e.createdAt, what: e.message })) };
  });

  tool('ticket_sla_summary', 'Ticket SLA summary', 'Open, due today, breached and unassigned ticket counts, plus the breached and at-risk tickets that need attention first.', { branch: branchArg }, async ({ branch }) => {
    requirePermission('tickets');
    const svc = require('../services/ticket.service');
    const [stats, breached, open] = await Promise.all([svc.stats(user, fakeReq(branch)), svc.listTickets({ view: 'breached', limit: 20 }, user, fakeReq(branch)), svc.listTickets({ view: 'open', limit: 100 }, user, fakeReq(branch))]);
    return { counts: pick(stats, ['open', 'dueToday', 'breached', 'unassigned']), byStatus: stats.byStatus,
      breached: breached.items.map(ticketRow), atRisk: open.items.filter(t => t.sla === 'AT_RISK').slice(0, 20).map(ticketRow) };
  });

  tool('contract_utilisation', 'AMC contract utilisation', 'AMC contracts with remote and onsite support limits (CALLS, HOURS, SHARED = one call limit for both, or UNLIMITED) and what is used / remaining, preventive visits done and overdue, and days left. Use status EXPIRING for renewals coming up.', {
    status: z.enum(['ACTIVE', 'EXPIRING', 'DRAFT', 'EXPIRED', 'RENEWED', 'CANCELLED']).optional(), query: z.string().max(200).optional(), branch: branchArg, ...pageArgs
  }, async ({ status, query, branch, page = 1, limit = 20 }) => {
    requirePermission('contracts');
    const r = await require('../services/contract.service').listContracts({ status, search: query, page, limit }, user, fakeReq(branch));
    return { contracts: r.items.map(c => ({ id: c.id, number: c.contractNumber, title: c.title, customer: c.customer?.name, status: c.displayStatus, startDate: day(c.startDate), endDate: day(c.endDate),
      daysLeft: c.daysLeft, callsUsed: c.usage.callsUsed, callsOpen: c.usage.callsOpen,
      remote: pick(c.usage.remote, ['unit', 'allowed', 'used', 'open', 'remaining']), onsite: pick(c.usage.onsite, ['unit', 'allowed', 'used', 'open', 'remaining']), billableCalls: c.usage.callsBillable,
      preventiveVisits: { planned: c.usage.ppmPlanned, done: c.usage.ppmDone, overdue: c.usage.ppmOverdue }, owner: person(c.owner) })), pagination: r.pagination };
  });

  return server;
}

module.exports = { createCrmServer };
