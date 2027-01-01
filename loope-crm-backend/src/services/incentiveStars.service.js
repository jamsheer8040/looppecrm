// Staff star-collecting & quarterly incentive finalization service.
// Monthly stars track ongoing progress against a role's monthly gate; quarter-end eligibility
// checks the cumulative quarter total against the quarterly gate (Option B) and unlocks tiers.
const { PrismaClient } = require('@prisma/client');
const { branchFilter, getBranchId } = require('../utils/branchScope');

const prisma = new PrismaClient();
const CONFIG_KEY = 'INCENTIVE_STAR_CONFIG';
const fail = (message, statusCode = 400) => { throw { statusCode, message }; };

const ROLES = ['AGENT', 'ENGINEER', 'EXTERNAL_ENGINEER', 'MANAGER', 'ADMIN', 'SUPER'];

const DEFAULT_CONFIG = {
  tiers: [
    { key: 'BRONZE', name: 'Bronze', minGatePercent: 100, bonusPercent: 0, color: 'amber' },
    { key: 'SILVER', name: 'Silver', minGatePercent: 130, bonusPercent: 10, color: 'slate' },
    { key: 'GOLD', name: 'Gold', minGatePercent: 175, bonusPercent: 20, color: 'yellow' }
  ],
  roles: {
    AGENT: {
      label: 'Sales Agent',
      enabled: true,
      monthlyGate: 20,
      quarterlyGate: 60,
      rules: {
        LEAD_FOLLOWUP: { enabled: true, points: 1, dailyCap: 3, label: 'Lead Follow-up', description: 'Points per lead follow-up logged' },
        DEAL_CREATED: { enabled: true, points: 2, dailyCap: 4, label: 'Deal Qualified', description: 'Points when creating a sales deal from a lead' },
        QUOTE_SENT: { enabled: true, points: 1, dailyCap: 5, label: 'Quote Shared', description: 'Points when marking a quotation as sent' },
        QUOTE_HIGH_MARGIN: { enabled: true, points: 2, threshold: 20, label: 'Healthy Margin Quote Accepted', description: 'Bonus when accepted quote margin meets threshold (%). Every item needs a cost' },
        POC_COMPLETED: { enabled: true, points: 3, label: 'POC Completed', description: 'Points when completing a Proof of Concept' },
        ORDER_CLOSED: { enabled: true, points: 5, label: 'Sales Order Closed', description: 'Points when converting an accepted quote to a Sales Order' },
        ORDER_HIGH_VALUE: { enabled: true, points: 3, threshold: 10000, label: 'High-Value Order Bonus', description: 'Extra stars when closed Sales Order meets value threshold' },
        AMC_ACTIVATED: { enabled: true, points: 4, label: 'AMC Contract Activated', description: 'Points when an AMC contract becomes active' }
      }
    },
    ENGINEER: {
      label: 'Service Engineer',
      enabled: true,
      monthlyGate: 15,
      quarterlyGate: 45,
      rules: {
        VISIT_COMPLETED: { enabled: true, points: 2, dailyCap: 6, label: 'Field Visit Completed', description: 'Points per completed field service visit' },
        VISIT_SIGNED: { enabled: true, points: 2, dailyCap: 6, label: 'Customer-Signed Visit', description: 'Bonus when visit checkout includes customer signature' },
        TICKET_RESOLVED: { enabled: true, points: 2, dailyCap: 6, label: 'Ticket Resolved', description: 'Points when resolving an assigned support ticket' },
        TICKET_RESOLVED_SLA: { enabled: true, points: 1, dailyCap: 6, label: 'Within SLA Bonus', description: 'Bonus when ticket is resolved before SLA deadline' },
        ORDER_EXECUTION_STAGE: { enabled: true, points: 1, dailyCap: 4, label: 'Execution Stage Done', description: 'Points per completed order execution stage' }
      }
    },
    EXTERNAL_ENGINEER: {
      label: 'External Engineer',
      enabled: true,
      monthlyGate: 10,
      quarterlyGate: 30,
      rules: {
        VISIT_COMPLETED: { enabled: true, points: 2, dailyCap: 6, label: 'Field Visit Completed', description: 'Points per completed field service visit' },
        VISIT_SIGNED: { enabled: true, points: 2, dailyCap: 6, label: 'Customer-Signed Visit', description: 'Bonus when visit checkout includes customer signature' },
        TICKET_RESOLVED: { enabled: true, points: 2, dailyCap: 6, label: 'Ticket Resolved', description: 'Points when resolving an assigned support ticket' },
        TICKET_RESOLVED_SLA: { enabled: true, points: 1, dailyCap: 6, label: 'Within SLA Bonus', description: 'Bonus when ticket is resolved before SLA deadline' }
      }
    },
    MANAGER: {
      label: 'Manager',
      enabled: true,
      monthlyGate: 15,
      quarterlyGate: 45,
      rules: {
        QUOTE_APPROVED: { enabled: true, points: 1, dailyCap: 6, label: 'Quote Reviewed & Approved', description: 'Points per quotation approval processed' },
        CUSTOMER_APPROVED: { enabled: true, points: 1, dailyCap: 6, label: 'Customer Approved', description: 'Points when approving a customer account' },
        DEAL_CREATED: { enabled: true, points: 2, dailyCap: 4, label: 'Deal Qualified', description: 'Points when creating a sales deal' },
        ORDER_CLOSED: { enabled: true, points: 4, label: 'Sales Order Closed', description: 'Points when closing a sales order' },
        ORDER_EXECUTION_STAGE: { enabled: true, points: 1, dailyCap: 5, label: 'Execution Stage Done', description: 'Points per completed order execution stage' },
        AMC_ACTIVATED: { enabled: true, points: 3, label: 'AMC Contract Activated', description: 'Points when activating an AMC contract' },
        TICKET_RESOLVED: { enabled: true, points: 1, dailyCap: 4, label: 'Ticket Resolved', description: 'Points when resolving a support ticket' }
      }
    },
    ADMIN: {
      label: 'Branch Admin',
      enabled: true,
      monthlyGate: 12,
      quarterlyGate: 36,
      rules: {
        QUOTE_APPROVED: { enabled: true, points: 1, dailyCap: 6, label: 'Quote Reviewed & Approved', description: 'Points per quotation approval processed' },
        CUSTOMER_APPROVED: { enabled: true, points: 1, dailyCap: 6, label: 'Customer Approved', description: 'Points when approving a customer account' },
        ORDER_CLOSED: { enabled: true, points: 3, label: 'Sales Order Closed', description: 'Points when closing a sales order' },
        ORDER_EXECUTION_STAGE: { enabled: true, points: 1, dailyCap: 5, label: 'Execution Stage Done', description: 'Points per completed order execution stage' },
        AMC_ACTIVATED: { enabled: true, points: 3, label: 'AMC Contract Activated', description: 'Points when activating an AMC contract' },
        TICKET_RESOLVED: { enabled: true, points: 1, dailyCap: 4, label: 'Ticket Resolved', description: 'Points when resolving a support ticket' }
      }
    },
    SUPER: {
      label: 'Super Admin',
      enabled: true,
      monthlyGate: 10,
      quarterlyGate: 30,
      rules: {
        QUOTE_APPROVED: { enabled: true, points: 1, dailyCap: 6, label: 'Quote Reviewed & Approved', description: 'Points per quotation approval processed' },
        CUSTOMER_APPROVED: { enabled: true, points: 1, dailyCap: 6, label: 'Customer Approved', description: 'Points when approving a customer account' },
        ORDER_CLOSED: { enabled: true, points: 3, label: 'Sales Order Closed', description: 'Points when closing a sales order' },
        AMC_ACTIVATED: { enabled: true, points: 3, label: 'AMC Contract Activated', description: 'Points when activating an AMC contract' }
      }
    }
  }
};

// Calendar helpers in Asia/Dubai (+04:00) so monthly and quarterly borders match business days.
function dubaiParts(date = new Date()) {
  const shifted = new Date(date.getTime() + 4 * 3600000);
  const year = shifted.getUTCFullYear();
  const month = shifted.getUTCMonth() + 1;
  const day = shifted.getUTCDate();
  const quarter = Math.ceil(month / 3);
  return { year, month, day, quarter };
}

function monthKeyFor(date = new Date()) {
  const { year, month } = dubaiParts(date);
  return `${year}-${String(month).padStart(2, '0')}`;
}

function quarterKeyFor(date = new Date()) {
  const { year, quarter } = dubaiParts(date);
  return `${year}-Q${quarter}`;
}

function quarterFromMonth(monthKey) {
  if (!isValidMonthKey(monthKey)) fail('Invalid month format (expected YYYY-MM)');
  const [y, m] = monthKey.split('-').map(Number);
  return `${y}-Q${Math.ceil(m / 3)}`;
}

function monthsInQuarter(quarterKey) {
  if (!isValidQuarterKey(quarterKey)) fail('Invalid quarter format (expected YYYY-Q1..Q4)');
  const [y, qPart] = quarterKey.split('-Q');
  const q = Number(qPart);
  const startMonth = (q - 1) * 3 + 1;
  return [0, 1, 2].map(i => `${y}-${String(startMonth + i).padStart(2, '0')}`);
}

function dubaiDayBounds(date = new Date()) {
  const { year, month, day } = dubaiParts(date);
  const start = new Date(`${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}T00:00:00+04:00`);
  const end = new Date(start.getTime() + 86400000);
  return { start, end };
}

function isValidQuarterKey(q) {
  return typeof q === 'string' && /^\d{4}-Q[1-4]$/.test(q);
}

function isValidMonthKey(m) {
  return typeof m === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(m);
}

function normalizeConfig(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const tiers = Array.isArray(src.tiers) && src.tiers.length
    ? src.tiers
        .map((t, idx) => ({
          key: String(t.key || `TIER_${idx + 1}`).toUpperCase().replace(/[^A-Z0-9_]/g, '_').slice(0, 24),
          name: String(t.name || `Tier ${idx + 1}`).trim().slice(0, 40),
          minGatePercent: Math.max(100, Math.min(1000, Math.round(Number(t.minGatePercent ?? 100)))),
          bonusPercent: Math.max(0, Math.min(500, Math.round(Number(t.bonusPercent ?? 0) * 100) / 100)),
          color: ['amber', 'slate', 'yellow', 'indigo', 'emerald'].includes(t.color) ? t.color : 'indigo'
        }))
        .sort((a, b) => a.minGatePercent - b.minGatePercent)
    : DEFAULT_CONFIG.tiers.map(t => ({ ...t }));

  const roles = {};
  for (const roleKey of ROLES) {
    const defRole = DEFAULT_CONFIG.roles[roleKey];
    const inRole = src.roles?.[roleKey] || {};
    const rules = {};
    for (const [ruleKey, defRule] of Object.entries(defRole.rules)) {
      const inRule = inRole.rules?.[ruleKey] || {};
      rules[ruleKey] = {
        ...defRule,
        enabled: inRule.enabled !== undefined ? Boolean(inRule.enabled) : defRule.enabled,
        points: inRule.points !== undefined ? Math.max(0, Math.min(100, Math.round(Number(inRule.points) || 0))) : defRule.points,
        ...(defRule.dailyCap !== undefined ? {
          dailyCap: inRule.dailyCap !== undefined ? Math.max(0, Math.min(500, Math.round(Number(inRule.dailyCap) || 0))) : defRule.dailyCap
        } : {}),
        ...(defRule.threshold !== undefined ? {
          threshold: inRule.threshold !== undefined ? Math.max(0, Number(inRule.threshold) || 0) : defRule.threshold
        } : {})
      };
    }
    const monthlyGate = inRole.monthlyGate !== undefined ? Math.max(0, Math.min(1000, Math.round(Number(inRole.monthlyGate) || 0))) : defRole.monthlyGate;
    const quarterlyGate = inRole.quarterlyGate !== undefined ? Math.max(0, Math.min(3000, Math.round(Number(inRole.quarterlyGate) || 0))) : defRole.quarterlyGate;
    roles[roleKey] = {
      label: defRole.label,
      enabled: inRole.enabled !== undefined ? Boolean(inRole.enabled) : defRole.enabled,
      monthlyGate,
      quarterlyGate,
      rules
    };
  }
  return { tiers, roles };
}

async function getConfig() {
  const row = await prisma.settings.findUnique({ where: { key: CONFIG_KEY } });
  if (!row?.value) return normalizeConfig(null);
  try {
    return normalizeConfig(JSON.parse(row.value));
  } catch {
    return normalizeConfig(null);
  }
}

async function saveConfig(input, user) {
  if (!['SUPER', 'ADMIN'].includes(user.role)) {
    const perms = await require('./privilege.service').getUserPermissions(user.id);
    if (!perms.effectivePermissions?.settings?.edit_general) fail('Settings permission required', 403);
  }
  const normalized = normalizeConfig(input);
  await prisma.settings.upsert({
    where: { key: CONFIG_KEY },
    create: { key: CONFIG_KEY, value: JSON.stringify(normalized) },
    update: { value: JSON.stringify(normalized) }
  });
  return normalized;
}

function evaluateTier(totalStars, roleConfig, tiers) {
  if (!roleConfig || roleConfig.enabled === false) {
    return { eligible: false, tierKey: null, tierName: 'Not Participating', bonusPercent: 0, color: 'slate' };
  }
  const qGate = Number(roleConfig.quarterlyGate || 0);
  const eligible = totalStars >= qGate;
  if (!eligible) {
    return { eligible: false, tierKey: null, tierName: 'Not Eligible', bonusPercent: 0, color: 'rose' };
  }
  const sortedDesc = [...(tiers || [])].sort((a, b) => b.minGatePercent - a.minGatePercent);
  const matched = sortedDesc.find(t => totalStars >= Math.ceil((qGate * t.minGatePercent) / 100));
  if (!matched) {
    return { eligible: true, tierKey: 'ELIGIBLE', tierName: 'Eligible', bonusPercent: 0, color: 'emerald' };
  }
  return { eligible: true, tierKey: matched.key, tierName: matched.name, bonusPercent: matched.bonusPercent, color: matched.color };
}

async function isQuarterLocked(quarterKey, branchId) {
  const locks = await prisma.incentivequarter.findMany({
    where: { quarterKey, status: 'FINALIZED', branchId: { in: ['ALL', branchId || 'branch_default'] } }
  });
  return locks[0] || null;
}

// Award stars for an automated CRM event; idempotent by dedupeKey and guarded by daily caps.
async function awardForEvent({ userId, role, branchId, ruleKey, title, sourceType, sourceId, dedupeKey, metricValue = null, now = new Date() }) {
  if (!userId || !ruleKey) return null;

  let userRecord = null;
  if (!role || !branchId) {
    userRecord = await prisma.user.findUnique({ where: { id: userId }, select: { id: true, role: true, branchId: true, isActive: true } });
    if (!userRecord || !userRecord.isActive) return null;
  }
  const effectiveRole = role || userRecord.role;
  const effectiveBranchId = branchId || userRecord.branchId || 'branch_default';

  const config = await getConfig();
  const roleCfg = config.roles[effectiveRole];
  if (!roleCfg || !roleCfg.enabled) return null;

  const rule = roleCfg.rules?.[ruleKey];
  if (!rule || !rule.enabled || !rule.points || rule.points <= 0) return null;
  if (rule.threshold !== undefined && Number(metricValue ?? 0) < Number(rule.threshold)) return null;

  const monthKey = monthKeyFor(now);
  const quarterKey = quarterKeyFor(now);

  if (await isQuarterLocked(quarterKey, effectiveBranchId)) return null;

  if (dedupeKey) {
    const existing = await prisma.starentry.findUnique({ where: { dedupeKey } });
    if (existing) return null;
  }

  let points = Number(rule.points);
  if (rule.dailyCap && rule.dailyCap > 0) {
    const { start, end } = dubaiDayBounds(now);
    const agg = await prisma.starentry.aggregate({
      where: { userId, ruleKey, points: { gt: 0 }, createdAt: { gte: start, lt: end } },
      _sum: { points: true }
    });
    const earnedToday = Number(agg._sum?.points || 0);
    const remaining = Math.max(0, rule.dailyCap - earnedToday);
    points = Math.min(points, remaining);
    if (points <= 0) return null;
  }

  try {
    return await prisma.starentry.create({
      data: {
        userId,
        branchId: effectiveBranchId,
        role: effectiveRole,
        monthKey,
        quarterKey,
        ruleKey,
        points,
        title: String(title || rule.label).slice(0, 180),
        sourceType: sourceType || null,
        sourceId: sourceId || null,
        dedupeKey: dedupeKey || null,
        createdAt: now // same clock as the daily-cap check above
      }
    });
  } catch (err) {
    if (err.code === 'P2002') return null;
    throw err;
  }
}

// Reverse previously awarded stars when a quote/order is recalled, rejected, or cancelled.
async function reverseForEvent({ dedupeKey, reverseKey, title, now = new Date() }) {
  if (!dedupeKey || !reverseKey) return null;
  const original = await prisma.starentry.findUnique({ where: { dedupeKey } });
  if (!original || original.points <= 0) return null;
  if (await isQuarterLocked(original.quarterKey, original.branchId)) return null;
  const alreadyReversed = await prisma.starentry.findUnique({ where: { dedupeKey: reverseKey } });
  if (alreadyReversed) return null;

  try {
    return await prisma.starentry.create({
      data: {
        userId: original.userId,
        branchId: original.branchId,
        role: original.role,
        monthKey: monthKeyFor(now),
        quarterKey: original.quarterKey,
        ruleKey: original.ruleKey,
        points: -original.points,
        title: String(title || `Reversed: ${original.title}`).slice(0, 180),
        sourceType: original.sourceType,
        sourceId: original.sourceId,
        dedupeKey: reverseKey
      }
    });
  } catch (err) {
    if (err.code === 'P2002') return null;
    throw err;
  }
}

async function awardSafe(payload) {
  try { return await awardForEvent(payload); }
  catch (err) { console.error('[IncentiveStars] award error:', err.message); return null; }
}

async function reverseSafe(payload) {
  try { return await reverseForEvent(payload); }
  catch (err) { console.error('[IncentiveStars] reverse error:', err.message); return null; }
}

function resolveScopeBranch(requestingUser, queryBranchId, req) {
  const bFilter = branchFilter(requestingUser, req);
  if (queryBranchId && queryBranchId !== 'ALL') {
    if (requestingUser.role !== 'SUPER') {
      const allowed = new Set([requestingUser.branchId, ...(requestingUser.allowedBranches || []).map(b => b.branchId)].filter(Boolean));
      if (!allowed.has(queryBranchId)) fail('Branch access denied', 403);
    }
    return queryBranchId;
  }
  return bFilter.branchId || 'ALL';
}

async function buildQuarterSummary({ quarterKey, branchIdFilter, roleFilter, search }, config) {
  const months = monthsInQuarter(quarterKey);
  const userWhere = {
    isActive: true,
    ...(branchIdFilter && branchIdFilter !== 'ALL' ? { branchId: branchIdFilter } : {}),
    ...(roleFilter && ROLES.includes(roleFilter) ? { role: roleFilter } : {})
  };
  if (search) {
    userWhere.OR = [{ name: { contains: search } }, { email: { contains: search } }];
  }

  const users = await prisma.user.findMany({
    where: userWhere,
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      branchId: true,
      branch: { select: { id: true, name: true, code: true, color: true } }
    },
    orderBy: [{ name: 'asc' }]
  });

  const userIds = users.map(u => u.id);
  const entries = userIds.length
    ? await prisma.starentry.findMany({
        where: { quarterKey, userId: { in: userIds } },
        select: { userId: true, monthKey: true, points: true }
      })
    : [];

  const byUser = new Map();
  for (const e of entries) {
    if (!byUser.has(e.userId)) byUser.set(e.userId, { [months[0]]: 0, [months[1]]: 0, [months[2]]: 0, total: 0 });
    const bucket = byUser.get(e.userId);
    if (e.monthKey in bucket) bucket[e.monthKey] += e.points;
    bucket.total += e.points;
  }

  return users.map(u => {
    const roleCfg = config.roles[u.role] || { enabled: true, monthlyGate: 0, quarterlyGate: 0 };
    const counts = byUser.get(u.id) || { [months[0]]: 0, [months[1]]: 0, [months[2]]: 0, total: 0 };
    const m1 = Math.max(0, counts[months[0]]);
    const m2 = Math.max(0, counts[months[1]]);
    const m3 = Math.max(0, counts[months[2]]);
    const totalStars = Math.max(0, counts.total);
    const tier = evaluateTier(totalStars, roleCfg, config.tiers);
    return {
      userId: u.id,
      name: u.name,
      email: u.email,
      role: u.role,
      branchId: u.branchId || 'branch_default',
      branch: u.branch,
      months: { [months[0]]: m1, [months[1]]: m2, [months[2]]: m3 },
      m1,
      m2,
      m3,
      totalStars,
      monthlyGate: roleCfg.monthlyGate,
      quarterlyGate: roleCfg.quarterlyGate,
      remainingToGate: Math.max(0, roleCfg.quarterlyGate - totalStars),
      ...tier
    };
  });
}

async function getOverview(query = {}, requestingUser, req = null) {
  const quarterKey = isValidQuarterKey(query.quarter) ? query.quarter : quarterKeyFor();
  const months = monthsInQuarter(quarterKey);
  const config = await getConfig();
  const branchScope = resolveScopeBranch(requestingUser, query.branchId, req);
  const isLeader = ['SUPER', 'ADMIN', 'MANAGER'].includes(requestingUser.role);

  const lock = await prisma.incentivequarter.findFirst({
    where: {
      quarterKey,
      status: 'FINALIZED',
      branchId: { in: branchScope === 'ALL' ? ['ALL'] : ['ALL', branchScope] }
    },
    include: { finalizedBy: { select: { id: true, name: true } } },
    orderBy: { finalizedAt: 'desc' }
  });

  let rows;
  if (lock && Array.isArray(lock.summaryJson)) {
    rows = lock.summaryJson.filter(r => {
      if (branchScope !== 'ALL' && r.branchId !== branchScope) return false;
      if (query.role && r.role !== query.role) return false;
      if (query.search) {
        const q = String(query.search).toLowerCase();
        if (!`${r.name} ${r.email}`.toLowerCase().includes(q)) return false;
      }
      return true;
    });
  } else {
    rows = await buildQuarterSummary({
      quarterKey,
      branchIdFilter: branchScope,
      roleFilter: query.role,
      search: query.search
    }, config);
  }

  rows.sort((a, b) => b.totalStars - a.totalStars || a.name.localeCompare(b.name));

  const myRow = rows.find(r => r.userId === requestingUser.id)
    || (await buildQuarterSummary({ quarterKey, branchIdFilter: 'ALL', search: '' }, config)).find(r => r.userId === requestingUser.id)
    || null;

  const visibleRows = isLeader ? rows : (myRow ? [myRow] : []);
  const myIndex = rows.findIndex(r => r.userId === requestingUser.id);

  return {
    quarterKey,
    months,
    branchId: branchScope,
    isLeader,
    locked: Boolean(lock),
    lockInfo: lock ? {
      id: lock.id,
      quarterKey: lock.quarterKey,
      branchId: lock.branchId,
      finalizedAt: lock.finalizedAt,
      finalizedBy: lock.finalizedBy,
      notes: lock.notes
    } : null,
    tiers: config.tiers,
    myRow,
    myRank: myIndex >= 0 ? { rank: myIndex + 1, totalStaff: rows.length } : null,
    rows: visibleRows,
    stats: {
      totalStaff: visibleRows.length,
      eligibleCount: visibleRows.filter(r => r.eligible).length,
      totalStars: visibleRows.reduce((s, r) => s + r.totalStars, 0)
    }
  };
}

async function getMySummary(query = {}, requestingUser) {
  const now = new Date();
  const currentMonthKey = monthKeyFor(now);
  const currentQuarterKey = isValidQuarterKey(query.quarter) ? query.quarter : quarterKeyFor(now);
  const months = monthsInQuarter(currentQuarterKey);
  const config = await getConfig();
  const roleCfg = config.roles[requestingUser.role] || DEFAULT_CONFIG.roles.AGENT;

  const [monthAgg, quarterEntries] = await Promise.all([
    prisma.starentry.aggregate({
      where: { userId: requestingUser.id, monthKey: currentMonthKey },
      _sum: { points: true }
    }),
    prisma.starentry.findMany({
      where: { userId: requestingUser.id, quarterKey: currentQuarterKey },
      orderBy: { createdAt: 'desc' },
      take: 30,
      include: { awardedBy: { select: { id: true, name: true } } }
    })
  ]);

  const allQuarterSum = await prisma.starentry.aggregate({
    where: { userId: requestingUser.id, quarterKey: currentQuarterKey },
    _sum: { points: true }
  });

  const monthStars = Math.max(0, Number(monthAgg._sum?.points || 0));
  const quarterStars = Math.max(0, Number(allQuarterSum._sum?.points || 0));
  const tier = evaluateTier(quarterStars, roleCfg, config.tiers);

  return {
    currentMonthKey,
    quarterKey: currentQuarterKey,
    months,
    role: requestingUser.role,
    roleLabel: roleCfg.label,
    monthStars,
    monthlyGate: roleCfg.monthlyGate,
    monthlyMet: monthStars >= roleCfg.monthlyGate,
    quarterStars,
    quarterlyGate: roleCfg.quarterlyGate,
    ...tier,
    tiers: config.tiers,
    rules: Object.entries(roleCfg.rules || {}).map(([key, rule]) => ({ key, ...rule })),
    recentEntries: quarterEntries
  };
}

async function getLedger(query = {}, requestingUser) {
  const quarterKey = isValidQuarterKey(query.quarter) ? query.quarter : quarterKeyFor();
  const isLeader = ['SUPER', 'ADMIN', 'MANAGER'].includes(requestingUser.role);
  const targetUserId = isLeader && query.userId ? String(query.userId) : requestingUser.id;

  if (targetUserId !== requestingUser.id) {
    const target = await prisma.user.findUnique({ where: { id: targetUserId }, select: { branchId: true } });
    if (!target) fail('User not found', 404);
    if (requestingUser.role !== 'SUPER') {
      const allowed = new Set([requestingUser.branchId, ...(requestingUser.allowedBranches || []).map(b => b.branchId)].filter(Boolean));
      if (target.branchId && !allowed.has(target.branchId)) fail('Branch access denied', 403);
    }
  }

  const page = Math.max(1, Number(query.page || 1));
  const limit = Math.min(100, Math.max(1, Number(query.limit || 50)));
  const where = {
    userId: targetUserId,
    quarterKey,
    ...(isValidMonthKey(query.monthKey) ? { monthKey: query.monthKey } : {})
  };

  const [entries, total] = await Promise.all([
    prisma.starentry.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
      include: { awardedBy: { select: { id: true, name: true } } }
    }),
    prisma.starentry.count({ where })
  ]);

  return { entries, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } };
}

async function addManualAdjustment(input, requestingUser) {
  if (!['SUPER', 'ADMIN', 'MANAGER'].includes(requestingUser.role)) {
    fail('Only Managers or Admins can manually adjust stars', 403);
  }
  const userId = String(input?.userId || '').trim();
  const points = Math.round(Number(input?.points));
  const note = String(input?.note || '').trim();
  const monthKey = isValidMonthKey(input?.monthKey) ? input.monthKey : monthKeyFor();
  const quarterKey = quarterFromMonth(monthKey);

  if (!userId) fail('Select a staff member');
  if (!Number.isInteger(points) || points === 0 || points < -25 || points > 25) {
    fail('Points adjustment must be a non-zero integer between -25 and 25');
  }
  if (!note || note.length < 3) fail('Provide a reason note for manual star adjustments');

  const target = await prisma.user.findUnique({ where: { id: userId }, select: { id: true, name: true, role: true, branchId: true, isActive: true } });
  if (!target || !target.isActive) fail('Active staff member not found', 404);

  const branchId = target.branchId || 'branch_default';
  if (requestingUser.role !== 'SUPER') {
    const allowed = new Set([requestingUser.branchId, ...(requestingUser.allowedBranches || []).map(b => b.branchId)].filter(Boolean));
    if (!allowed.has(branchId)) fail('Branch access denied', 403);
  }

  if (await isQuarterLocked(quarterKey, branchId)) {
    fail(`Quarter ${quarterKey} is finalized. Reopen it before adjusting stars.`, 409);
  }

  return prisma.starentry.create({
    data: {
      userId: target.id,
      branchId,
      role: target.role,
      monthKey,
      quarterKey,
      ruleKey: 'MANUAL_ADJUSTMENT',
      points,
      title: `${points > 0 ? 'Bonus' : 'Deduction'}: ${note}`.slice(0, 180),
      sourceType: 'MANUAL',
      awardedById: requestingUser.id,
      note
    },
    include: { awardedBy: { select: { id: true, name: true } } }
  });
}

async function finalizeQuarter(input, requestingUser, req = null) {
  if (!['SUPER', 'ADMIN'].includes(requestingUser.role)) {
    fail('Only Admins can finalize a quarter', 403);
  }
  const quarterKey = isValidQuarterKey(input?.quarterKey) ? input.quarterKey : quarterKeyFor();
  const branchScope = input?.branchId && input.branchId !== 'ALL'
    ? resolveScopeBranch(requestingUser, input.branchId, req)
    : (requestingUser.role === 'SUPER' ? 'ALL' : getBranchId(requestingUser, req));

  const config = await getConfig();
  const rows = await buildQuarterSummary({ quarterKey, branchIdFilter: branchScope }, config);

  return prisma.incentivequarter.upsert({
    where: { quarterKey_branchId: { quarterKey, branchId: branchScope } },
    create: {
      quarterKey,
      branchId: branchScope,
      status: 'FINALIZED',
      finalizedById: requestingUser.id,
      notes: input?.notes ? String(input.notes).trim().slice(0, 1000) : null,
      summaryJson: rows
    },
    update: {
      status: 'FINALIZED',
      finalizedById: requestingUser.id,
      finalizedAt: new Date(),
      notes: input?.notes ? String(input.notes).trim().slice(0, 1000) : null,
      summaryJson: rows
    },
    include: { finalizedBy: { select: { id: true, name: true } } }
  });
}

async function reopenQuarter(input, requestingUser, req = null) {
  if (!['SUPER', 'ADMIN'].includes(requestingUser.role)) {
    fail('Only Admins can reopen a finalized quarter', 403);
  }
  const quarterKey = isValidQuarterKey(input?.quarterKey) ? input.quarterKey : quarterKeyFor();
  const branchScope = input?.branchId && input.branchId !== 'ALL'
    ? resolveScopeBranch(requestingUser, input.branchId, req)
    : (requestingUser.role === 'SUPER' ? 'ALL' : getBranchId(requestingUser, req));

  await prisma.incentivequarter.deleteMany({ where: { quarterKey, branchId: branchScope } });
  return { quarterKey, branchId: branchScope, reopened: true };
}

module.exports = {
  ROLES,
  DEFAULT_CONFIG,
  monthKeyFor,
  quarterKeyFor,
  quarterFromMonth,
  monthsInQuarter,
  normalizeConfig,
  evaluateTier,
  getConfig,
  saveConfig,
  awardForEvent,
  reverseForEvent,
  awardSafe,
  reverseSafe,
  getOverview,
  getMySummary,
  getLedger,
  addManualAdjustment,
  finalizeQuarter,
  reopenQuarter
};
