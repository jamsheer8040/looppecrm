const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();
const { branchFilter, getBranchId } = require('../utils/branchScope');
const { fail, dubaiDay } = require('../utils/leadLifecycle');
const { text } = require('../utils/purchase');
const { getUserPermissions } = require('./privilege.service');

const VALID_SOURCES = new Set(['SUPPLIER', 'MANAGER']);
const SORT_FIELDS = {
  quoteReceivedDate: 'quoteReceivedDate',
  unitCost: 'unitCost',
  productName: 'productName',
  supplierName: 'supplierName',
  costSource: 'costSource',
  createdAt: 'createdAt',
  quoteNumber: 'quoteNumber'
};

async function hasAnyPermission(user, checks) {
  if (user?.role === 'SUPER') return true;
  const eff = (await getUserPermissions(user.id)).effectivePermissions || {};
  return checks.some(([moduleName, action]) => eff[moduleName]?.[action]);
}

function parseQuoteDate(raw) {
  if (!raw) return new Date(`${dubaiDay()}T00:00:00Z`);
  if (raw instanceof Date && Number.isFinite(raw.getTime())) {
    return new Date(`${raw.toISOString().slice(0, 10)}T00:00:00Z`);
  }
  const str = String(raw).trim().slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) {
    const parsed = new Date(`${str}T00:00:00Z`);
    if (Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === str) return parsed;
  }
  const fallback = new Date(raw);
  if (Number.isFinite(fallback.getTime())) return fallback;
  return new Date(`${dubaiDay()}T00:00:00Z`);
}

function normalizeQuoteItemCostMeta(raw) {
  if (!raw || typeof raw !== 'object') {
    return { costSource: null, supplierId: null, supplierQuoteDate: null, supplierQuoteRef: null, supplierQuoteNotes: null };
  }
  const source = typeof raw.costSource === 'string' ? raw.costSource.trim().toUpperCase() : '';
  if (!VALID_SOURCES.has(source)) {
    return { costSource: null, supplierId: null, supplierQuoteDate: null, supplierQuoteRef: null, supplierQuoteNotes: null };
  }
  const supplierId = source === 'SUPPLIER' && typeof raw.supplierId === 'string' && raw.supplierId.trim()
    ? raw.supplierId.trim()
    : null;
  if (source === 'SUPPLIER' && !supplierId) {
    return { costSource: null, supplierId: null, supplierQuoteDate: null, supplierQuoteRef: null, supplierQuoteNotes: null };
  }
  return {
    costSource: source,
    supplierId,
    supplierQuoteDate: parseQuoteDate(raw.supplierQuoteDate),
    supplierQuoteRef: raw.supplierQuoteRef ? String(raw.supplierQuoteRef).trim().slice(0, 200) : null,
    supplierQuoteNotes: raw.supplierQuoteNotes ? String(raw.supplierQuoteNotes).trim().slice(0, 2000) : null
  };
}

async function listSupplierOptions(query = {}, user, req = null) {
  const allowed = await hasAnyPermission(user, [
    ['quotes', 'view'], ['quotes', 'create'], ['quotes', 'edit'],
    ['purchases', 'view'], ['purchases', 'create'], ['purchases', 'suppliers']
  ]);
  if (!allowed) fail('Permission required to view suppliers', 403);

  const search = query.search ? text(String(query.search), 200, false, 'Search') : null;
  const where = {
    ...branchFilter(user, req),
    isActive: true,
    ...(search ? { name: { contains: search } } : {})
  };
  return prisma.supplier.findMany({
    where,
    select: { id: true, name: true, contactName: true, phone: true, email: true, branchId: true },
    orderBy: { name: 'asc' },
    take: 100
  });
}

async function quickCreateSupplier(input = {}, user) {
  const allowed = await hasAnyPermission(user, [
    ['quotes', 'create'], ['quotes', 'edit'], ['purchases', 'suppliers']
  ]);
  if (!allowed) fail('Permission required to add suppliers', 403);

  const data = {
    name: text(input.name, 200, true, 'Supplier name'),
    contactName: text(input.contactName, 200, false, 'Contact name'),
    email: text(input.email, 254, false, 'Email'),
    phone: text(input.phone, 50, false, 'Phone'),
    address: text(input.address, 2000, false, 'Address'),
    isActive: true,
    branchId: getBranchId(user)
  };
  if (data.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) {
    fail('Enter a valid supplier email');
  }
  try {
    return await prisma.supplier.create({
      data,
      select: { id: true, name: true, contactName: true, phone: true, email: true, branchId: true }
    });
  } catch (err) {
    if (err.code === 'P2002') fail('A supplier with this name already exists in this branch', 409);
    throw err;
  }
}

async function syncQuoteCostHistory(quote, itemsList = [], user) {
  if (!quote?.id) return;
  await prisma.supplierpricequote.deleteMany({ where: { quoteId: quote.id } });

  const mapped = itemsList.filter(it => it && (it.costSource === 'SUPPLIER' || it.costSource === 'MANAGER') && it.productName);
  if (!mapped.length) return;

  const supplierIds = [...new Set(mapped.map(it => it.supplierId).filter(Boolean))];
  const suppliers = supplierIds.length
    ? await prisma.supplier.findMany({
        where: { id: { in: supplierIds }, branchId: quote.branchId },
        select: { id: true, name: true }
      })
    : [];
  const supplierById = new Map(suppliers.map(s => [s.id, s.name]));

  let currency = 'AED';
  try {
    const curSetting = await prisma.systemsetting.findUnique({ where: { key: 'defaultCurrency' } });
    if (curSetting?.value && /^[A-Z]{3}$/.test(curSetting.value)) currency = curSetting.value;
  } catch { /* keep AED default */ }

  const rows = [];
  for (const it of mapped) {
    const isManager = it.costSource === 'MANAGER';
    const supName = isManager ? 'Provided by Manager' : supplierById.get(it.supplierId);
    if (!supName) continue;
    rows.push({
      branchId: quote.branchId,
      quoteId: quote.id,
      quoteNumber: quote.quoteNumber || null,
      productName: String(it.productName).trim().slice(0, 255),
      unitCost: Number(it.unitCost || 0),
      currency,
      costSource: it.costSource,
      supplierId: isManager ? null : it.supplierId,
      supplierName: supName.slice(0, 200),
      quoteReceivedDate: parseQuoteDate(it.supplierQuoteDate),
      quoteRef: it.supplierQuoteRef ? String(it.supplierQuoteRef).trim().slice(0, 200) : null,
      notes: it.supplierQuoteNotes ? String(it.supplierQuoteNotes).trim().slice(0, 2000) : null,
      createdById: user?.id || null
    });
  }

  if (rows.length) {
    await prisma.supplierpricequote.createMany({ data: rows });
  }
}

async function listPriceHistory(query = {}, user, req = null) {
  const allowed = await hasAnyPermission(user, [
    ['purchases', 'view'], ['quotes', 'view'], ['reports', 'view']
  ]);
  if (!allowed) fail('Permission required to view supplier price history', 403);

  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(query.limit, 10) || 25));
  const sortField = SORT_FIELDS[query.sortBy] || 'quoteReceivedDate';
  const sortDir = query.sortDir === 'asc' ? 'asc' : 'desc';

  const baseWhere = { ...branchFilter(user, req) };
  const where = { ...baseWhere };

  if (query.costSource && VALID_SOURCES.has(String(query.costSource).toUpperCase())) {
    where.costSource = String(query.costSource).toUpperCase();
  }
  if (query.supplierId) {
    where.supplierId = String(query.supplierId);
  }
  if (query.fromDate || query.toDate) {
    where.quoteReceivedDate = {};
    if (query.fromDate && /^\d{4}-\d{2}-\d{2}$/.test(String(query.fromDate))) {
      where.quoteReceivedDate.gte = new Date(`${query.fromDate}T00:00:00Z`);
    }
    if (query.toDate && /^\d{4}-\d{2}-\d{2}$/.test(String(query.toDate))) {
      where.quoteReceivedDate.lte = new Date(`${query.toDate}T23:59:59Z`);
    }
    if (!Object.keys(where.quoteReceivedDate).length) delete where.quoteReceivedDate;
  }
  if (query.search) {
    const s = String(query.search).trim().slice(0, 200);
    if (s) {
      where.OR = [
        { productName: { contains: s } },
        { supplierName: { contains: s } },
        { quoteNumber: { contains: s } },
        { quoteRef: { contains: s } }
      ];
    }
  }

  const orderBy = sortField === 'createdAt'
    ? [{ createdAt: sortDir }]
    : [{ [sortField]: sortDir }, { createdAt: 'desc' }];

  const [items, total, supplierCount, managerCount, distinctProducts, branchSuppliers] = await Promise.all([
    prisma.supplierpricequote.findMany({
      where,
      skip: (page - 1) * limit,
      take: limit,
      orderBy,
      include: {
        supplier: { select: { id: true, name: true, phone: true, email: true } },
        createdBy: { select: { id: true, name: true } }
      }
    }),
    prisma.supplierpricequote.count({ where }),
    prisma.supplierpricequote.count({ where: { ...baseWhere, costSource: 'SUPPLIER' } }),
    prisma.supplierpricequote.count({ where: { ...baseWhere, costSource: 'MANAGER' } }),
    prisma.supplierpricequote.groupBy({ by: ['productName'], where: baseWhere }),
    prisma.supplier.findMany({
      where: { ...baseWhere, isActive: true },
      select: { id: true, name: true },
      orderBy: { name: 'asc' },
      take: 200
    })
  ]);

  return {
    items,
    total,
    page,
    limit,
    totalPages: Math.ceil(total / limit),
    summary: {
      totalRecords: supplierCount + managerCount,
      supplierCount,
      managerCount,
      uniqueProducts: distinctProducts.length
    },
    suppliers: branchSuppliers
  };
}

function parsePoSupplierName(purchase) {
  if (purchase?.supplier?.name) return purchase.supplier.name;
  try {
    const snap = JSON.parse(purchase?.supplierSnapshot || '{}');
    if (snap?.name) return snap.name;
  } catch { /* ignore snapshot parse error */ }
  return 'Supplier';
}

async function getItemPriceHistory(query = {}, user, req = null) {
  const allowed = await hasAnyPermission(user, [
    ['purchases', 'view'], ['purchases', 'create'], ['purchases', 'edit'],
    ['quotes', 'view'], ['reports', 'view']
  ]);
  if (!allowed) fail('Permission required to view item price history', 403);

  const productId = typeof query.productId === 'string' && query.productId.trim() ? query.productId.trim() : null;
  let searchName = typeof query.name === 'string' ? query.name.trim().slice(0, 200) : '';
  const excludePurchaseId = typeof query.excludePurchaseId === 'string' && query.excludePurchaseId.trim()
    ? query.excludePurchaseId.trim()
    : null;

  if (!searchName && productId) {
    const prod = await prisma.product.findUnique({ where: { id: productId }, select: { name: true } });
    if (prod?.name) searchName = prod.name;
  }

  if (!searchName && !productId) {
    return { itemName: '', fromQuotations: [], fromPurchaseOrders: [] };
  }

  const branchWhere = { ...branchFilter(user, req) };

  const quoteWhere = {
    ...branchWhere,
    ...(searchName ? { productName: { contains: searchName } } : {})
  };

  const poOr = [];
  if (productId) poOr.push({ productId });
  if (searchName) poOr.push({ name: { contains: searchName } });

  const poItemWhere = {
    purchase: {
      ...branchWhere,
      status: { not: 'CANCELLED' },
      ...(excludePurchaseId ? { id: { not: excludePurchaseId } } : {})
    },
    ...(poOr.length ? { OR: poOr } : {})
  };

  const [quoteRows, poRows] = await Promise.all([
    searchName
      ? prisma.supplierpricequote.findMany({
          where: quoteWhere,
          orderBy: [{ quoteReceivedDate: 'desc' }, { createdAt: 'desc' }],
          take: 50,
          include: {
            supplier: { select: { id: true, name: true, phone: true, email: true } },
            createdBy: { select: { id: true, name: true } }
          }
        })
      : Promise.resolve([]),
    prisma.purchaseitem.findMany({
      where: poItemWhere,
      orderBy: [{ purchase: { createdAt: 'desc' } }, { position: 'asc' }],
      take: 50,
      include: {
        purchase: {
          select: {
            id: true,
            number: true,
            status: true,
            currency: true,
            supplierId: true,
            supplierSnapshot: true,
            expectedDate: true,
            quoteRef: true,
            createdAt: true,
            supplier: { select: { id: true, name: true } },
            createdBy: { select: { id: true, name: true } }
          }
        }
      }
    })
  ]);

  const fromQuotations = quoteRows.map(q => ({
    id: q.id,
    origin: 'QUOTATION',
    productName: q.productName,
    costSource: q.costSource,
    supplierId: q.supplierId,
    supplierName: q.supplierName,
    unitCost: Number(q.unitCost),
    currency: q.currency,
    date: q.quoteReceivedDate,
    quoteId: q.quoteId,
    quoteNumber: q.quoteNumber,
    vendorRef: q.quoteRef,
    notes: q.notes,
    createdBy: q.createdBy?.name || null
  }));

  const fromPurchaseOrders = poRows.map(it => ({
    id: it.id,
    origin: 'PURCHASE_ORDER',
    productName: it.name,
    purchaseId: it.purchase.id,
    poNumber: it.purchase.number,
    poStatus: it.purchase.status,
    supplierId: it.purchase.supplierId,
    supplierName: parsePoSupplierName(it.purchase),
    quantity: it.quantity,
    unitCost: Number(it.unitCost),
    currency: it.purchase.currency,
    date: it.purchase.createdAt,
    expectedDate: it.purchase.expectedDate,
    quoteRef: it.purchase.quoteRef,
    createdBy: it.purchase.createdBy?.name || null
  }));

  return {
    itemName: searchName,
    fromQuotations,
    fromPurchaseOrders
  };
}

module.exports = {
  normalizeQuoteItemCostMeta,
  listSupplierOptions,
  quickCreateSupplier,
  syncQuoteCostHistory,
  listPriceHistory,
  getItemPriceHistory
};
