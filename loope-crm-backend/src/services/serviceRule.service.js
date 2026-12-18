// Settings → Service → Rules, and applying them when a ticket is raised (by staff, the portal, email or WhatsApp).
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const { applyRules, validateRule } = require('../utils/serviceRules');

const fail = (message, statusCode = 400) => { throw { statusCode, message }; };
const configure = async user => require('./ticket.service').rules(user, 'configure');

async function listRules(user) {
  await require('./ticket.service').rules(user, 'view');
  return prisma.servicerule.findMany({ orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }] });
}

async function checkUsers(rule) {
  const ids = [rule.actions.assignToId, ...(rule.actions.notifyUserIds || [])].filter(Boolean);
  if (ids.length && await prisma.user.count({ where: { id: { in: [...new Set(ids)] }, isActive: true } }) !== new Set(ids).size) fail('Rules can only assign or notify active users');
}

async function createRule(input, user) {
  await configure(user);
  const rule = validateRule(input); await checkUsers(rule);
  const last = await prisma.servicerule.findFirst({ orderBy: { sortOrder: 'desc' }, select: { sortOrder: true } });
  return prisma.servicerule.create({ data: { ...rule, sortOrder: (last?.sortOrder ?? -1) + 1, createdById: user.id } });
}

async function updateRule(id, input, user) {
  await configure(user);
  if (!await prisma.servicerule.findUnique({ where: { id } })) fail('Rule not found', 404);
  const rule = validateRule(input); await checkUsers(rule);
  return prisma.servicerule.update({ where: { id }, data: rule });
}

async function deleteRule(id, user) {
  await configure(user);
  const r = await prisma.servicerule.deleteMany({ where: { id } });
  if (!r.count) fail('Rule not found', 404);
  return { deleted: true };
}

async function reorderRules(ids, user) {
  await configure(user);
  if (!Array.isArray(ids) || ids.some(i => typeof i !== 'string')) fail('Send the rules in their new order');
  await prisma.$transaction(ids.map((id, i) => prisma.servicerule.updateMany({ where: { id }, data: { sortOrder: i } })));
  return listRules(user);
}

// Runs the active rules over a ticket draft before it is saved.
async function evaluate(draft) {
  const rules = await prisma.servicerule.findMany({ where: { isActive: true }, orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }] });
  return applyRules(rules, draft);
}

// After the ticket is saved: log which rules applied, add their notes, and notify the people they name.
async function record(ticket, ruled) {
  if (!ruled?.applied?.length) return;
  await prisma.ticketevent.create({ data: { ticketId: ticket.id, kind: 'RULE', message: `Rules applied: ${ruled.applied.map(r => `${r.name}${r.did.length ? ` (${r.did.join(', ')})` : ''}`).join('; ')}` } });
  for (const note of ruled.draft.notes || []) await prisma.ticketcomment.create({ data: { ticketId: ticket.id, body: note, isInternal: true, senderName: 'Rule' } });
  const { notify } = require('./ticket.service');
  for (const u of ruled.draft.notify || []) await notify(u, 'Ticket matched a rule', `${ticket.ticketNumber} · ${ticket.title}`, ticket.id);
}

module.exports = { listRules, createRule, updateRule, deleteRule, reorderRules, evaluate, record };
