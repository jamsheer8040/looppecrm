const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const { allowedBranchIds } = require('../utils/branchScope');
const { loadMoney } = require('../utils/branchCurrency');

// The branch's base currency as saved: null for the company currency. It needs an exchange rate, for totals over all branches.
const readCurrency = async value => {
  if (value === null || value === '') return null;
  const money = await loadMoney(prisma);
  const code = typeof value === 'string' ? value.trim().toUpperCase() : '';
  if (code === money.company) return null;
  if (!/^[A-Z]{3}$/.test(code) || !money.currencies.some(c => c.code === code && Number(c.rate) > 0)) {
    throw { message: `${code || 'This currency'} has no exchange rate yet. Add it in Settings, under Masters, Currency.`, statusCode: 400 };
  }
  return code;
};

// Saved amounts are not converted, so the currency is fixed once the branch has any.
const pricedRecords = async branchId => {
  const where = { branchId };
  const counts = await Promise.all([
    ['products', prisma.product.count({ where: { ...where, OR: [{ unitPrice: { gt: 0 } }, { unitCost: { gt: 0 } }] } })],
    ['deals', prisma.deal.count({ where: { ...where, value: { gt: 0 } } })],
    ['quotes', prisma.quote.count({ where })],
    ['orders', prisma.salesorder.count({ where })],
    ['AMC contracts', prisma.amccontract.count({ where })],
    ['customers with a credit limit', prisma.customer.count({ where: { ...where, creditLimit: { gt: 0 } } })]
  ].map(async ([name, count]) => [name, await count]));
  return counts.filter(([, count]) => count > 0).map(([name]) => name);
};

/**
 * Get all branches
 */
const getBranches = async (user) => {
  if (user.role !== 'SUPER') {
    return prisma.branch.findMany({
      where: { id: { in: allowedBranchIds(user) } },
      select: { id: true, name: true, code: true, color: true, isActive: true, currency: true },
      orderBy: { name: 'asc' },
    });
  }
  return await prisma.branch.findMany({
    orderBy: { name: 'asc' },
    include: {
      _count: {
        select: {
          users: true,
          leads: true,
          deals: true
        }
      }
    }
  });
};

/**
 * Get branch by ID
 */
const getBranchById = async (id) => {
  const branch = await prisma.branch.findUnique({
    where: { id },
    include: {
      _count: {
        select: {
          users: true,
          leads: true,
          deals: true,
          salesorders: true,
          customers: true
        }
      }
    }
  });

  if (!branch) {
    throw { message: 'Branch not found', statusCode: 404 };
  }

  return branch;
};

/**
 * Create new branch
 */
const createBranch = async ({ name, code, color, currency = null }) => {
  // Validate code (2-4 uppercase chars)
  const cleanCode = code.toUpperCase().trim();
  if (!/^[A-Z]{2,4}$/.test(cleanCode)) {
    throw { message: 'Code must be 2-4 uppercase characters', statusCode: 400 };
  }

  // Check uniqueness
  const existing = await prisma.branch.findUnique({ where: { code: cleanCode } });
  if (existing) {
    throw { message: `Branch with code ${cleanCode} already exists`, statusCode: 400 };
  }

  return await prisma.branch.create({
    data: {
      name,
      code: cleanCode,
      color: color || '#6366F1',
      currency: await readCurrency(currency)
    }
  });
};

/**
 * Update branch
 */
const updateBranch = async (id, data) => {
  if (data.code) {
    data.code = data.code.toUpperCase().trim();
    if (!/^[A-Z]{2,4}$/.test(data.code)) {
      throw { message: 'Code must be 2-4 uppercase characters', statusCode: 400 };
    }
  }

  if (data.currency !== undefined) {
    const current = await prisma.branch.findUnique({ where: { id }, select: { currency: true } });
    if (!current) throw { message: 'Branch not found', statusCode: 404 };
    data = { ...data, currency: await readCurrency(data.currency) };
    const priced = data.currency !== current.currency ? await pricedRecords(id) : [];
    if (priced.length) throw { message: `This branch already has ${priced.join(', ')}, so its currency can't be changed.`, statusCode: 409 };
  }

  return await prisma.branch.update({
    where: { id },
    data
  });
};

/**
 * Delete branch
 */
const deleteBranch = async (id) => {
  // Check users
  const userCount = await prisma.user.count({ where: { branchId: id } });
  if (userCount > 0) {
    throw { message: 'Cannot delete branch with assigned users', statusCode: 400 };
  }

  // Check active leads/deals
  const leadCount = await prisma.lead.count({ 
    where: { 
      branchId: id,
      status: { notIn: ['LOST', 'ARCHIVED'] }
    } 
  });
  const dealCount = await prisma.deal.count({ 
    where: { 
      branchId: id,
      status: 'OPEN'
    } 
  });

  if (leadCount > 0 || dealCount > 0) {
    throw { message: 'Cannot delete branch with active leads or deals', statusCode: 400 };
  }

  return await prisma.branch.delete({
    where: { id }
  });
};

/**
 * Get detailed stats for a branch
 */
const getBranchStats = async (id) => {
  const branch = await prisma.branch.findUnique({ where: { id } });
  if (!branch) throw { message: 'Branch not found', statusCode: 404 };

  const [leads, deals, orders, users] = await Promise.all([
    // Lead stats
    prisma.lead.groupBy({
      by: ['status'],
      where: { branchId: id },
      _count: true
    }),
    // Deal stats
    prisma.deal.findMany({
      where: { branchId: id },
      select: {
        status: true,
        value: true,
        probability: true
      }
    }),
    // Order stats
    prisma.salesorder.findMany({
      where: { branchId: id },
      select: {
        status: true,
        totalAmount: true
      }
    }),
    // User stats
    prisma.user.groupBy({
      by: ['role'],
      where: { branchId: id },
      _count: true
    })
  ]);

  // Process Lead stats
  const leadStats = {
    total: leads.reduce((acc, curr) => acc + curr._count, 0),
    new: leads.find(l => l.status === 'NEW')?._count || 0,
    qualified: leads.find(l => l.status === 'QUALIFIED')?._count || 0,
    lost: leads.find(l => l.status === 'LOST')?._count || 0
  };

  // Process Deal stats
  const dealStats = {
    total: deals.length,
    open: deals.filter(d => d.status === 'OPEN').length,
    won: deals.filter(d => d.status === 'WON').length,
    totalValue: deals.reduce((acc, curr) => acc + Number(curr.value), 0),
    weightedValue: deals.reduce((acc, curr) => acc + (Number(curr.value) * curr.probability / 100), 0)
  };

  // Process Order stats
  const orderStats = {
    total: orders.length,
    active: orders.filter(o => !['COMPLETED', 'CANCELLED'].includes(o.status)).length,
    completed: orders.filter(o => o.status === 'COMPLETED').length,
    revenue: orders.filter(o => o.status === 'COMPLETED').reduce((acc, curr) => acc + Number(curr.totalAmount), 0)
  };

  // Process User stats
  const userStats = {
    total: users.reduce((acc, curr) => acc + curr._count, 0),
    byRole: users.reduce((acc, curr) => {
      acc[curr.role] = curr._count;
      return acc;
    }, {})
  };

  return {
    branch,
    leads: leadStats,
    deals: dealStats,
    orders: orderStats,
    users: userStats
  };
};

/**
 * Get stats for all active branches
 */
const getAllBranchesStats = async () => {
  const activeBranches = await prisma.branch.findMany({
    where: { isActive: true },
    select: { id: true }
  });

  const stats = await Promise.all(
    activeBranches.map(b => getBranchStats(b.id))
  );

  return stats;
};

module.exports = {
  getBranches,
  getBranchById,
  createBranch,
  updateBranch,
  deleteBranch,
  getBranchStats,
  getAllBranchesStats
};
