const { PrismaClient } = require('@prisma/client');
const { randomUUID, createHash } = require('node:crypto');
const prisma = new PrismaClient();
const { branchFilter, getBranchId, assertBranchAccess } = require('../utils/branchScope');
const { fail } = require('../utils/leadLifecycle');
const { text, date, lines, totals, dubaiDay } = require('../utils/purchase');
const { decimalsOf } = require('../utils/quoteCurrency');
const { getUserPermissions } = require('./privilege.service');
const statuses = ['DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'PARTIALLY_RECEIVED', 'RECEIVED', 'CANCELLED'];
const person = { select: { id: true, name: true } };
const include = { supplier: true, createdBy: person, salesOrder: { select: { id: true, orderNumber: true } }, items: { orderBy: { position: 'asc' } } };
async function rules(user, action = 'view') {
  if (user.role === 'SUPER') return { scope: 'ALL' };
  const entry = (await getUserPermissions(user.id)).effectivePermissions.purchases || {};
  if (!entry.view || !entry[action]) fail('Purchase permission required', 403);
  if (action === 'approve' && !['ADMIN', 'MANAGER'].includes(user.role)) fail('Only SUPER, ADMIN and MANAGER may approve purchases', 403);
  return entry;
}
async function get(id, user, action = 'view') {
  const permissions = await rules(user, action);
  const item = await prisma.purchaseorder.findUnique({ where: { id }, include: { ...include,
    events: { include: { actor: person }, orderBy: { createdAt: 'desc' } },
    receipts: { include: { receivedBy: person, items: { include: { purchaseItem: true } } }, orderBy: { createdAt: 'desc' } } } });
  if (!item) fail('Purchase order not found', 404);
  assertBranchAccess(item, user);
  if (permissions.scope !== 'ALL' && item.createdById !== user.id) fail('Purchase order is outside your access scope', 403);
  return item;
}
function pagination(query) {
  const page = Number(query.page || 1), limit = Number(query.limit || 20);
  if (!Number.isSafeInteger(page) || page < 1 || !Number.isSafeInteger(limit) || limit < 1 || limit > 100) fail('Invalid pagination');
  return { page, limit };
}
async function list(query, user, req) {
  const permissions = await rules(user), { page, limit } = pagination(query);
  const where = { ...branchFilter(user, req), ...(permissions.scope === 'ALL' ? {} : { createdById: user.id }) };
  if (query.status) { if (!statuses.includes(query.status)) fail('Invalid status'); where.status = query.status; }
  if (query.search) { const search = text(query.search, 200); where.OR = [{ number: { contains: search } }, { supplier: { name: { contains: search } } }, { quoteRef: { contains: search } }, { salesOrder: { orderNumber: { contains: search } } }]; }
  const [items, total] = await Promise.all([prisma.purchaseorder.findMany({ where, include, skip: (page - 1) * limit, take: limit, orderBy: { createdAt: 'desc' } }), prisma.purchaseorder.count({ where })]);
  return { items, total, page, limit };
}
async function suppliers(query, user, req) {
  await rules(user); const { page, limit } = pagination(query);
  const where = { ...branchFilter(user, req), ...(query.search ? { name: { contains: text(query.search, 200) } } : {}), ...(query.active === 'true' ? { isActive: true } : {}) };
  const [items, total] = await Promise.all([prisma.supplier.findMany({ where, skip: (page - 1) * limit, take: limit, orderBy: { name: 'asc' } }), prisma.supplier.count({ where })]);
  return { items, total };
}
async function saveSupplier(id, input, user) {
  await rules(user, 'suppliers');
  const data = { name: text(input.name, 200, true), contactName: text(input.contactName, 200), email: text(input.email, 254), phone: text(input.phone, 50), address: text(input.address, 2000) };
  if (data.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) fail('Enter a valid supplier email');
  if (input.isActive != null && typeof input.isActive !== 'boolean') fail('Invalid active flag');
  data.isActive = input.isActive ?? true;
  try {
    if (!id) return await prisma.supplier.create({ data: { ...data, branchId: getBranchId(user) } });
    const current = await prisma.supplier.findUnique({ where: { id } });
    if (!current) fail('Supplier not found', 404);
    assertBranchAccess(current, user);
    if (!Number.isSafeInteger(input.expectedRevision)) fail('Refresh the supplier before saving', 409);
    const saved = await prisma.supplier.updateMany({ where: { id, revision: input.expectedRevision }, data: { ...data, revision: { increment: 1 } } });
    if (!saved.count) fail('Supplier changed. Refresh before saving.', 409);
    return prisma.supplier.findUnique({ where: { id } });
  } catch (error) { if (error.code === 'P2002') fail('A supplier with this name already exists in this branch', 409); throw error; }
}
async function source(id, user) {
  await rules(user, 'create');
  if (user.role !== 'SUPER' && !(await getUserPermissions(user.id)).effectivePermissions.orders?.view) fail('Sales order view permission required', 403);
  const order = await require('./order.service').getOrderById(id, user);
  if (order.branchId !== getBranchId(user)) fail('Select a sales order in the active branch');
  return { id: order.id, number: order.orderNumber, items: order.items.map(item => ({ name: item.productName, quantity: item.quantity, unitCost: '0', taxRate: '0', productId: null })) };
}
async function products(query, user, req) {
  await rules(user, 'create');
  return prisma.product.findMany({ where: { ...branchFilter(user, req), isActive: true, ...(query.search ? { name: { contains: text(query.search, 200) } } : {}) }, select: { id: true, name: true, unitCost: true }, take: 100, orderBy: { name: 'asc' } });
}
async function data(input, user, current) {
  const branchId = current?.branchId || getBranchId(user);
  const supplier = await prisma.supplier.findUnique({ where: { id: text(input.supplierId, 100, true, 'Supplier selection') } });
  if (!supplier?.isActive || supplier.branchId !== branchId) fail('Select an active supplier in this branch');
  const expectedDate = date(input.expectedDate);
  if (input.expectedDate !== current?.expectedDate.toISOString().slice(0, 10) && input.expectedDate < dubaiDay()) fail('Expected delivery must be today or later (Dubai)');
  if (!/^[A-Z]{3}$/.test(input.currency || '')) fail('Use a three-letter currency code');
  const items = lines(input.items, decimalsOf(input.currency));
  for (const item of items) if (item.productId) {
    const product = await prisma.product.findUnique({ where: { id: item.productId } });
    if (!product?.isActive || product.branchId !== branchId) fail('Select active products in the purchase branch');
  }
  return { branchId, supplierId: supplier.id, supplierSnapshot: JSON.stringify({ name: supplier.name, contactName: supplier.contactName, email: supplier.email, phone: supplier.phone, address: supplier.address }), expectedDate, currency: input.currency, quoteRef: text(input.quoteRef, 200, false, 'Quote Ref'), notes: text(input.notes, 5000), ...totals(items), items };
}
async function nextNumber(db = prisma) {
  const year = dubaiDay().slice(0, 4);
  const pattern = `^PO-${year}-[0-9]{5,9}$`;
  const [result] = await db.$queryRaw`SELECT COALESCE(MAX(CAST(SUBSTRING(number, 9) AS UNSIGNED)), 0) AS maximum FROM purchaseorder WHERE number REGEXP ${pattern}`;
  const next = Number(result.maximum) + 1;
  if (!Number.isSafeInteger(next) || next > 999999999) fail('PO numbering limit reached');
  return `PO-${year}-${String(next).padStart(5, '0')}`;
}
async function numberPreview(user) { await rules(user, 'create'); return { number: await nextNumber() }; }
async function pdf(id, user) {
  const order = await get(id, user);
  const branch = await prisma.branch.findUnique({ where: { id: order.branchId }, select: { name: true } });
  const company = require('./companyProfile.service');
  const issuer = await company.getProfile();
  const { render } = await require('./documentTemplates.service').resolveRenderer('purchase_order');
  return { number: order.number, buffer: await render(order, branch, { issuer, logo: await company.logoPath(issuer) }) };
}
async function emailPreview(id, user) {
  const order = await get(id, user);
  const sender = await prisma.user.findUnique({ where: { id: user.id }, select: { name: true, email: true } });
  const issuer = await require('./companyProfile.service').getProfile();
  return { number: order.number, from: sender.email, fromName: sender.name, to: order.supplier.email || '',
    subject: `Purchase Order ${order.number} - ${issuer.name}`,
    body: `Dear ${order.supplier.contactName || order.supplier.name},\n\nPlease find attached our purchase order ${order.number}${order.quoteRef ? ' against your quotation ' + order.quoteRef : ''}.\n\nExpected delivery: ${new Date(order.expectedDate).toLocaleDateString('en-GB', { timeZone: 'Asia/Dubai' })}\nOrder total: ${order.currency} ${Number(order.total).toFixed(decimalsOf(order.currency))}\n\nKindly confirm receipt of this purchase order and the expected delivery schedule.\n\nRegards,\n${sender.name}\n${issuer.name}` };
}
async function emailDraft(id, input, user) {
  const preview = await emailPreview(id, user);
  if (!input || Object.keys(input).some(key => !['to', 'subject', 'body'].includes(key))) fail('Invalid email draft fields');
  const document = await pdf(id, user);
  return { number: preview.number, buffer: require('../utils/purchaseEmail')({ ...preview, ...input, pdf: document.buffer }) };
}
async function emailHandoff(id, input, user) {
  const preview = await emailPreview(id, user);
  if (!input || Object.keys(input).some(key => !['to', 'subject', 'body'].includes(key))) fail('Invalid email draft fields');
  const document = await pdf(id, user);
  const details = { ...preview, ...input };
  const eml = require('../utils/purchaseEmail')({ ...details, pdf: document.buffer });
  return require('../utils/emailHandoff').issue(user.id, { from: preview.from, fromName: preview.fromName,
    to: input.to, subject: input.subject, body: input.body, filename: document.number.replace(/[^A-Za-z0-9_-]/g, '_') + '.pdf',
    pdfBase64: document.buffer.toString('base64'), emlBase64: eml.toString('base64') });
}
async function create(input, user) {
  await rules(user, 'create');
  const prepared = await data(input, user); const items = prepared.items; delete prepared.items;
  if (input.salesOrderId) await source(input.salesOrderId, user);
  // The unique number index arbitrates concurrent saves. A collision rolls back
  // the whole create, then retries in a fresh transaction using the new maximum.
  for (let attempt = 0; attempt < 20; attempt++) {
    try { return await prisma.$transaction(async tx => tx.purchaseorder.create({ data: { ...prepared, number: await nextNumber(tx), createdById: user.id, salesOrderId: input.salesOrderId || null,
      items: { create: items }, events: { create: { actorId: user.id, message: 'Purchase order created as draft' } } }, include })); }
    catch (error) { if (!['P2002', 'P2034'].includes(error.code)) throw error; }
  }
  fail('Another purchase is being saved. Please try again.', 409);
}
function revision(item, input) { if (!Number.isSafeInteger(input.expectedRevision) || item.revision !== input.expectedRevision) fail('Purchase changed. Refresh before saving.', 409); }
async function lock(tx, item, extra = {}) {
  const result = await tx.purchaseorder.updateMany({ where: { id: item.id, revision: item.revision, status: item.status }, data: { ...extra, revision: { increment: 1 } } });
  if (result.count !== 1) fail('Purchase changed. Refresh before saving.', 409);
}
async function update(id, input, user) {
  const item = await get(id, user, 'edit'); revision(item, input);
  if (item.status !== 'DRAFT') fail('Only draft purchases may be edited', 409);
  const prepared = await data(input, user, item); const items = prepared.items; delete prepared.items;
  await prisma.$transaction(async tx => {
    await lock(tx, item, prepared);
    await tx.purchaseitem.deleteMany({ where: { purchaseId: id } });
    await tx.purchaseitem.createMany({ data: items.map(line => ({ ...line, purchaseId: id })) });
    await tx.purchaseevent.create({ data: { purchaseId: id, actorId: user.id, message: 'Draft purchase updated' } });
  });
  return get(id, user);
}
async function action(id, input, user, action) {
  const item = await get(id, user, ['approve', 'return'].includes(action) ? 'approve' : 'edit'); revision(item, input);
  const transition = { submit: ['DRAFT', 'PENDING_APPROVAL'], approve: ['PENDING_APPROVAL', 'APPROVED'], return: ['PENDING_APPROVAL', 'DRAFT'] }[action];
  let status, message;
  if (action === 'cancel') {
    if (!['DRAFT', 'PENDING_APPROVAL', 'APPROVED'].includes(item.status)) fail('Received purchases cannot be cancelled', 409);
    if (item.status === 'APPROVED') await rules(user, 'approve');
    status = 'CANCELLED'; message = `Cancelled: ${text(input.reason, 2000, true)}`;
  } else {
    if (!transition || item.status !== transition[0]) fail('This action is not available for the current status', 409);
    status = transition[1]; message = action === 'return' ? `Returned to draft: ${text(input.reason, 2000, true)}` : action === 'approve' ? 'Purchase approved' : 'Purchase submitted for approval';
  }
  await prisma.$transaction(async tx => { await lock(tx, item, { status }); await tx.purchaseevent.create({ data: { purchaseId: id, actorId: user.id, message } }); });
  return get(id, user);
}
async function receive(id, input, user) {
  const item = await get(id, user, 'receive');
  if (!/^[a-zA-Z0-9_-]{16,80}$/.test(input.requestKey || '')) fail('A valid receipt request key is required');
  const receivedDate = date(input.receivedDate), notes = text(input.notes, 5000);
  if (input.receivedDate > dubaiDay() || input.receivedDate < dubaiDay(item.createdAt)) fail('Receipt date must be between purchase creation and today (Dubai)');
  if (!Array.isArray(input.items) || !input.items.length || input.items.length > 100) fail('Enter received quantities');
  const seen = new Set();
  const entries = input.items.map(line => {
    if (typeof line.id !== 'string' || seen.has(line.id) || !Number.isSafeInteger(line.quantity) || line.quantity <= 0) fail('Each receipt item needs a unique ID and positive whole quantity');
    seen.add(line.id); return { purchaseItemId: line.id, quantity: line.quantity };
  }).sort((a, b) => a.purchaseItemId.localeCompare(b.purchaseItemId));
  const fingerprint = createHash('sha256').update(JSON.stringify({ entries, receivedDate: input.receivedDate, notes })).digest('hex');
  const where = { purchaseId_requestKey: { purchaseId: id, requestKey: input.requestKey } };
  const replay = saved => { if (saved.fingerprint !== fingerprint || saved.receivedById !== user.id) fail('Receipt request key already used with different details', 409); return saved; };
  const prior = await prisma.goodsreceipt.findUnique({ where }); if (prior) return replay(prior);
  revision(item, input);
  if (!['APPROVED', 'PARTIALLY_RECEIVED'].includes(item.status)) fail('Only approved purchases can receive goods', 409);
  for (const entry of entries) { const line = item.items.find(line => line.id === entry.purchaseItemId); if (!line || entry.quantity > line.quantity - line.received) fail('Received quantity exceeds the outstanding quantity'); }
  const complete = item.items.every(line => line.received + (entries.find(entry => entry.purchaseItemId === line.id)?.quantity || 0) === line.quantity);
  try {
    return await prisma.$transaction(async tx => {
      await lock(tx, item, { status: complete ? 'RECEIVED' : 'PARTIALLY_RECEIVED' });
      for (const entry of entries) await tx.purchaseitem.update({ where: { id: entry.purchaseItemId }, data: { received: { increment: entry.quantity } } });
      const receipt = await tx.goodsreceipt.create({ data: { purchaseId: id, number: `GR-${randomUUID().slice(0, 18).toUpperCase()}`, receivedById: user.id, receivedDate, notes, requestKey: input.requestKey, fingerprint, items: { create: entries } } });
      await tx.purchaseevent.create({ data: { purchaseId: id, actorId: user.id, message: `${receipt.number}: ${complete ? 'All goods received' : 'Partial goods receipt recorded'}` } });
      return receipt;
    });
  } catch (error) { const saved = await prisma.goodsreceipt.findUnique({ where }); if (saved) return replay(saved); throw error; }
}
module.exports = { rules, get, list, suppliers, saveSupplier, source, products, create, update, action, receive, numberPreview, pdf, emailPreview, emailDraft, emailHandoff };
