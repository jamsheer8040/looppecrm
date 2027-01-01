const { PrismaClient } = require('@prisma/client');
const socketUtil = require('../socket');
const eventBus = require('../utils/eventBus');
const Triggers = require('../automation/triggers');

const prisma = new PrismaClient();
const { branchFilter, resolveActiveBranchId, assertBranchAccess } = require('../utils/branchScope');
const { loadMoney } = require('../utils/branchCurrency');
const { setFirstOwner } = require('../utils/accountOwner');
const { changeAssignee, notifyAssigned } = require('../utils/assignee');

// Agents see orders assigned to them, unassigned ones (which they can take), and orders from their deals or quotations.
const agentOrders = user => ({ OR: [{ assignedToId: user.id }, { assignedToId: null }, { deal: { ownerId: user.id } }, { quote: { OR: [{ createdById: user.id }, { assignedToId: user.id }] } }] });
const ownsOrder = (order, user) => order.assignedToId === null || [order.assignedToId, order.deal?.ownerId, order.quote?.createdById, order.quote?.assignedToId].includes(user.id);

/**
 * Get Orders with visibility rules
 */
const getOrders = async (params, requestingUser, req = null) => {
  const { status, customerId, page = 1, limit = 10 } = params;
  const skip = (page - 1) * limit;
  const filter = branchFilter(requestingUser, req);
  const where = { 
    AND: [filter] 
  };

  if (params.branchId) {
    where.AND.push({ branchId: params.branchId });
  }


  // Visibility Rules: Agents see orders assigned to them or from their deals
  if (requestingUser.role === 'AGENT') {
    where.AND.push(agentOrders(requestingUser));
  }

  if (params.assignedToId) where.AND.push({ assignedToId: params.assignedToId === 'unassigned' ? null : params.assignedToId });

  if (params.stage) {
    where.AND.push({
      executionStages: {
        some: {
          name: params.stage,
          status: { in: ['IN_PROGRESS', 'PENDING'] }
        }
      }
    });
  } else if (status) {
    if (['NEW', 'PROCESSING', 'QUALITY_CHECK', 'SHIPPING', 'DELIVERED', 'COMPLETED', 'CANCELLED'].includes(status)) {
      where.AND.push({ status });
    } else {
      where.AND.push({
        executionStages: {
          some: {
            name: status,
            status: { in: ['IN_PROGRESS', 'PENDING'] }
          }
        }
      });
    }
  }
  if (customerId) where.AND.push({ customerId });
  if (params.search) {
    const contains = String(params.search).trim().slice(0, 100);
    where.AND.push({ OR: [{ orderNumber: { contains } }, { customer: { name: { contains } } }, { customer: { company: { contains } } }, { deal: { title: { contains } } }] });
  }

  const [orders, total] = await Promise.all([
    prisma.salesorder.findMany({
      where,
      skip,
      take: Number(limit),
      orderBy: { createdAt: 'desc' },
      include: {
        customer: true,
        deal: { select: { id: true, title: true, ownerId: true } },
        assignedTo: { select: { id: true, name: true } },
        executionStages: true,
        branch: { select: { id: true, name: true, code: true, color: true } }
      }
    }),
    prisma.salesorder.count({ where })
  ]);

  return {
    orders,
    pagination: {
      page: Number(page),
      limit: Number(limit),
      total,
      totalPages: Math.ceil(total / limit)
    }
  };
};

/**
 * Get Order Details
 */
const getOrderById = async (id, requestingUser) => {
  const order = await prisma.salesorder.findUnique({
    where: { id },
    include: {
      customer: true,
      deal: { select: { id: true, title: true, ownerId: true } },
      quote: { select: { createdById: true, assignedToId: true, currency: true, exchangeRate: true, currencyTotal: true } },
      assignedTo: { select: { id: true, name: true } },
      items: true,
      executionStages: { orderBy: { order: 'asc' } },
      task: true
    }
  });

  if (!order) throw new Error('Order not found');

  assertBranchAccess(order, requestingUser);

  // Visibility check
  if (requestingUser.role === 'AGENT' && !ownsOrder(order, requestingUser)) {
    throw new Error('Unauthorized access to this order');
  }

  return order;
};

/**
 * Update Order Status with transition validation
 */
const updateOrderStatus = async (orderId, newStatus, requestingUser) => {
  const order = await prisma.salesorder.findUnique({ where: { id: orderId } });
  if (!order) throw new Error('Order not found');

  assertBranchAccess(order, requestingUser);

  const transitions = {
    'NEW': ['PROCESSING', 'CANCELLED'],
    'PROCESSING': ['QUALITY_CHECK', 'CANCELLED'],
    'QUALITY_CHECK': ['SHIPPING', 'CANCELLED'],
    'SHIPPING': ['DELIVERED', 'CANCELLED'],
    'DELIVERED': ['COMPLETED', 'CANCELLED'],
    'COMPLETED': [],
    'CANCELLED': []
  };

  // Admin/Manager override for CANCELLED
  const isManagement = ['ADMIN', 'MANAGER'].includes(requestingUser.role);
  
  if (newStatus === 'CANCELLED' && !isManagement) {
    throw new Error('Only Managers and Admins can cancel orders');
  }

  if (!transitions[order.status].includes(newStatus) && newStatus !== 'CANCELLED') {
    throw new Error(`Invalid status transition from ${order.status} to ${newStatus}`);
  }

  const updatedOrder = await prisma.salesorder.update({
    where: { id: orderId },
    data: { status: newStatus }
  });

  const io = socketUtil.getIo();
  if (io) {
    io.emit('order:status_updated', {
      orderId,
      newStatus,
      orderNumber: order.orderNumber
    });
  }

  // Emit Automation Events
  if (newStatus === 'DELIVERED') {
    // We need the full order with deal info for the handler
    const fullOrder = await prisma.salesorder.findUnique({
      where: { id: orderId },
      include: { deal: true }
    });
    eventBus.emit(Triggers.ORDER_DELIVERED, { order: fullOrder, deal: fullOrder.deal });
  }

  return updatedOrder;
};

/** Hand an order to someone else, or leave it unassigned (null). */
const assignOrder = async (id, assignedToId, requestingUser) => {
  const order = await getOrderById(id, requestingUser);
  await changeAssignee(prisma, assignedToId, order.assignedToId, requestingUser, order.branchId);
  const saved = await prisma.salesorder.update({ where: { id }, data: { assignedToId }, select: { id: true, assignedTo: { select: { id: true, name: true } } } });
  if (assignedToId !== order.assignedToId) await setFirstOwner(prisma, { customerId: order.customerId, userId: assignedToId, actorId: requestingUser.id });
  if (assignedToId !== order.assignedToId) await notifyAssigned(assignedToId, requestingUser, 'Sales order assigned to you', order.orderNumber, id, 'ORDER');
  return saved;
};

/**
 * Get Order Summary
 */
const getOrderSummary = async (requestingUser) => {
  const where = {
    ...branchFilter(requestingUser)
  };
  if (requestingUser.role === 'AGENT') {
    Object.assign(where, { AND: [agentOrders(requestingUser)] });
  }

  const [totalOrders, byStatus, revenue, money] = await Promise.all([
    prisma.salesorder.count({ where }),
    prisma.salesorder.groupBy({
      by: ['status'],
      where,
      _count: { id: true }
    }),
    prisma.salesorder.groupBy({
      by: ['branchId'],
      where: { ...where, status: { not: 'CANCELLED' } }, // a cancelled order is not revenue
      _sum: { totalAmount: true }
    }),
    loadMoney(prisma)
  ]);

  const completedOrders = byStatus.find(s => s.status === 'COMPLETED')?._count?.id || 0;
  const activeOrders = byStatus.filter(s => ['NEW', 'PROCESSING', 'QUALITY_CHECK', 'SHIPPING', 'DELIVERED'].includes(s.status)).reduce((sum, s) => sum + s._count.id, 0);
  const totalRevenue = money.view(resolveActiveBranchId(requestingUser)).sum(revenue, r => r._sum.totalAmount);

  const recentOrders = await prisma.salesorder.findMany({
    where,
    take: 5,
    orderBy: { createdAt: 'desc' },
    include: { customer: { select: { name: true } } }
  });

  return { totalOrders, byStatus, completedOrders, activeOrders, totalRevenue, recentOrders };
};

module.exports = {
  getOrders,
  getOrderById,
  updateOrderStatus,
  assignOrder,
  getOrderSummary
};
