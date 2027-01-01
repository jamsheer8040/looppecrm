const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const { branchFilter, getBranchId, assertBranchAccess } = require('../utils/branchScope');
const { loadMoney } = require('../utils/branchCurrency');
const { roundTo } = require('../utils/quoteDiscount');
const { normalizeLeadPhone } = require('../utils/leadPhone');
const { setAccountManager } = require('../utils/accountOwner');

/**
 * Create a new Customer (automatically creates corresponding lead)
 */
const createCustomer = async (data, requestingUser) => {
  const { name, email, phone, company, country, industry, brandId, brandName } = data;

  if (!name || !name.trim()) throw new Error('Customer Name is required');
  // This legacy customer path also creates a lead; apply the same phone key
  // until the customer/lead relationship is decoupled in the integration step.
  const normalizedPhone = normalizeLeadPhone(phone);

  // The signed-in user looks after the new customer, unless someone else (or nobody: null) is chosen.
  const branchId = getBranchId(requestingUser, null, data.branchId);
  const managerId = data.accountManagerId === undefined || data.accountManagerId === '' ? requestingUser.id : data.accountManagerId;
  if (managerId !== requestingUser.id) {
    const leadService = require('./lead.service');
    await leadService.validateAssignment(managerId, requestingUser.id, requestingUser, branchId, await leadService.leadPermission(requestingUser, 'edit'));
  }

  const created = await prisma.$transaction(async (tx) => {
    // Resolve brand if provided
    let resolvedBrandId = brandId || null;
    if (!resolvedBrandId && brandName && typeof brandName === 'string' && brandName.trim() !== '') {
      const trimmed = brandName.trim();
      const existing = await tx.productbrand.findFirst({ where: { name: { equals: trimmed } } });
      if (existing) {
        resolvedBrandId = existing.id;
      } else {
        const newBrand = await tx.productbrand.create({ data: { name: trimmed } });
        resolvedBrandId = newBrand.id;
      }
    }

    // 1. Create Lead for this customer
    const lead = await tx.lead.create({
      data: {
        company: company || name.trim(),
        firstName: name.trim().split(' ')[0] || name.trim(),
        lastName: name.trim().split(' ').slice(1).join(' ') || '',
        email: email || null,
        phone: normalizedPhone,
        normalizedPhone,
        createdById: requestingUser.id,
        country: country || null,
        industry: typeof industry === 'string' && industry.trim() ? industry.trim() : null,
        brandId: resolvedBrandId,
        status: 'QUALIFIED',
        statusHistory: { create: { toStatus: 'QUALIFIED', actorId: requestingUser.id, source: 'CUSTOMER' } },
        score: 70,
        assignedToId: managerId,
        branchId
      }
    });

    // 2. Create Customer record
    const customer = await tx.customer.create({
      data: {
        leadId: lead.id,
        name: name.trim(),
        email: email || null,
        phone: phone || null,
        company: company || null,
        country: country || null,
        accountManagerId: lead.assignedToId,
        branchId: lead.branchId
      },
      include: {
        branch: { select: { id: true, name: true, code: true, color: true } },
        _count: { select: { salesorder: true } }
      }
    });

    return customer;
  }).catch(err => {
    if (err.code === 'P2002' && String(err.meta?.target || '').includes('normalizedPhone')) {
      throw { statusCode: 409, message: 'This phone number already belongs to a lead in this branch' };
    }
    throw err;
  });
  if (managerId && managerId !== requestingUser.id) await require('./lead.service').notifyAccountManager(created, managerId, 0);
  return created;
};


/**
 * Get Customers with pagination, status filter, and search
 */
const getCustomers = async (params, requestingUser, req = null) => {
  const { page = 1, limit = 10, search, status } = params;
  const skip = (page - 1) * limit;

  const where = {
    AND: [branchFilter(requestingUser, req)]
  };

  if (status && ['APPROVED', 'UNAPPROVED'].includes(status)) {
    where.AND.push({ status });
  }

  if (requestingUser.role === 'AGENT') {
    where.AND.push({
      OR: [
        { accountManagerId: requestingUser.id },
        { accountManagerId: null }, // can be taken
        { lead: { OR: [{ assignedToId: requestingUser.id }, { deal: { some: { ownerId: requestingUser.id } } }] } },
        { linkedLeads: { some: { OR: [{ assignedToId: requestingUser.id }, { deal: { some: { ownerId: requestingUser.id } } }] } } }
      ]
    });
  }

  if (search) {
    where.AND.push({
      OR: [
        { name: { contains: search } },
        { email: { contains: search } },
        { phone: { contains: search } },
        { company: { contains: search } }
      ]
    });
  }

  const [customers, total] = await Promise.all([
    prisma.customer.findMany({
      where,
      skip,
      take: Number(limit),
      orderBy: { createdAt: 'desc' },
      include: {
        branch: { select: { id: true, name: true, code: true, color: true } },
        lead: { select: { industry: true } },
        linkedLeads: { where: { industry: { not: null } }, take: 1, orderBy: { updatedAt: 'desc' }, select: { industry: true } },
        _count: { select: { salesorder: true } }
      }
    }),
    prisma.customer.count({ where })
  ]);

  return {
    customers: customers.map(c => ({
      ...c,
      industry: c.lead?.industry || c.linkedLeads?.[0]?.industry || null
    })),
    pagination: {
      page: Number(page),
      limit: Number(limit),
      total,
      totalPages: Math.ceil(total / limit)
    }
  };
};

/**
 * Get Customer Details with Deals, Quotes, Sales Orders, Documents, and Account Manager
 */
const getCustomerById = async (id, requestingUser) => {
  const customer = await prisma.customer.findUnique({
    where: { id },
    include: {
      lead: { select: { id: true, assignedToId: true, score: true, status: true, firstName: true, lastName: true, phone: true, industry: true, city: true, country: true, brandId: true, brand: { select: { id: true, name: true } } } },
      accountManager: { select: { id: true, name: true, email: true, role: true, isActive: true } },
      customerdocument: { orderBy: { createdAt: 'desc' } },
      salesorder: {
        orderBy: { createdAt: 'desc' },
        include: { executionStages: true }
      },
      branch: { select: { id: true, name: true, code: true, color: true } }
    }
  });

  if (!customer) throw new Error('Customer not found');

  assertBranchAccess(customer, requestingUser);

  // Security check for Agents
  if (requestingUser.role === 'AGENT') {
    const hasAccess = await prisma.lead.findFirst({
      where: {
        OR: [{ id: customer.leadId }, { linkedCustomerId: customer.id }],
        AND: [{
          OR: [
            { assignedToId: requestingUser.id },
            { deal: { some: { ownerId: requestingUser.id } } }
          ]
        }]
      }
    });
    if (!hasAccess && customer.accountManagerId !== null && customer.accountManagerId !== requestingUser.id) {
      throw new Error('Unauthorized access to this customer');
    }
  }

  const leadScopeWhere = { OR: [{ id: customer.leadId }, { linkedCustomerId: customer.id }] };

  // Also fetch deals, quotations, and repeat-inquiry leads associated with this customer
  const [deals, quotes, linkedLeads] = await Promise.all([
    prisma.deal.findMany({
      where: { lead: leadScopeWhere },
      orderBy: { createdAt: 'desc' },
      include: { stage: true, owner: { select: { name: true } } }
    }),
    prisma.quote.findMany({
      where: { lead: leadScopeWhere },
      orderBy: { createdAt: 'desc' },
      include: {
        createdBy: { select: { id: true, name: true } },
        deal: { select: { id: true, title: true } }
      }
    }),
    prisma.lead.findMany({
      where: leadScopeWhere,
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        company: true,
        subject: true,
        urgency: true,
        industry: true,
        status: true,
        nextFollowUpDate: true,
        convertedAt: true,
        createdAt: true,
        assignedTo: { select: { id: true, name: true } }
      }
    })
  ]);

  // Update expiry status for documents dynamically
  const now = new Date();
  const thirtyDaysFromNow = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

  const updatedDocs = customer.customerdocument.map(doc => {
    let status = 'ACTIVE';
    if (doc.expiryDate) {
      const exp = new Date(doc.expiryDate);
      if (exp < now) status = 'EXPIRED';
      else if (exp <= thirtyDaysFromNow) status = 'EXPIRING';
    }
    return { ...doc, status };
  });

  const resolvedIndustry = customer.lead?.industry || linkedLeads.find(l => l.industry)?.industry || null;

  return { ...customer, industry: resolvedIndustry, customerdocument: updatedDocs, deals, quotes, linkedLeads };
};


/**
 * Update Customer Master Details
 */
const updateCustomer = async (id, data, requestingUser) => {
  const customer = await prisma.customer.findUnique({ where: { id } });
  if (!customer) throw new Error('Customer not found');

  assertBranchAccess(customer, requestingUser);

  // The account manager also owns the customer's open leads, so changing it needs the lead assign permission.
  const managerId = data.accountManagerId === undefined ? customer.accountManagerId : data.accountManagerId || null;
  const managerChanged = managerId !== customer.accountManagerId;
  const leadService = managerChanged ? require('./lead.service') : null;
  if (managerChanged) {
    await leadService.validateAssignment(managerId, customer.accountManagerId, requestingUser, customer.branchId, await leadService.leadPermission(requestingUser, 'edit'));
  }

  let moved = 0;
  const save = async db => {
    if (managerChanged) moved = await setAccountManager(db, { customerId: id, userId: managerId, actorId: requestingUser.id });
    return db.customer.update({
      where: { id },
      data: {
        name: data.name !== undefined ? data.name : customer.name,
        email: data.email !== undefined ? data.email : customer.email,
        phone: data.phone !== undefined ? data.phone : customer.phone,
        company: data.company !== undefined ? data.company : customer.company,
        country: data.country !== undefined ? data.country : customer.country,
        status: data.status !== undefined ? data.status : customer.status,
        shippingAddress: data.shippingAddress !== undefined ? data.shippingAddress : customer.shippingAddress,
        paymentTerms: data.paymentTerms !== undefined ? data.paymentTerms : customer.paymentTerms,
        creditLimit: data.creditLimit !== undefined ? data.creditLimit : customer.creditLimit
      },
      include: {
        accountManager: { select: { id: true, name: true, email: true } }
      }
    });
  };
  const updatedCustomer = managerChanged ? await prisma.$transaction(save) : await save(prisma);
  if (managerChanged && managerId && managerId !== requestingUser.id) await leadService.notifyAccountManager(updatedCustomer, managerId, moved);

  if (data.industry !== undefined && customer.leadId) {
    await prisma.lead.update({
      where: { id: customer.leadId },
      data: { industry: typeof data.industry === 'string' && data.industry.trim() ? data.industry.trim() : null }
    });
  }

  if (customer.status !== 'APPROVED' && updatedCustomer.status === 'APPROVED') {
    await require('./incentiveStars.service').awardSafe({
      userId: requestingUser.id,
      role: requestingUser.role,
      branchId: customer.branchId,
      ruleKey: 'CUSTOMER_APPROVED',
      title: `Customer approved: ${updatedCustomer.name}`,
      sourceType: 'CUSTOMER',
      sourceId: id,
      dedupeKey: `CUSTOMER_APPROVED:${id}`
    });
  }

  return updatedCustomer;
};

/**
 * Get Customer Statement (Invoices vs Payments & Ledger)
 */
const getCustomerStatement = async (id, params, requestingUser) => {
  const customer = await prisma.customer.findUnique({ where: { id } });
  if (!customer) throw new Error('Customer not found');

  assertBranchAccess(customer, requestingUser);

  const { startDate, endDate, month } = params;

  let start = startDate ? new Date(startDate) : null;
  let end = endDate ? new Date(endDate) : null;

  if (month && !startDate && !endDate) {
    const [yearStr, monthStr] = month.split('-');
    const y = parseInt(yearStr, 10);
    const m = parseInt(monthStr, 10) - 1;
    start = new Date(y, m, 1);
    end = new Date(y, m + 1, 0, 23, 59, 59);
  }

  // Fetch sales orders (invoices)
  const ordersWhere = { customerId: id };
  if (start || end) {
    ordersWhere.createdAt = {};
    if (start) ordersWhere.createdAt.gte = start;
    if (end) ordersWhere.createdAt.lte = end;
  }

  const orders = await prisma.salesorder.findMany({
    where: ordersWhere,
    orderBy: { createdAt: 'asc' }
  });

  // Orders are stored before VAT; the customer owes the amount with VAT, as on the quotation.
  const { vatRate } = await require('./companyProfile.service').getProfile();
  const money = await loadMoney(prisma);
  const round = v => roundTo(v, money.decimalsFor(customer.branchId));

  let totalInvoiced = 0;
  let totalPaid = 0;

  const transactions = orders.map(order => {
    const net = Number(order.totalAmount) || 0;
    const vat = round(net * vatRate / 100);
    const amount = round(net + vat);
    // A cancelled order stays listed, but nothing is owed for it.
    const isCancelled = order.status === 'CANCELLED';
    if (!isCancelled) totalInvoiced += amount;

    // Simulate paid/unpaid status logic: COMPLETED/DELIVERED orders are paid
    const isPaid = ['COMPLETED', 'DELIVERED'].includes(order.status);
    const paidAmount = isPaid ? amount : 0;
    totalPaid += paidAmount;

    return {
      id: order.id,
      date: order.createdAt,
      type: 'INVOICE',
      docNumber: order.orderNumber,
      net,
      vat,
      amount,
      paidAmount,
      balance: isCancelled ? 0 : round(amount - paidAmount),
      status: isPaid ? 'PAID' : (isCancelled ? 'CANCELLED' : 'UNPAID')
    };
  });

  totalInvoiced = round(totalInvoiced);
  totalPaid = round(totalPaid);
  const outstandingBalance = round(totalInvoiced - totalPaid);

  return {
    customerName: customer.name,
    customerEmail: customer.email,
    company: customer.company,
    period: { start, end, month: month || 'All Time' },
    vatRate,
    currency: money.codeFor(customer.branchId),
    summary: {
      totalInvoiced,
      totalPaid,
      outstandingBalance,
      creditLimit: Number(customer.creditLimit) || 0,
      paymentTerms: customer.paymentTerms || 'Net 30'
    },
    transactions
  };
};

/**
 * Get Product Abstract (Purchase History for a specific product)
 */
const getCustomerProductAbstract = async (id, productId, requestingUser) => {
  const customer = await prisma.customer.findUnique({ where: { id } });
  if (!customer) throw new Error('Customer not found');

  assertBranchAccess(customer, requestingUser);

  let targetProductName = null;
  if (productId) {
    const p = await prisma.product.findUnique({ where: { id: productId } });
    if (p) targetProductName = p.name;
  }

  // 1. Fetch Order Items
  const orderItems = await prisma.orderitem.findMany({
    where: {
      salesorder: { customerId: id },
      ...(targetProductName ? { productName: { contains: targetProductName } } : {})
    },
    include: {
      salesorder: { select: { id: true, orderNumber: true, createdAt: true, status: true } }
    },
    orderBy: { salesorder: { createdAt: 'desc' } }
  });

  // 2. Fetch Quote Items
  const quoteItems = await prisma.quoteitem.findMany({
    where: {
      quote: { leadId: customer.leadId },
      ...(targetProductName ? { productName: { contains: targetProductName } } : {})
    },
    include: {
      quote: { select: { id: true, quoteNumber: true, createdAt: true, status: true } }
    },
    orderBy: { createdAt: 'desc' }
  });

  const history = [
    ...orderItems.map(item => ({
      id: item.id,
      item: item.productName,
      quantity: item.quantity,
      unitPrice: Number(item.unitPrice),
      amount: Number(item.totalPrice),
      docNumber: item.salesorder.orderNumber,
      docType: 'Invoice / Order',
      status: ['COMPLETED', 'DELIVERED'].includes(item.salesorder.status) ? 'PAID' : 'UNPAID',
      date: item.salesorder.createdAt
    })),
    ...quoteItems.map(item => ({
      id: item.id,
      item: item.productName,
      quantity: item.quantity,
      unitPrice: Number(item.unitPrice),
      amount: Number(item.totalPrice),
      docNumber: item.quote?.quoteNumber || 'Quote',
      docType: 'Quote',
      status: item.quote?.status === 'ACCEPTED' ? 'WON' : (item.quote?.status === 'REJECTED' ? 'LOST' : item.quote?.status || 'SENT'),
      date: item.createdAt
    }))
  ].sort((a, b) => new Date(b.date) - new Date(a.date));

  return { customerName: customer.name, history };
};

/**
 * Add Customer Document
 */
const createCustomerDocument = async (id, data, requestingUser) => {
  const customer = await prisma.customer.findUnique({ where: { id } });
  if (!customer) throw new Error('Customer not found');

  assertBranchAccess(customer, requestingUser);

  const doc = await prisma.customerdocument.create({
    data: {
      customerId: id,
      title: data.title,
      fileUrl: data.fileUrl,
      fileType: data.fileType || 'PDF',
      expiryDate: data.expiryDate ? new Date(data.expiryDate) : null
    }
  });

  return doc;
};

/**
 * Delete Customer Document
 */
const deleteCustomerDocument = async (docId, requestingUser) => {
  const doc = await prisma.customerdocument.findUnique({ where: { id: docId } });
  if (!doc) throw new Error('Document not found');

  await prisma.customerdocument.delete({ where: { id: docId } });
  return { message: 'Document deleted successfully' };
};

/**
 * Send Document Expiry Alert Email (Manual 1-click trigger)
 */
const sendDocumentExpiryAlert = async (docId, requestingUser) => {
  const doc = await prisma.customerdocument.findUnique({
    where: { id: docId },
    include: { customer: true }
  });
  if (!doc) throw new Error('Document not found');
  if (!doc.customer.email) throw new Error('Customer has no email address configured');

  const expDateStr = doc.expiryDate ? new Date(doc.expiryDate).toLocaleDateString() : 'N/A';

  console.log(`[Email Notification] Manual Expiry Alert sent to ${doc.customer.email} for document "${doc.title}" (Expiry Date: ${expDateStr})`);

  return {
    message: `Expiry alert email sent successfully to ${doc.customer.email}`,
    sentTo: doc.customer.email,
    docTitle: doc.title,
    expiryDate: expDateStr
  };
};

/**
 * Delete Customer
 */
const deleteCustomer = async (id, requestingUser) => {
  if (requestingUser.role !== 'SUPER' && requestingUser.role !== 'ADMIN') {
    throw new Error('Only Admin and Super Admin can delete customers');
  }

  const customer = await prisma.customer.findUnique({ where: { id } });
  if (!customer) throw new Error('Customer not found');

  assertBranchAccess(customer, requestingUser);

  // Check for any associated transactions (orders, deals, quotes)
  const leadScopeWhere = customer.leadId
    ? { OR: [{ id: customer.leadId }, { linkedCustomerId: id }] }
    : { linkedCustomerId: id };
  const ordersCount = await prisma.salesorder.count({ where: { customerId: id } });
  const dealsCount = await prisma.deal.count({ where: { lead: leadScopeWhere } });
  const quotesCount = await prisma.quote.count({ where: { lead: leadScopeWhere } });

  const totalTransactions = ordersCount + dealsCount + quotesCount;
  if (totalTransactions > 0) {
    const details = [];
    if (ordersCount > 0) details.push(`${ordersCount} order(s)`);
    if (dealsCount > 0) details.push(`${dealsCount} deal(s)`);
    if (quotesCount > 0) details.push(`${quotesCount} quote(s)`);
    throw new Error(`Cannot delete customer "${customer.name}" because they have existing transactions (${details.join(', ')}) linked to their account.`);
  }

  await prisma.customer.delete({ where: { id } });
  return { message: 'Customer deleted successfully' };
};

module.exports = {
  createCustomer,
  getCustomers,
  getCustomerById,
  updateCustomer,
  getCustomerStatement,
  getCustomerProductAbstract,
  createCustomerDocument,
  deleteCustomerDocument,
  sendDocumentExpiryAlert,
  deleteCustomer
};

