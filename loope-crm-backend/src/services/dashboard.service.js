const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const { branchFilter, resolveActiveBranchId } = require('../utils/branchScope');
const { loadMoney } = require('../utils/branchCurrency');
const { MARGIN_SELECT, marginSummary } = require('../utils/orderMargin');

// Same rule as the app: the "View Financial Amounts & Margins" privilege.
async function canViewFinancials(user) {
  if (['SUPER', 'ADMIN', 'MANAGER'].includes(user.role)) return true;
  if (['ENGINEER', 'EXTERNAL_ENGINEER'].includes(user.role)) return false;
  const { effectivePermissions } = await require('./privilege.service').getUserPermissions(user.id);
  return effectivePermissions?.orders?.view_financials === true;
}

const DUBAI_OFFSET_MS = 4 * 3600000;
const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function dubaiNowParts(now = new Date()) {
  const shifted = new Date(now.getTime() + DUBAI_OFFSET_MS);
  const year = shifted.getUTCFullYear();
  const month = shifted.getUTCMonth() + 1;
  const quarter = Math.ceil(month / 3);
  return { year, month, quarter };
}

function resolvePeriodWindow(rawPeriod, rawAnchor, now = new Date()) {
  const normalized = String(rawPeriod || 'ALL').trim().toUpperCase();
  const type = normalized === 'MONTH' || normalized === 'MONTHLY' ? 'MONTHLY'
    : normalized === 'QUARTER' || normalized === 'QUARTERLY' ? 'QUARTERLY'
      : normalized === 'YEAR' || normalized === 'YEARLY' ? 'YEARLY'
        : normalized === 'ALL' ? 'ALL' : null;
  if (!type) throw { statusCode: 400, message: 'Use period=MONTHLY, QUARTERLY, YEARLY, or ALL' };
  if (type === 'ALL') return { type: 'ALL', anchor: null, label: 'All Time', start: null, end: null };

  const cur = dubaiNowParts(now);
  const anchorText = rawAnchor ? String(rawAnchor).trim() : '';

  if (type === 'MONTHLY') {
    const m = /^(\d{4})-(\d{2})$/.exec(anchorText);
    const y = m ? Number(m[1]) : cur.year;
    const mo = m ? Number(m[2]) : cur.month;
    if (mo < 1 || mo > 12) throw { statusCode: 400, message: 'Use YYYY-MM for monthly anchor' };
    return {
      type,
      anchor: `${y}-${String(mo).padStart(2, '0')}`,
      label: `${MONTH_NAMES[mo - 1]} ${y}`,
      start: new Date(Date.UTC(y, mo - 1, 1) - DUBAI_OFFSET_MS),
      end: new Date(Date.UTC(y, mo, 1) - DUBAI_OFFSET_MS)
    };
  }

  if (type === 'QUARTERLY') {
    const m = /^(\d{4})-Q([1-4])$/i.exec(anchorText);
    const y = m ? Number(m[1]) : cur.year;
    const q = m ? Number(m[2]) : cur.quarter;
    const startMonth = (q - 1) * 3;
    return {
      type,
      anchor: `${y}-Q${q}`,
      label: `Q${q} ${y}`,
      start: new Date(Date.UTC(y, startMonth, 1) - DUBAI_OFFSET_MS),
      end: new Date(Date.UTC(y, startMonth + 3, 1) - DUBAI_OFFSET_MS)
    };
  }

  const m = /^(\d{4})$/.exec(anchorText);
  const y = m ? Number(m[1]) : cur.year;
  return {
    type,
    anchor: String(y),
    label: String(y),
    start: new Date(Date.UTC(y, 0, 1) - DUBAI_OFFSET_MS),
    end: new Date(Date.UTC(y + 1, 0, 1) - DUBAI_OFFSET_MS)
  };
}

/**
 * Get Dashboard Summary
 */
const getSummary = async (requestingUser, req = null, options = {}) => {
  const isAgent = requestingUser.role === 'AGENT';
  const isEngineer = requestingUser.role === 'ENGINEER';
  const filter = branchFilter(requestingUser, req);
  const periodInfo = resolvePeriodWindow(
    options.period ?? req?.query?.period,
    options.anchor ?? req?.query?.anchor,
    options.now
  );
  const money = await loadMoney(prisma);
  const view = money.view(resolveActiveBranchId(requestingUser, req)); // all branches: in the company currency
  const createdFilter = periodInfo.start && periodInfo.end
    ? { createdAt: { gte: periodInfo.start, lt: periodInfo.end } }
    : {};

  
  const ownerWhere = { ...filter, ...createdFilter };
  if (isAgent) ownerWhere.ownerId = requestingUser.id;

  const assignedWhere = { ...filter };
  if (isAgent) {
    assignedWhere.assignedToId = requestingUser.id;
  } else if (isEngineer) {
    assignedWhere.OR = [
      { assignedToId: requestingUser.id },
      { assignedToId: null }
    ];
  }

  // 1. Lead Stats
  const leadStats = await prisma.lead.groupBy({
    by: ['status'],
    where: { ...assignedWhere, ...createdFilter },
    _count: { id: true }
  });

  const leads = {
    total: leadStats.reduce((acc, curr) => acc + curr._count.id, 0),
    new: leadStats.find(s => s.status === 'NEW')?._count.id || 0,
    contacted: leadStats.find(s => s.status === 'CONTACTED')?._count.id || 0,
    qualified: leadStats.find(s => s.status === 'QUALIFIED')?._count.id || 0,
    lost: leadStats.find(s => s.status === 'LOST')?._count.id || 0,
    followUp: leadStats.find(s => s.status === 'FOLLOW_UP')?._count.id || 0,
    archived: leadStats.find(s => s.status === 'ARCHIVED')?._count.id || 0
  };

  // 2. Deal Stats
  const dealAggr = await prisma.deal.groupBy({
    by: ['branchId'],
    where: ownerWhere,
    _count: { id: true },
    _sum: { value: true }
  });

  const dealStatusStats = await prisma.deal.groupBy({
    by: ['status'],
    where: ownerWhere,
    _count: { id: true }
  });

  // Calculate weighted value
  const dealsForWeighted = await prisma.deal.findMany({
    where: { ...ownerWhere, status: 'OPEN' },
    select: { branchId: true, value: true, probability: true }
  });

  const weightedValue = view.sum(dealsForWeighted, d => Number(d.value) * (d.probability / 100));

  const deals = {
    total: dealAggr.reduce((n, d) => n + d._count.id, 0),
    open: dealStatusStats.find(s => s.status === 'OPEN')?._count.id || 0,
    won: dealStatusStats.find(s => s.status === 'WON')?._count.id || 0,
    lost: dealStatusStats.find(s => s.status === 'LOST')?._count.id || 0,
    totalValue: view.sum(dealAggr, d => d._sum.value),
    weightedValue
  };

  // 3. Order Stats & Sales Performance
  const orderWhere = { 
    ...filter,
    ...createdFilter,
    ...(isAgent ? { AND: [{ OR: [{ assignedToId: requestingUser.id }, { deal: { ownerId: requestingUser.id } }, { quote: { OR: [{ createdById: requestingUser.id }, { assignedToId: requestingUser.id }] } }] }] } : {})
  };
  
  // Cancelled orders stay in the counts and lists but are not revenue.
  const revenueWhere = { ...orderWhere, status: { not: 'CANCELLED' } };

  const orderAggr = await prisma.salesorder.groupBy({
    by: ['branchId'],
    where: revenueWhere,
    _sum: { totalAmount: true }
  });

  const orderStatusStats = await prisma.salesorder.groupBy({
    by: ['status'],
    where: orderWhere,
    _count: { id: true }
  });

  const totalSales = view.sum(orderAggr, o => o._sum.totalAmount);

  const orderCount = orderStatusStats.reduce((sum, s) => sum + s._count.id, 0);

  // Margin comes from the costs on each order's quotation, for people allowed to see it
  const margin = await canViewFinancials(requestingUser)
    ? { marginVisible: true, ...marginSummary(await prisma.salesorder.findMany({ where: revenueWhere, select: MARGIN_SELECT }), view) }
    : { marginVisible: false };
  // The fixed target is in the company currency.
  const salesTarget = view.round(money.convert(periodInfo.type === 'YEARLY' ? 1200000 : periodInfo.type === 'QUARTERLY' ? 300000 : 100000, money.company, view.code));
  const targetAchievedPercent = salesTarget > 0 ? Number(((totalSales / salesTarget) * 100).toFixed(1)) : 0;

  const salesPerformance = {
    totalRevenue: totalSales,
    ...margin,
    target: salesTarget,
    achieved: totalSales,
    targetAchievedPercent
  };

  const orders = {
    total: orderCount,
    active: orderCount - (orderStatusStats.find(s => s.status === 'COMPLETED')?._count.id || 0) - (orderStatusStats.find(s => s.status === 'CANCELLED')?._count.id || 0),
    completed: orderStatusStats.find(s => s.status === 'COMPLETED')?._count.id || 0,
    totalRevenue: totalSales
  };

  // 4. Task Stats
  const tasks = {
    total: await prisma.task.count({ where: { ...assignedWhere, ...createdFilter } }),
    overdue: await prisma.task.count({ 
      where: { ...assignedWhere, status: { not: 'DONE' }, dueDate: { lt: new Date() } } 
    }),
    dueToday: await prisma.task.count({
      where: { 
        ...assignedWhere, 
        status: { not: 'DONE' }, 
        dueDate: { 
          gte: new Date(new Date().setHours(0,0,0,0)), 
          lt: new Date(new Date().setHours(23,59,59,999)) 
        } 
      }
    }),
    done: await prisma.task.count({ where: { ...assignedWhere, ...createdFilter, status: 'DONE' } })
  };

  // 5. Recent Activity (Last 10)
  const activityWhere = {
    ...createdFilter,
    lead: {
      ...(filter.branchId ? { branchId: filter.branchId } : {}),
      ...(isAgent ? { assignedToId: requestingUser.id } : {})
    }
  };
  
  const recentActivity = await prisma.activity.findMany({
    where: activityWhere,
    take: 10,
    orderBy: { createdAt: 'desc' },
    include: {
      lead: { select: { id: true, firstName: true, lastName: true } },
      user: { select: { id: true, name: true } }
    }
  });

  // 6. Pipeline Breakdown
  const stages = await prisma.pipelinestage.findMany({
    orderBy: [{ branchId: 'asc' }, { order: 'asc' }],
    where: filter,
    include: {
      deal: {
        where: ownerWhere,
        select: { branchId: true, value: true }
      }
    }
  });

  // Each branch has its own stages; over all branches the same stage is shown once.
  const stageDeals = new Map();
  for (const s of stages) stageDeals.set(s.name, [...(stageDeals.get(s.name) || []), ...s.deal]);
  const pipeline = [...stageDeals].map(([stageName, deals]) => ({
    stageName,
    dealCount: deals.length,
    stageValue: view.sum(deals, d => d.value)
  }));

  // 7. Recent Orders (Last 5)
  const recentOrders = await prisma.salesorder.findMany({
    where: orderWhere,
    take: 5,
    orderBy: { createdAt: 'desc' },
    include: {
      customer: { select: { name: true } }
    }
  });

  // 8. Pending Tasks (Due Today or Overdue)
  const pendingTasks = await prisma.task.findMany({
    where: {
      ...assignedWhere,
      status: { not: 'DONE' },
      OR: [
        { dueDate: { lt: new Date() } },
        { 
          dueDate: { 
            gte: new Date(new Date().setHours(0,0,0,0)), 
            lt: new Date(new Date().setHours(23,59,59,999)) 
          } 
        }
      ]
    },
    orderBy: { dueDate: 'asc' },
    take: 10
  });

  return {
    period: periodInfo,
    currency: view.code,
    leads,
    deals,
    orders,
    salesPerformance,
    tasks,
    recentActivity,
    pipeline,
    recentOrders,
    pendingTasks
  };
};

/**
 * Get Cross-Branch Summary (SUPER only)
 */
// Each branch in its own currency; the totals in the company currency.
const getSuperSummary = async () => {
  const money = await loadMoney(prisma);
  const company = money.view('all');
  const byBranch = rows => rows.map(r => ({ ...r, branchId: r.id }));
  const branches = await prisma.branch.findMany({
    where: { isActive: true },
    orderBy: { name: 'asc' }
  });

  const branchPerformance = await Promise.all(branches.map(async (branch) => {
    const [leadCount, dealAggr, orderAggr, agentCount] = await Promise.all([
      prisma.lead.count({ where: { branchId: branch.id } }),
      prisma.deal.aggregate({
        where: { branchId: branch.id },
        _count: { id: true },
        _sum: { value: true }
      }),
      prisma.salesorder.aggregate({
        where: { branchId: branch.id, status: 'COMPLETED' },
        _count: { id: true },
        _sum: { totalAmount: true }
      }),
      prisma.user.count({ where: { branchId: branch.id, role: 'AGENT' } })
    ]);

    const wonDealsCount = await prisma.deal.count({
      where: { branchId: branch.id, status: 'WON' }
    });

    return {
      id: branch.id,
      name: branch.name,
      code: branch.code,
      color: branch.color,
      currency: money.codeFor(branch.id),
      leads: leadCount,
      dealsValue: Number(dealAggr._sum.value || 0),
      revenue: Number(orderAggr._sum.totalAmount || 0),
      agents: agentCount
    };
  }));

  const totals = {
    leads: branchPerformance.reduce((acc, curr) => acc + curr.leads, 0),
    deals: company.sum(byBranch(branchPerformance), b => b.dealsValue),
    revenue: company.sum(byBranch(branchPerformance), b => b.revenue)
  };

  return {
    totalBranches: branches.length,
    branchPerformance,
    totals
  };
};

module.exports = {
  getSummary,
  getSuperSummary,
  resolvePeriodWindow
};
