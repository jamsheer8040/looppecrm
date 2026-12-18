// Ticket routing rules (pure functions, no database).
// A rule matches when every condition it sets matches; conditions it leaves empty match anything.
// Actions never lower what the person raising the ticket chose:
//   - priority is raised to at least the rule's priority,
//   - category and assignee are only filled when none was chosen.
const PRIORITY_RANK = { LOW: 0, MEDIUM: 1, HIGH: 2, CRITICAL: 3 };
const LISTS = ['types', 'sources', 'priorities', 'categories', 'customerIds', 'contractIds'];

const norm = v => String(v ?? '').toLowerCase();

function matches(conditions = {}, draft) {
  const inList = (list, value) => !Array.isArray(list) || !list.length || list.includes(value);
  if (!inList(conditions.types, draft.type)) return false;
  if (!inList(conditions.sources, draft.source)) return false;
  if (!inList(conditions.priorities, draft.priority)) return false;
  if (!inList(conditions.categories, draft.category)) return false;
  if (!inList(conditions.customerIds, draft.customerId)) return false;
  if (!inList(conditions.contractIds, draft.contractId)) return false;
  if (Array.isArray(conditions.keywords) && conditions.keywords.length) {
    const text = `${norm(draft.title)} ${norm(draft.description)}`;
    if (!conditions.keywords.some(k => k && text.includes(norm(k)))) return false;
  }
  return true;
}

// Applies active rules in order. Returns the updated draft and a note of what each matching rule did.
function applyRules(rules, draft) {
  const out = { ...draft };
  const applied = [];
  for (const rule of rules) {
    if (!rule.isActive || !matches(rule.conditions || {}, out)) continue;
    const a = rule.actions || {};
    const did = [];
    if (a.priority && PRIORITY_RANK[a.priority] > (PRIORITY_RANK[out.priority] ?? -1)) { out.priority = a.priority; did.push(`priority ${a.priority.toLowerCase()}`); }
    if (a.category && !out.category) { out.category = a.category; did.push(`category ${a.category}`); }
    if (a.assignToId && !out.assignedToId) { out.ruleAssignee = out.ruleAssignee || a.assignToId; did.push('assignee'); }
    if (Array.isArray(a.notifyUserIds) && a.notifyUserIds.length) { out.notify = [...new Set([...(out.notify || []), ...a.notifyUserIds])]; did.push('notify'); }
    if (a.note) { out.notes = [...(out.notes || []), a.note]; did.push('note'); }
    applied.push({ id: rule.id, name: rule.name, did });
    if (rule.stopProcessing) break;
  }
  return { draft: out, applied };
}

function validateRule(input) {
  const fail = message => { throw { statusCode: 400, message }; };
  if (!input || typeof input !== 'object') fail('Rule details are required');
  const name = String(input.name || '').trim();
  if (!name || name.length > 150) fail('Give the rule a name (up to 150 characters)');
  const c = input.conditions || {}, a = input.actions || {};
  const conditions = {};
  for (const k of LISTS) {
    if (c[k] == null) continue;
    if (!Array.isArray(c[k]) || c[k].length > 100 || c[k].some(v => typeof v !== 'string' || !v || v.length > 100)) fail(`Condition "${k}" is invalid`);
    if (c[k].length) conditions[k] = [...new Set(c[k])];
  }
  if (c.keywords != null) {
    if (!Array.isArray(c.keywords) || c.keywords.length > 50 || c.keywords.some(v => typeof v !== 'string' || v.trim().length < 2 || v.length > 60)) fail('Keywords must be 2–60 characters each');
    const kw = [...new Set(c.keywords.map(k => k.trim()))]; if (kw.length) conditions.keywords = kw;
  }
  const actions = {};
  if (a.priority) { if (!(a.priority in PRIORITY_RANK)) fail('Choose a valid priority'); actions.priority = a.priority; }
  if (a.category) { if (typeof a.category !== 'string' || a.category.length > 100) fail('Category is invalid'); actions.category = a.category.trim(); }
  if (a.assignToId) { if (typeof a.assignToId !== 'string') fail('Assignee is invalid'); actions.assignToId = a.assignToId; }
  if (a.notifyUserIds) { if (!Array.isArray(a.notifyUserIds) || a.notifyUserIds.length > 20 || a.notifyUserIds.some(v => typeof v !== 'string')) fail('Notify list is invalid'); if (a.notifyUserIds.length) actions.notifyUserIds = [...new Set(a.notifyUserIds)]; }
  if (a.note) { if (typeof a.note !== 'string' || a.note.length > 1000) fail('Note is too long'); actions.note = a.note.trim(); }
  if (!Object.keys(actions).length) fail('Choose at least one action');
  return { name, conditions, actions, isActive: input.isActive !== false, stopProcessing: !!input.stopProcessing };
}

module.exports = { matches, applyRules, validateRule, PRIORITY_RANK };
