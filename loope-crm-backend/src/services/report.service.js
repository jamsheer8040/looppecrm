const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const { branchFilter, resolveActiveBranchId } = require('../utils/branchScope');

/**
 * Get Sales Report Data
 */
const getSalesReport = async (params, requestingUser, req = null) => {
  const { startDate, endDate } = params;
  const filter = branchFilter(requestingUser, req);
  const activeBranchId = resolveActiveBranchId(requestingUser, req);

  const where = {
    AND: [filter]
  };

  if (startDate && endDate) {
    where.AND.push({
      createdAt: {
        gte: new Date(startDate),
        lte: new Date(endDate)
      }
    });
  }

  // Get completed orders for revenue
  const orders = await prisma.salesorder.findMany({
    where: {
      ...where,
      status: 'COMPLETED'
    },
    select: {
      totalAmount: true,
      createdAt: true,
      orderNumber: true,
      customer: { select: { name: true } },
      deal: {
        select: {
          lead: {
            select: { source: true }
          }
        }
      }
    },
    orderBy: { createdAt: 'desc' }
  });

  const totalRevenue = orders.reduce((sum, order) => sum + Number(order.totalAmount), 0);
  
  // Group by month for chart (last 6 months)
  const sixMonthsAgo = new Date();
  sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 5);
  sixMonthsAgo.setDate(1);

  const monthlyRevenue = await prisma.$queryRaw`
    SELECT 
      DATE_FORMAT(createdAt, '%b') as month,
      SUM(totalAmount) as amount
    FROM salesorder
    WHERE createdAt >= ${sixMonthsAgo} AND status = 'COMPLETED' AND branchId = ${activeBranchId}
    GROUP BY month
    ORDER BY MIN(createdAt)
  `;

  const channelData = {};
  orders.forEach(order => {
    // Map backend enums to friendly names
    const rawSource = order.deal?.lead?.source;
    let channelName = 'Direct';
    if (rawSource === 'WEB') channelName = 'Online';
    else if (rawSource === 'WHATSAPP') channelName = 'Social';
    else if (rawSource === 'IMPORT') channelName = 'Referral';
    
    channelData[channelName] = (channelData[channelName] || 0) + Number(order.totalAmount);
  });

  const salesByChannel = Object.keys(channelData).map(channel => ({
    channel,
    amount: channelData[channel],
    percentage: totalRevenue > 0 ? (channelData[channel] / totalRevenue) * 100 : 0
  })).sort((a, b) => b.amount - a.amount);

  return {
    totalRevenue: Number(totalRevenue),
    orderCount: orders.length,
    recentSales: orders.slice(0, 10).map(o => ({ ...o, totalAmount: Number(o.totalAmount) })),
    monthlyRevenue: monthlyRevenue.map(m => ({ ...m, amount: Number(m.amount) })),
    salesByChannel
  };
};

/**
 * Get Lead Conversion Report
 */
const getLeadReport = async (requestingUser, req = null) => {
  const where = branchFilter(requestingUser, req);

  const totalLeads = await prisma.lead.count({ where });
  const qualifiedLeads = await prisma.lead.count({ 
    where: { ...where, status: 'QUALIFIED' } 
  });
  const convertedToDeals = await prisma.deal.count({
    where: { ...where }
  });

  const sourceBreakdown = await prisma.lead.groupBy({
    by: ['source'],
    where,
    _count: { _all: true }
  });

  return {
    totalLeads: Number(totalLeads),
    qualifiedLeads: Number(qualifiedLeads),
    convertedToDeals: Number(convertedToDeals),
    conversionRate: totalLeads > 0 ? (convertedToDeals / totalLeads) * 100 : 0,
    sourceBreakdown: sourceBreakdown.map(s => ({
      source: s.source,
      count: Number(s._count._all)
    }))
  };
};

/**
 * Get Team Activity Report
 */
const getTaskReport = async (requestingUser, req = null) => {
  const where = branchFilter(requestingUser, req);

  const totalTasks = await prisma.task.count({ where });
  const completedTasks = await prisma.task.count({
    where: { ...where, status: 'DONE' }
  });

  const agentPerformance = await prisma.user.findMany({
    where: {
      ...where,
      role: 'AGENT'
    },
    select: {
      id: true,
      name: true,
      _count: {
        select: {
          task: { where: { status: 'DONE' } }
        }
      }
    }
  });

  return {
    totalTasks: Number(totalTasks),
    completedTasks: Number(completedTasks),
    completionRate: totalTasks > 0 ? (completedTasks / totalTasks) * 100 : 0,
    agentPerformance: agentPerformance.map(a => ({
      name: a.name,
      completed: Number(a._count.task)
    })).sort((a, b) => b.completed - a.completed)
  };
};

module.exports = {
  getSalesReport,
  getLeadReport,
  getTaskReport
};

