// Email-to-ticket — phase 5. Reads a Microsoft 365 support mailbox through Microsoft Graph (read-only, Mail.Read
// application permission). New emails become tickets; replies in the same conversation (or quoting the ticket
// number in the subject) are added to the existing ticket. Messages are never changed or deleted in the mailbox.
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const tickets = require('./ticket.service');
const settingsService = require('./ticketSettings.service');
const { slaDates } = require('../utils/ticketSla');

const KEY = 'SERVICE_EMAIL';
const fail = (message, statusCode = 400) => { throw { statusCode, message }; };
const DEFAULTS = { enabled: false, tenantId: '', clientId: '', clientSecret: '', mailbox: '', branchId: '', pollMinutes: 5, acceptUnknownSenders: true, lastPolledAt: null, lastError: null };

async function readConfig() {
  const row = await prisma.settings.findUnique({ where: { key: KEY } });
  let saved = {}; try { saved = row ? JSON.parse(row.value) || {} : {}; } catch { saved = {}; }
  return { ...DEFAULTS, ...saved };
}
async function writeConfig(cfg) { await prisma.settings.upsert({ where: { key: KEY }, create: { key: KEY, value: JSON.stringify(cfg) }, update: { value: JSON.stringify(cfg) } }); }
// The client secret is never sent back to the browser.
const masked = cfg => ({ ...cfg, clientSecret: undefined, hasSecret: !!cfg.clientSecret });

async function getConfig(user) { await tickets.rules(user, 'configure'); return masked(await readConfig()); }

async function updateConfig(input, user) {
  await tickets.rules(user, 'configure');
  const cur = await readConfig();
  const guid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const next = { ...cur };
  if ('tenantId' in input) { if (input.tenantId && !guid.test(input.tenantId)) fail('Tenant ID must be the directory GUID from Azure'); next.tenantId = input.tenantId || ''; }
  if ('clientId' in input) { if (input.clientId && !guid.test(input.clientId)) fail('Client ID must be the application GUID from Azure'); next.clientId = input.clientId || ''; }
  if (typeof input.clientSecret === 'string' && input.clientSecret) { if (input.clientSecret.length > 200) fail('Client secret is too long'); next.clientSecret = input.clientSecret; }
  if ('mailbox' in input) { if (input.mailbox && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.mailbox)) fail('Enter the support mailbox address'); next.mailbox = (input.mailbox || '').toLowerCase(); }
  if ('branchId' in input) {
    if (input.branchId && !await prisma.branch.findUnique({ where: { id: input.branchId } })) fail('Choose a branch');
    next.branchId = input.branchId || '';
  }
  if ('pollMinutes' in input) { const n = Number(input.pollMinutes); if (!Number.isInteger(n) || n < 1 || n > 60) fail('Check every 1 to 60 minutes'); next.pollMinutes = n; }
  if ('acceptUnknownSenders' in input) next.acceptUnknownSenders = !!input.acceptUnknownSenders;
  if ('enabled' in input) next.enabled = !!input.enabled;
  if (next.enabled && (!next.tenantId || !next.clientId || !next.clientSecret || !next.mailbox || !next.branchId)) fail('Fill in tenant, client ID, secret, mailbox and branch before turning it on');
  await writeConfig(next);
  return masked(next);
}

// ─── Microsoft Graph ─────────────────────────────────────────────────────────
async function graphToken(cfg, fetchImpl = fetch) {
  const res = await fetchImpl(`https://login.microsoftonline.com/${encodeURIComponent(cfg.tenantId)}/oauth2/v2.0/token`, {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: cfg.clientId, client_secret: cfg.clientSecret, grant_type: 'client_credentials', scope: 'https://graph.microsoft.com/.default' })
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json.access_token) fail(`Microsoft sign-in failed: ${json.error_description?.split('\n')[0] || json.error || res.status}`, 502);
  return json.access_token;
}

async function fetchMessages(cfg, since, fetchImpl = fetch) {
  const token = await graphToken(cfg, fetchImpl);
  const params = new URLSearchParams({ $top: '25', $orderby: 'receivedDateTime asc', $select: 'id,internetMessageId,conversationId,subject,from,receivedDateTime,body,isDraft',
    $filter: `receivedDateTime ge ${new Date(since).toISOString()}` });
  const res = await fetchImpl(`https://graph.microsoft.com/v1.0/users/${encodeURIComponent(cfg.mailbox)}/mailFolders/inbox/messages?${params}`, { headers: { Authorization: `Bearer ${token}`, Prefer: 'outlook.body-content-type="text"' } });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) fail(`Could not read the mailbox: ${json.error?.message || res.status}`, 502);
  return json.value || [];
}

async function testConnection(user, fetchImpl = fetch) {
  await tickets.rules(user, 'configure');
  const cfg = await readConfig();
  if (!cfg.tenantId || !cfg.clientId || !cfg.clientSecret || !cfg.mailbox) fail('Save the tenant, client ID, secret and mailbox first');
  const list = await fetchMessages(cfg, Date.now() - 86400000, fetchImpl);
  return { ok: true, messagesLast24h: list.length };
}

// ─── Turning an email into a ticket or a reply ───────────────────────────────
const SKIP_SENDER = /(no-?reply|mailer-daemon|postmaster|bounce|notifications?@)/i;
function plainText(body) {
  let t = String(body?.content || '');
  if (body?.contentType === 'html') t = t.replace(/<(script|style)[\s\S]*?<\/\1>/gi, '').replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|div|li)>/gi, '\n').replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
  return t.replace(/\r/g, '').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}
// Keeps only the new part of a reply (drops the quoted earlier messages).
function stripQuoted(text) {
  const cut = text.search(/^(-{2,}\s*Original Message|From:\s.+|On .+ wrote:|_{5,})/im);
  return (cut > 0 ? text.slice(0, cut) : text).trim();
}
const ticketNumberIn = subject => (/\b(TKT-\d{4}-\d{4,})\b/i.exec(subject || '') || [])[1]?.toUpperCase() || null;

async function customerByEmail(email) {
  const contact = await prisma.portalcontact.findUnique({ where: { email }, include: { customer: true } });
  if (contact?.isActive) return { customer: contact.customer, contact };
  const customer = await prisma.customer.findFirst({ where: { email } });
  if (customer) return { customer };
  const lead = await prisma.lead.findFirst({ where: { email }, include: { customer: true } });
  if (lead?.customer) return { customer: lead.customer };
  return {};
}

async function staffOwner(customer, branchId) {
  if (customer?.accountManagerId && (await prisma.user.findUnique({ where: { id: customer.accountManagerId }, select: { isActive: true } }))?.isActive) return customer.accountManagerId;
  const admin = await prisma.user.findFirst({ where: { isActive: true, role: { in: ['ADMIN', 'MANAGER', 'SUPER'] }, OR: [{ branchId }, { role: 'SUPER' }] }, orderBy: { role: 'asc' }, select: { id: true } });
  return admin?.id || null;
}

// Adds an inbound message (email or WhatsApp) to a ticket and tells the people working on it.
async function appendInbound(ticket, { channel, senderName, body }) {
  await prisma.ticketcomment.create({ data: { ticketId: ticket.id, body: body.slice(0, 10000) || '(empty message)', isInternal: false, channel, senderName: senderName?.slice(0, 150) || null } });
  await prisma.ticket.update({ where: { id: ticket.id }, data: { updatedAt: new Date() } });
  for (const u of new Set([ticket.assignedToId, ticket.createdById].filter(Boolean))) await tickets.notify(u, channel === 'EMAIL' ? 'Customer emailed about a ticket' : 'Customer sent a WhatsApp message', `${ticket.ticketNumber} · ${body.slice(0, 100)}`, ticket.id);
}

// Creates a support ticket from an inbound channel message (no staff user involved).
async function createInboundTicket({ source, branchId, customer, contact, fromName, fromEmail, fromPhone, title, description, chatThreadId = null, leadId = null }) {
  const settings = await settingsService.getSettings();
  const ruled = await require('./serviceRule.service').evaluate({ type: 'SUPPORT', source, priority: settings.defaultPriority.SUPPORT || 'MEDIUM', category: null, customerId: customer?.id || null, contractId: null, title, description, assignedToId: null });
  const priority = ruled.draft.priority;
  const sc = tickets.slaConfig(settings, null, priority);
  const now = new Date();
  const due = slaDates(now, sc.target, sc.hours, settings.warnPercent);
  let assignedToId = null;
  if (ruled.draft.ruleAssignee && await tickets.canWorkTicket(ruled.draft.ruleAssignee, branchId)) assignedToId = ruled.draft.ruleAssignee;
  else assignedToId = await settingsService.nextRoundRobin('SUPPORT', id => tickets.canWorkTicket(id, branchId));
  const createdById = await staffOwner(customer, branchId);
  if (!createdById) fail('No active admin or manager to own the ticket', 503);
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      const ticket = await prisma.$transaction(async tx => tx.ticket.create({ data: {
        ticketNumber: await tickets.nextNumber(tx, now), type: 'SUPPORT', title: (title || '(no subject)').slice(0, 200), description: description?.slice(0, 10000) || null, priority, category: ruled.draft.category || null,
        source, status: assignedToId ? 'ASSIGNED' : 'NEW', branchId, customerId: customer?.id || null, leadId: customer?.leadId || leadId || null, portalContactId: contact?.id || null, chatThreadId,
        contactName: fromName?.slice(0, 150) || null, contactEmail: fromEmail?.slice(0, 150) || null, contactPhone: fromPhone?.slice(0, 50) || customer?.phone || null, siteAddress: customer?.shippingAddress || null,
        assignedToId, createdById, ...due,
        events: { create: [{ kind: 'CREATED', message: `Created from ${source === 'EMAIL' ? `an email from ${fromEmail}` : 'a WhatsApp message'}${customer ? '' : ' (sender not matched to a customer)'}` },
          ...(assignedToId ? [{ kind: 'ASSIGNED', message: 'Assigned automatically' }] : [])] } } }));
      await require('./serviceRule.service').record(ticket, ruled);
      const people = new Set([createdById, assignedToId].filter(Boolean));
      for (const u of people) await tickets.notify(u, source === 'EMAIL' ? 'New ticket from email' : 'New ticket from WhatsApp', `${ticket.ticketNumber} · ${ticket.title}`, ticket.id);
      return ticket;
    } catch (err) { if (err.code !== 'P2002') throw err; }
  }
  fail('Could not allocate a ticket number', 409);
}

async function processMessage(m, cfg) {
  const messageId = String(m.internetMessageId || m.id || '').slice(0, 255);
  if (!messageId || m.isDraft) return 'SKIPPED';
  if (await prisma.ticketemail.findUnique({ where: { messageId } })) return 'DUPLICATE';
  const fromEmail = String(m.from?.emailAddress?.address || '').toLowerCase();
  const fromName = m.from?.emailAddress?.name || null;
  const log = (outcome, ticketId = null, note = null) => prisma.ticketemail.create({ data: { messageId, conversationId: m.conversationId?.slice(0, 255) || null, ticketId, fromEmail: fromEmail.slice(0, 190) || 'unknown',
    fromName: fromName?.slice(0, 190) || null, subject: m.subject?.slice(0, 255) || null, receivedAt: new Date(m.receivedDateTime || Date.now()), outcome, note } }).catch(err => { if (err.code !== 'P2002') throw err; });
  if (!fromEmail || fromEmail === cfg.mailbox || SKIP_SENDER.test(fromEmail)) { await log('IGNORED', null, 'Automatic or own message'); return 'IGNORED'; }
  const text = plainText(m.body);

  // Reply to an existing ticket: same conversation, or the ticket number in the subject.
  let ticket = null; let sameConversation = false;
  if (m.conversationId) {
    const prior = await prisma.ticketemail.findFirst({ where: { conversationId: m.conversationId, ticketId: { not: null } }, orderBy: { receivedAt: 'desc' } });
    if (prior) { ticket = await prisma.ticket.findUnique({ where: { id: prior.ticketId } }); sameConversation = !!ticket; }
  }
  const number = ticketNumberIn(m.subject);
  if (!ticket && number) ticket = await prisma.ticket.findUnique({ where: { ticketNumber: number } });
  // Only the ticket's own customer (or its contact address) can add to it; a quoted number from anyone else starts a new ticket.
  const who = await customerByEmail(fromEmail);
  const sameCustomer = ticket && ((who.customer && who.customer.id === ticket.customerId) || (ticket.contactEmail && ticket.contactEmail.toLowerCase() === fromEmail));
  if (ticket && !sameConversation && !sameCustomer) ticket = null;
  if (ticket && sameConversation && ticket.customerId && who.customer && who.customer.id !== ticket.customerId) ticket = null;
  if (ticket && !['CLOSED', 'CANCELLED'].includes(ticket.status)) {
    await appendInbound(ticket, { channel: 'EMAIL', senderName: fromName || fromEmail, body: stripQuoted(text) || text });
    await log('APPENDED', ticket.id); return 'APPENDED';
  }

  if (!who.customer && !cfg.acceptUnknownSenders) { await log('IGNORED', null, 'Sender is not a known customer'); return 'IGNORED'; }
  const created = await createInboundTicket({ source: 'EMAIL', branchId: who.customer?.branchId || cfg.branchId, customer: who.customer, contact: who.contact, fromName, fromEmail,
    title: m.subject, description: text });
  await log('CREATED', created.id); return 'CREATED';
}

// Checks the mailbox for new mail. `force` runs even when the poll interval has not passed.
async function runIntake({ force = false, fetchImpl = fetch } = {}) {
  const cfg = await readConfig();
  if (!cfg.enabled && !force) return { skipped: 'off' };
  if (!cfg.tenantId || !cfg.clientId || !cfg.clientSecret || !cfg.mailbox || !cfg.branchId) return { skipped: 'not configured' };
  const now = Date.now();
  if (!force && cfg.lastPolledAt && now - new Date(cfg.lastPolledAt).getTime() < cfg.pollMinutes * 60000) return { skipped: 'not due' };
  // First run looks back one day; later runs overlap by 10 minutes (duplicates are ignored).
  const since = cfg.lastPolledAt ? new Date(cfg.lastPolledAt).getTime() - 10 * 60000 : now - 86400000;
  const counts = { CREATED: 0, APPENDED: 0, IGNORED: 0, DUPLICATE: 0, SKIPPED: 0, failed: 0 };
  try {
    const messages = await fetchMessages(cfg, since, fetchImpl);
    for (const m of messages) {
      try { counts[await processMessage(m, cfg)]++; } catch (err) { counts.failed++; console.error('[Email intake] message failed:', err.message); }
    }
    await writeConfig({ ...(await readConfig()), lastPolledAt: new Date(now).toISOString(), lastError: null });
  } catch (err) {
    await writeConfig({ ...(await readConfig()), lastError: err.message?.slice(0, 300) || 'Unknown error' });
    throw err;
  }
  return counts;
}

async function runNow(user) { await tickets.rules(user, 'configure'); return runIntake({ force: true }); }

async function emailLog(user) {
  await tickets.rules(user, 'configure');
  return prisma.ticketemail.findMany({ orderBy: { receivedAt: 'desc' }, take: 50, include: { ticket: { select: { id: true, ticketNumber: true } } } });
}

module.exports = { getConfig, updateConfig, testConnection, runIntake, runNow, emailLog, processMessage, plainText, stripQuoted, ticketNumberIn, appendInbound, createInboundTicket, customerByEmail, masked };
