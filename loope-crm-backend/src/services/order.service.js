const { PrismaClient } = require('@prisma/client');
const socketUtil = require('../socket');
const eventBus = require('../utils/eventBus');
const Triggers = require('../automation/triggers');

const prisma = new PrismaClient();
const { branchFilter, assertBranchAccess } = require('../utils/branchScope');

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


  // Visibility Rules: Agents see orders where they own the associated deal
  if (requestingUser.role === 'AGENT') {
    where.AND.push({
      deal: { ownerId: requestingUser.id }
    });
  }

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

  const [orders, total] = await Promise.all([
    prisma.salesorder.findMany({
      where,
      skip,
      take: Number(limit),
      orderBy: { createdAt: 'desc' },
      include: {
        customer: true,
        deal: { select: { id: true, title: true, ownerId: true } },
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
      items: true,
      executionStages: { orderBy: { order: 'asc' } },
      task: true
    }
  });

  if (!order) throw new Error('Order not found');

  assertBranchAccess(order, requestingUser);

  // Visibility check
  if (requestingUser.role === 'AGENT' && order.deal.ownerId !== requestingUser.id) {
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

/**
 * Get Order Summary
 */
const getOrderSummary = async (requestingUser) => {
  const where = {
    ...branchFilter(requestingUser)
  };
  if (requestingUser.role === 'AGENT') {
    where.deal = { ownerId: requestingUser.id };
  }

  const [totalOrders, byStatus, aggregate] = await Promise.all([
    prisma.salesorder.count({ where }),
    prisma.salesorder.groupBy({
      by: ['status'],
      where,
      _count: { id: true }
    }),
    prisma.salesorder.aggregate({
      where,
      _sum: { totalAmount: true }
    })
  ]);

  const completedOrders = byStatus.find(s => s.status === 'COMPLETED')?._count?.id || 0;
  const activeOrders = byStatus.filter(s => ['NEW', 'PROCESSING', 'QUALITY_CHECK', 'SHIPPING', 'DELIVERED'].includes(s.status)).reduce((sum, s) => sum + s._count.id, 0);
  const totalRevenue = aggregate._sum.totalAmount ? Number(aggregate._sum.totalAmount) : 0;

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
  getOrderSummary
};
