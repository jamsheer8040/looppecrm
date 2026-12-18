const { test } = require('node:test');
const assert = require('node:assert/strict');
const loadModule = require('./helpers/load-module');

function createHarness() {
  const settingsMap = new Map();
  const entries = [];
  const quarters = [];
  const users = [
    { id: 'u_agent', name: 'Amina Sales', email: 'amina@loope.local', role: 'AGENT', branchId: 'b1', isActive: true, branch: { id: 'b1', name: 'HQ', code: 'HQ', color: '#6366F1' } },
    { id: 'u_eng', name: 'Bilal Tech', email: 'bilal@loope.local', role: 'ENGINEER', branchId: 'b1', isActive: true, branch: { id: 'b1', name: 'HQ', code: 'HQ', color: '#6366F1' } },
    { id: 'u_admin', name: 'Omar Admin', email: 'omar@loope.local', role: 'ADMIN', branchId: 'b1', isActive: true, branch: { id: 'b1', name: 'HQ', code: 'HQ', color: '#6366F1' } }
  ];

  const db = {
    settings: {
      findUnique: async ({ where }) => settingsMap.get(where.key) || null,
      upsert: async ({ where, create, update }) => {
        const next = settingsMap.has(where.key) ? { ...settingsMap.get(where.key), ...update } : create;
        settingsMap.set(where.key, next);
        return next;
      }
    },
    user: {
      findUnique: async ({ where }) => users.find(u => u.id === where.id) || null,
      findMany: async ({ where }) => users.filter(u => (!where.branchId || u.branchId === where.branchId) && (!where.role || u.role === where.role))
    },
    starentry: {
      findUnique: async ({ where }) => entries.find(e => e.dedupeKey === where.dedupeKey) || null,
      findMany: async ({ where }) => entries.filter(e =>
        (!where.quarterKey || e.quarterKey === where.quarterKey) &&
        (!where.userId || (typeof where.userId === 'string' ? e.userId === where.userId : where.userId.in.includes(e.userId))) &&
        (!where.monthKey || e.monthKey === where.monthKey)
      ),
      count: async ({ where }) => entries.filter(e => (!where.userId || e.userId === where.userId) && (!where.quarterKey || e.quarterKey === where.quarterKey)).length,
      aggregate: async ({ where }) => {
        const sum = entries
          .filter(e =>
            (!where.userId || e.userId === where.userId) &&
            (!where.ruleKey || e.ruleKey === where.ruleKey) &&
            (!where.monthKey || e.monthKey === where.monthKey) &&
            (!where.quarterKey || e.quarterKey === where.quarterKey) &&
            (!where.points?.gt || e.points > where.points.gt) &&
            (!where.createdAt || (e.createdAt >= where.createdAt.gte && e.createdAt < where.createdAt.lt))
          )
          .reduce((s, e) => s + e.points, 0);
        return { _sum: { points: sum } };
      },
      create: async ({ data }) => {
        if (data.dedupeKey && entries.some(e => e.dedupeKey === data.dedupeKey)) {
          const err = new Error('Unique'); err.code = 'P2002'; throw err;
        }
        const row = { id: `se_${entries.length + 1}`, createdAt: new Date(), ...data };
        entries.push(row);
        return row;
      }
    },
    incentivequarter: {
      findMany: async ({ where }) => quarters.filter(q =>
        q.quarterKey === where.quarterKey &&
        (!where.status || q.status === where.status) &&
        (!where.branchId?.in || where.branchId.in.includes(q.branchId))
      ),
      findFirst: async ({ where }) => quarters.find(q =>
        q.quarterKey === where.quarterKey &&
        (!where.status || q.status === where.status) &&
        (!where.branchId?.in || where.branchId.in.includes(q.branchId))
      ) || null,
      upsert: async ({ where, create, update }) => {
        const idx = quarters.findIndex(q => q.quarterKey === where.quarterKey_branchId.quarterKey && q.branchId === where.quarterKey_branchId.branchId);
        const next = idx >= 0 ? { ...quarters[idx], ...update } : { id: `iq_${quarters.length + 1}`, finalizedAt: new Date(), ...create };
        if (idx >= 0) quarters[idx] = next; else quarters.push(next);
        return next;
      },
      deleteMany: async ({ where }) => {
        for (let i = quarters.length - 1; i >= 0; i--) {
          if (quarters[i].quarterKey === where.quarterKey && quarters[i].branchId === where.branchId) quarters.splice(i, 1);
        }
      }
    }
  };

  const service = loadModule('src/services/incentiveStars.service.js', {
    '@prisma/client': { PrismaClient: class { constructor() { return db; } } }
  });
  return { service, entries, quarters, users };
}

test('Per-role star criteria, daily caps, thresholds, dedupe, and reversals work cleanly', async () => {
  const { service, entries } = createHarness();
  const now = new Date('2026-12-03T10:00:00+04:00');

  // Agent daily cap for LEAD_FOLLOWUP defaults to 3
  for (let i = 1; i <= 5; i++) {
    await service.awardForEvent({ userId: 'u_agent', ruleKey: 'LEAD_FOLLOWUP', dedupeKey: `LEAD_FOLLOWUP:f${i}`, title: `F${i}`, now });
  }
  assert.equal(entries.filter(e => e.userId === 'u_agent').reduce((s, e) => s + e.points, 0), 3);

  // Dedupe prevents double awarding same quote
  await service.awardForEvent({ userId: 'u_agent', ruleKey: 'QUOTE_HIGH_MARGIN', metricValue: 25, dedupeKey: 'QUOTE_HIGH_MARGIN:q1', title: 'Q1 margin', now });
  await service.awardForEvent({ userId: 'u_agent', ruleKey: 'QUOTE_HIGH_MARGIN', metricValue: 25, dedupeKey: 'QUOTE_HIGH_MARGIN:q1', title: 'Q1 margin', now });
  assert.equal(entries.filter(e => e.dedupeKey === 'QUOTE_HIGH_MARGIN:q1').length, 1);

  // Margin below threshold (20%) earns 0
  const low = await service.awardForEvent({ userId: 'u_agent', ruleKey: 'QUOTE_HIGH_MARGIN', metricValue: 12, dedupeKey: 'QUOTE_HIGH_MARGIN:q_low', title: 'Low margin', now });
  assert.equal(low, null);

  // Engineer receives ENGINEER rule, not AGENT LEAD_FOLLOWUP
  const engFollowUp = await service.awardForEvent({ userId: 'u_eng', ruleKey: 'LEAD_FOLLOWUP', dedupeKey: 'LEAD_FOLLOWUP:eng', title: 'No', now });
  const engVisit = await service.awardForEvent({ userId: 'u_eng', ruleKey: 'VISIT_COMPLETED', dedupeKey: 'VISIT_COMPLETED:v1', title: 'Visit 1', now });
  assert.equal(engFollowUp, null);
  assert.equal(engVisit.points, 2);

  // Reversing quote stars offsets prior points
  await service.reverseForEvent({ dedupeKey: 'QUOTE_HIGH_MARGIN:q1', reverseKey: 'REVERSE_QUOTE_HIGH_MARGIN:q1', title: 'Recalled', now });
  const agentTotal = entries.filter(e => e.userId === 'u_agent').reduce((s, e) => s + e.points, 0);
  assert.equal(agentTotal, 3);
});

test('Configurable gates, Option B quarterly total evaluation, tiers, and quarter finalization lock work', async () => {
  const { service } = createHarness();
  const cfg = await service.getConfig();
  cfg.roles.AGENT.monthlyGate = 10;
  cfg.roles.AGENT.quarterlyGate = 10;
  cfg.tiers[0].bonusPercent = 5;
  await service.saveConfig(cfg, { id: 'u_admin', role: 'ADMIN' });

  // Zero in Oct & Nov, 14 in Dec => cumulative 14 >= gate 10 => Option B Eligible + Silver (14 >= ceil(10 * 1.3))
  await service.addManualAdjustment({ userId: 'u_agent', points: 14, monthKey: '2026-12', note: 'Strong December close' }, { id: 'u_admin', role: 'ADMIN', branchId: 'b1' });
  const ov = await service.getOverview({ quarter: '2026-Q4', branchId: 'b1' }, { id: 'u_admin', role: 'ADMIN', branchId: 'b1' });
  const agentRow = ov.rows.find(r => r.userId === 'u_agent');
  assert.equal(agentRow.eligible, true);
  assert.equal(agentRow.tierName, 'Silver');
  assert.equal(agentRow.bonusPercent, 10);

  // Finalizing locks quarter against manual adjustments and automated entries
  await service.finalizeQuarter({ quarterKey: '2026-Q4', branchId: 'b1', notes: 'Approved Q4' }, { id: 'u_admin', role: 'ADMIN', branchId: 'b1' });
  await assert.rejects(
    service.addManualAdjustment({ userId: 'u_agent', points: 2, monthKey: '2026-12', note: 'Late' }, { id: 'u_admin', role: 'ADMIN', branchId: 'b1' }),
    { statusCode: 409 }
  );

  const lockedOv = await service.getOverview({ quarter: '2026-Q4', branchId: 'b1' }, { id: 'u_admin', role: 'ADMIN', branchId: 'b1' });
  assert.equal(lockedOv.locked, true);

  // Changing gate later does not alter locked snapshot; reopening unlocks editing
  cfg.roles.AGENT.quarterlyGate = 100;
  await service.saveConfig(cfg, { id: 'u_admin', role: 'ADMIN' });
  const stillLocked = await service.getOverview({ quarter: '2026-Q4', branchId: 'b1' }, { id: 'u_admin', role: 'ADMIN', branchId: 'b1' });
  assert.equal(stillLocked.rows.find(r => r.userId === 'u_agent').eligible, true);

  await service.reopenQuarter({ quarterKey: '2026-Q4', branchId: 'b1' }, { id: 'u_admin', role: 'ADMIN', branchId: 'b1' });
  const reopenedOv = await service.getOverview({ quarter: '2026-Q4', branchId: 'b1' }, { id: 'u_admin', role: 'ADMIN', branchId: 'b1' });
  assert.equal(reopenedOv.locked, false);
  assert.equal(reopenedOv.rows.find(r => r.userId === 'u_agent').eligible, false);
});
