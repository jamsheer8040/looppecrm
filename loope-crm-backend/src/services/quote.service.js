const { PrismaClient } = require('@prisma/client');
const socketUtil = require('../socket');
const eventBus = require('../utils/eventBus');
const Triggers = require('../automation/triggers');

const prisma = new PrismaClient();
const { branchFilter, getBranchId, assertBranchAccess } = require('../utils/branchScope');
const { lifecycleChange, closed } = require('../utils/leadLifecycle');
const { setAccountManager, usualOwner, currentManager, setFirstOwner } = require('../utils/accountOwner');
const { readGlobalDiscount, afterDiscount, quoteTotals, sectionNets } = require('../utils/quoteDiscount');
const { orderCost } = require('../utils/orderMargin');
const { readQuoteCurrency, lineToBase, groupToBase, currencyFields } = require('../utils/quoteCurrency');
const { loadMoney } = require('../utils/branchCurrency');
const { newAssignee, changeAssignee, notifyAssigned } = require('../utils/assignee');
const { persistLead } = require('../utils/persistLead');
const { normalizeQuoteItemCostMeta, syncQuoteCostHistory } = require('./supplierPriceQuote.service');
const fail = (message, statusCode = 400) => { throw { statusCode, message }; };
const SENT_CHANNELS = ['EMAIL', 'WHATSAPP', 'IN_PERSON', 'OTHER'];
// A quote may be shared once it no longer awaits (or failed) internal approval.
const canMarkSent = quote => ['APPROVED', 'ACCEPTED'].includes(quote.status) || (quote.status === 'DRAFT' && !quote.requiresApproval);
// Sent markers describe the current content. Editing or recalling clears the marker; history remains.
const clearSentData = (quote, actorId, reason) => quote.sentAt
  ? { sentAt: null, sentById: null, events: { create: { type: 'SENT_MARKER_CLEARED', note: reason, actorId } } }
  : {};
// Agents see quotations they are responsible for: assigned to them, the deal they own, quotations they created,
// or (for quotations without a deal) leads they own and customers they manage.
const LEAD_ACCESS = { select: { id: true, assignedToId: true, company: true, firstName: true, lastName: true, phone: true, email: true, branchId: true, linkedCustomerId: true, parentLeadId: true, customer: { select: { id: true, name: true, accountManagerId: true } }, linkedCustomer: { select: { id: true, name: true, accountManagerId: true } } } };
const ownsQuote = (quote, user) => quote.assignedToId === user.id || quote.deal?.ownerId === user.id || quote.createdById === user.id ||
  quote.lead?.assignedToId === user.id || quote.lead?.customer?.accountManagerId === user.id || quote.lead?.linkedCustomer?.accountManagerId === user.id;
const assertQuoteOwner = (quote, user) => {
  if (user.role === 'AGENT' && !ownsQuote(quote, user)) fail('Unauthorized access to this quote', 403);
};
const agentScope = user => ({ OR: [{ assignedToId: user.id }, { deal: { ownerId: user.id } }, { createdById: user.id }, { lead: { assignedToId: user.id } }, { lead: { customer: { accountManagerId: user.id } } }] });

/**
 * Helper to generate auto-incrementing numbers: QT-YYYY-NNNN or SO-YYYY-NNNN
 */
const generateReferenceNumber = async (prefix) => {
  const year = new Date().getFullYear();
  const searchPattern = `${prefix}-${year}`;
  
  const lastRecord = await (prefix === 'QT' 
    ? prisma.quote.findFirst({
        where: { quoteNumber: { startsWith: searchPattern } },
        orderBy: { quoteNumber: 'desc' },
        select: { quoteNumber: true }
      })
    : prisma.salesorder.findFirst({
        where: { orderNumber: { startsWith: searchPattern } },
        orderBy: { orderNumber: 'desc' },
        select: { orderNumber: true }
      })
  );

  let nextSequence = 1;
  if (lastRecord) {
    const lastNumber = lastRecord.quoteNumber || lastRecord.orderNumber;
    const parts = lastNumber.split('-');
    const lastSeq = parseInt(parts[parts.length - 1]);
    if (!isNaN(lastSeq)) {
      nextSequence = lastSeq + 1;
    }
  }
  
  const sequence = nextSequence.toString().padStart(4, '0');
  return `${prefix}-${year}-${sequence}`;
};

/**
 * Helper for quote calculations
 */
// decimals: of the branch's base currency
const calculateItemsFinance = (items, decimals) => {
  let subTotal = 0;
  let totalDiscountValue = 0;
  let grossTotal = 0;

  const processedItems = items.map(item => {
    const quantity = parseInt(item.quantity);
    const unitPrice = parseFloat(item.unitPrice || 0);
    const unitCost = parseFloat(item.unitCost || 0);
    const itemDiscount = parseFloat(item.discountPercent || 0);

    const margin = unitPrice > 0 ? (((unitPrice - unitCost) / unitPrice) * 100).toFixed(2) : 0;
    const originalPrice = quantity * unitPrice;
    const discountValue = originalPrice * (itemDiscount / 100);
    const totalPrice = originalPrice - discountValue;

    subTotal += originalPrice;
    totalDiscountValue += discountValue;
    grossTotal += totalPrice;

    return {
      productName: item.productName,
      description: item.description || null,
      quantity,
      unitPrice,
      unitCost,
      discountPercent: itemDiscount,
      totalPrice: parseFloat(totalPrice.toFixed(decimals)),
      margin: parseFloat(margin),
      ...normalizeQuoteItemCostMeta(item)
    };
  });

  const overallDiscountPercent = subTotal > 0 
    ? ((totalDiscountValue / subTotal) * 100).toFixed(2)
    : 0;

  return {
    processedItems,
    totalAmount: parseFloat(grossTotal.toFixed(decimals)),
    overallDiscountPercent: parseFloat(overallDiscountPercent)
  };
};

/**
 * Helper to automatically transition deal pipeline stage based on quote lifecycle
 */
const autoTransitionDealStage = async (dealId, stageKeyword) => {
  try {
    const deal = await prisma.deal.findUnique({
      where: { id: dealId },
      include: { stage: true }
    });
    if (!deal) return;

    // Search for target stage matching keyword ('Proposal' or 'Negotiation') for deal's branch
    let targetStage = await prisma.pipelinestage.findFirst({
      where: {
        branchId: deal.branchId,
        name: { contains: stageKeyword }
      },
      orderBy: { order: 'asc' }
    });

    if (!targetStage) {
      // Fallback by order: Proposal = 2, Negotiation = 3
      const targetOrder = stageKeyword === 'Proposal' ? 2 : 3;
      targetStage = await prisma.pipelinestage.findFirst({
        where: { branchId: deal.branchId, order: targetOrder }
      });
    }

    if (targetStage && deal.stageId !== targetStage.id) {
      await prisma.deal.update({
        where: { id: dealId },
        data: {
          stageId: targetStage.id,
          probability: targetStage.probability
        }
      });

      const io = socketUtil.getIo();
      if (io) {
        io.emit('deal:stage_updated', {
          dealId: deal.id,
          newStageId: targetStage.id,
          dealTitle: deal.title
        });
      }
      console.log(`[Pipeline Automation] Deal "${deal.title}" automatically transitioned to "${targetStage.name}" stage.`);
    }
  } catch (err) {
    console.error('[Pipeline Automation] Auto-transition stage error:', err);
  }
};

/**
 * Create Quote
 */
function normalizeTermsConfig(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const pick = (k, max = 200) => {
    const entry = raw[k];
    if (!entry || typeof entry !== 'object') return { enabled: false, value: '' };
    return { enabled: Boolean(entry.enabled), value: String(entry.value || '').trim().slice(0, max) };
  };
  return {
    paymentTerms: pick('paymentTerms', 150),
    deliveryMethod: pick('deliveryMethod', 200),
    deliveryPeriod: pick('deliveryPeriod', 200),
    warranty: pick('warranty', 200)
  };
}

// Where a new quotation belongs: a deal (as before), or directly a customer or lead (no deal).
async function quoteTarget({ dealId, leadId, customerId }, user) {
  if (dealId) {
    const deal = await prisma.deal.findUnique({ where: { id: dealId }, select: { id: true, leadId: true, branchId: true, ownerId: true } });
    if (!deal) fail('Deal not found', 404);
    return { dealId: deal.id, leadId: deal.leadId, branchId: deal.branchId };
  }
  if (customerId) {
    const customer = await require('./customer.service').getCustomerById(customerId, user);
    if (!customer.leadId) fail('This customer has no lead record to attach the quotation to');
    return { dealId: null, leadId: customer.leadId, branchId: customer.branchId };
  }
  if (leadId) {
    const lead = await require('./lead.service').getLeadById(leadId, user);
    return { dealId: null, leadId: lead.id, branchId: lead.branchId };
  }
  fail('Choose the customer, lead or deal for this quotation');
}

// Who a new deal or quotation for this customer, lead or deal starts with.
async function defaultOwner(leadId, user) {
  const lead = await prisma.lead.findUnique({ where: { id: leadId }, select: { id: true, branchId: true, assignedToId: true, linkedCustomerId: true, parentLeadId: true } });
  const id = lead ? await usualOwner(prisma, lead, user) : user.id;
  return { id };
}
async function getDefaultOwner(target, user) {
  const { leadId, branchId } = await quoteTarget(target, user);
  assertBranchAccess({ branchId }, user);
  const { id } = await defaultOwner(leadId, user);
  return prisma.user.findUnique({ where: { id }, select: { id: true, name: true } });
}

// Item and group prices in a payload are in payload.currency; costs are always in the base currency of the quotation's branch.
const quoteCurrency = async (value, branchId, existing) => {
  const money = await loadMoney(prisma);
  return { fx: readQuoteCurrency(value, money.currencies, existing, money.codeFor(branchId)), decimals: money.decimalsFor(branchId) };
};

const createQuote = async (dealId, user, payload) => createQuoteFor({ dealId }, user, payload);

const createQuoteFor = async (target, user, payload) => {
  const { dealId, leadId: targetLeadId, branchId: targetBranchId } = await quoteTarget(target, user);
  const createdById = user.id;
  const { items, sections, mode = 'SIMPLE', notes, validUntil, quoteDate, termsConfig, convertedFrom } = payload;
  const globalDiscount = readGlobalDiscount(payload.globalDiscount);
  // The quotation belongs to the branch of its deal / lead.
  const branchId = getBranchId(user, null, payload.branchId || targetBranchId);
  const { fx, decimals } = await quoteCurrency(payload.currency, branchId);
  
  // Validation
  if (mode === 'SIMPLE') {
    if (!items || !Array.isArray(items) || items.length === 0) {
      throw new Error('SIMPLE quote requires at least one item');
    }
    items.forEach(it => {
      if (!it.productName) throw new Error('Product name is required for items');
      if (it.quantity <= 0) throw new Error('Quantity must be greater than 0');
      if (it.unitPrice < 0) throw new Error('Unit price cannot be negative');
    });
  } else if (mode === 'SECTIONED') {
    if (!sections || !Array.isArray(sections) || sections.length === 0) {
      throw new Error('SECTIONED quote requires at least one section');
    }
    sections.forEach(s => {
      if (!s.pricingMode) throw new Error('Section pricing mode is required');
      if (s.pricingMode === 'PER_ITEM') {
        if (s.items && Array.isArray(s.items)) {
          s.items.forEach(it => {
            if (!it.productName) throw new Error('Product name is required for items');
            if (it.quantity <= 0) throw new Error('Quantity must be greater than 0');
            if (it.unitPrice < 0) throw new Error('Unit price cannot be negative');
          });
        }
      } else if (s.pricingMode === 'GROUP_PRICE') {
        if (s.groupPrice === undefined || s.groupPrice === null || parseFloat(s.groupPrice) < 0) {
          throw new Error('Group price is required and must be non-negative');
        }
        if (s.items && Array.isArray(s.items)) {
          s.items.forEach(it => {
            if (!it.productName) throw new Error('Product name is required for scope items');
          });
        }
      }
    });
  }

  let totalAmount = 0;
  let overallDiscountPercent = 0;
  let processedItems = [];
  let processedSections = [];

  if (mode === 'SIMPLE') {
    const finance = calculateItemsFinance(items || [], decimals);
    processedItems = finance.processedItems.map((it, idx) => ({
      ...lineToBase(it, fx),
      order: idx,
      unitCost: it.unitCost || 0
    }));
    totalAmount = finance.totalAmount;
    overallDiscountPercent = finance.overallDiscountPercent;
  } else {
    // SECTIONED mode
    let subTotal = 0;
    let totalDiscountValue = 0;
    let grossTotal = 0;

    if (sections && Array.isArray(sections)) {
      for (let i = 0; i < sections.length; i++) {
        const section = sections[i];
        const sectionItems = [];
        let sectionTotal = 0;

        if (section.pricingMode === 'GROUP_PRICE') {
          sectionTotal = parseFloat(section.groupPrice || 0);
          if (section.items) {
            section.items.forEach((it, idx) => {
              sectionItems.push({
                productName: it.productName,
                description: it.description,
                quantity: Math.max(1, parseInt(it.quantity || 1)),
                unitCost: 0,
                unitPrice: 0,
                totalPrice: 0,
                margin: 0,
                discountPercent: 0,
                order: idx
              });
            });
          }
        } else {
          // PER_ITEM pricingMode
          if (section.items) {
            section.items.forEach((it, idx) => {
              const quantity = Math.max(1, parseInt(it.quantity || 1));
              const unitPrice = parseFloat(it.unitPrice || 0);
              const unitCost = parseFloat(it.unitCost || 0);
              const discount = parseFloat(it.discountPercent || 0);

              const totalPrice = quantity * unitPrice * (1 - discount / 100);
              const margin = unitPrice > 0 ? ((unitPrice - unitCost) / unitPrice) * 100 : 0;
              
              const processedItem = lineToBase({
                productName: it.productName,
                description: it.description,
                quantity,
                unitPrice,
                unitCost,
                discountPercent: discount,
                totalPrice: parseFloat(totalPrice.toFixed(decimals)),
                margin: parseFloat(margin.toFixed(2)),
                order: idx,
                ...normalizeQuoteItemCostMeta(it)
              }, fx);
              sectionItems.push(processedItem);
              sectionTotal += processedItem.totalPrice;
              
              subTotal += quantity * unitPrice;
              totalDiscountValue += (quantity * unitPrice) * (discount / 100);
            });
          }
        }
        
        processedSections.push({
          title: section.title || '',
          order: section.order || i,
          pricingMode: section.pricingMode,
          ...(section.pricingMode === 'GROUP_PRICE' ? groupToBase(sectionTotal, fx) : { groupPrice: null }),
          showSubtotal: section.showSubtotal !== false,
          items: { create: sectionItems }
        });
        
        grossTotal += sectionTotal;
      }
    }
    
    totalAmount = parseFloat(grossTotal.toFixed(decimals));
    overallDiscountPercent = subTotal > 0 ? ((totalDiscountValue / subTotal) * 100).toFixed(2) : 0;
  }

  ({ totalAmount, discountPercent: overallDiscountPercent } = quoteTotals(mode === 'SIMPLE' ? processedItems.map(it => it.totalPrice) : sectionNets(processedSections), overallDiscountPercent, globalDiscount, decimals));

  const quoteNumber = await generateReferenceNumber('QT');
  const requiresApproval = parseFloat(overallDiscountPercent) > 20;
  const status = requiresApproval ? 'PENDING_APPROVAL' : 'DRAFT';

  const parsedQuoteDate = quoteDate ? new Date(quoteDate) : null;
  const cleanTermsConfig = normalizeTermsConfig(termsConfig);
  const assignedToId = await newAssignee(prisma, payload.assignedToId, user, branchId, (await defaultOwner(targetLeadId, user)).id);
  const createData = {
    quoteNumber,
    assignedToId,
    dealId,
    leadId: targetLeadId,
    createdById,
    status,
    totalAmount,
    discountPercent: parseFloat(overallDiscountPercent),
    globalDiscount,
    ...currencyFields(fx, mode === 'SIMPLE' ? { items: processedItems } : { sections: processedSections }, globalDiscount),
    requiresApproval,
    mode,
    ...(notes !== undefined ? { notes: notes || null } : {}),
    ...(cleanTermsConfig ? { termsConfig: cleanTermsConfig } : {}),
    ...(parsedQuoteDate && !Number.isNaN(parsedQuoteDate.getTime()) ? { createdAt: parsedQuoteDate } : {}),
    validUntil: validUntil ? new Date(validUntil) : null,
    branchId
  };

  if (mode === 'SIMPLE') {
    createData.items = { create: processedItems };
  } else {
    createData.sections = { create: processedSections };
  }

  const quote = await prisma.quote.create({
    data: createData,
    include: { 
      items: true, 
      sections: { include: { items: true } },
      createdBy: { select: { id: true, name: true, email: true } } 
    }
  });

  const savedCostItems = mode === 'SIMPLE'
    ? (quote.items || [])
    : (quote.sections || []).flatMap(s => s.items || []);
  await syncQuoteCostHistory(quote, savedCostItems, user);
  await setFirstOwner(prisma, { leadId: quote.leadId, userId: assignedToId, actorId: user.id });
  await notifyAssigned(assignedToId, user, 'Quotation assigned to you', quote.quoteNumber, quote.id, 'QUOTE');

  if (requiresApproval) {
    const io = socketUtil.getIo();
    if (io) {
      io.emit('quote:created', {
        quoteNumber: quote.quoteNumber,
        totalAmount: quote.totalAmount,
        discount: quote.discountPercent,
        message: 'New quote requires approval'
      });
    }
    eventBus.emit(Triggers.QUOTE_REQUIRES_APPROVAL, quote);
  }

  // AUTOMATED PIPELINE STAGE TRANSITION RULES:
  // 1st quote prepared -> Proposal stage
  // 2nd (or multiple) quotes prepared -> Negotiation stage
  // (Only when the quotation is linked to a deal.)
  if (dealId) {
    const quoteCount = await prisma.quote.count({ where: { dealId } });
    if (quoteCount === 1) {
      await autoTransitionDealStage(dealId, 'Proposal');
    } else if (quoteCount >= 2) {
      await autoTransitionDealStage(dealId, 'Negotiation');
    }
  }

  return quote;
};

/**
 * Update Quote (Only DRAFT)
 */
const updateQuote = async (id, payload, requestingUser) => {
  const existingQuote = await prisma.quote.findUnique({ 
    where: { id },
    include: { items: true, sections: true } 
  });

  if (!existingQuote) throw new Error('Quote not found');
  assertBranchAccess(existingQuote, requestingUser);

  if (existingQuote.status !== 'DRAFT') throw new Error('Only DRAFT quotes can be edited');

  const { mode = existingQuote.mode } = payload;
  const globalDiscount = readGlobalDiscount(payload.globalDiscount, existingQuote.globalDiscount);
  const { fx, decimals } = await quoteCurrency(payload.currency, existingQuote.branchId, existingQuote); // before anything is replaced below

  // Handle Mode Switching and Data Refresh
  if (existingQuote.mode === 'SIMPLE' && mode === 'SECTIONED') {
    // SIMPLE -> SECTIONED
    await prisma.quoteitem.deleteMany({ where: { quoteId: id } });
  } else if (existingQuote.mode === 'SECTIONED' && mode === 'SIMPLE') {
    // SECTIONED -> SIMPLE
    await prisma.quotesection.deleteMany({ where: { quoteId: id } });
    await prisma.quoteitem.deleteMany({ where: { quoteId: id } });
  } else if (mode === 'SECTIONED') {
    // SECTIONED -> SECTIONED (Full refresh)
    await prisma.quotesection.deleteMany({ where: { quoteId: id } });
    await prisma.quoteitem.deleteMany({ where: { quoteId: id } });
  } else {
    // SIMPLE -> SIMPLE (Full refresh)
    await prisma.quoteitem.deleteMany({ where: { quoteId: id } });
  }

  // We re-run createQuote logic internally but targeting update
  // Extraction of calculation logic would be better but following STEP 3 instructions to delete/recreate
  
  let totalAmount = 0;
  let overallDiscountPercent = 0;
  let createData = {};

  if (mode === 'SIMPLE') {
    const { items } = payload;
    const finance = calculateItemsFinance(items || [], decimals);
    totalAmount = finance.totalAmount;
    overallDiscountPercent = finance.overallDiscountPercent;
    createData = {
      items: {
        create: finance.processedItems.map(it => lineToBase(it, fx)).map((it, idx) => ({
          productName: it.productName,
          description: it.description,
          quantity: it.quantity,
          unitPrice: it.unitPrice,
          unitCost: it.unitCost,
          discountPercent: it.discountPercent,
          totalPrice: it.totalPrice,
          margin: it.margin,
          order: idx,
          costSource: it.costSource,
          supplierId: it.supplierId,
          supplierQuoteDate: it.supplierQuoteDate,
          supplierQuoteRef: it.supplierQuoteRef,
          supplierQuoteNotes: it.supplierQuoteNotes,
          currencyUnitPrice: it.currencyUnitPrice,
          currencyTotalPrice: it.currencyTotalPrice
        }))
      }
    };
  } else {
    // SECTIONED
    const { sections } = payload;
    let subTotal = 0;
    let totalDiscountValue = 0;
    let grossTotal = 0;
    const processedSections = [];

    if (sections && Array.isArray(sections)) {
      for (let i = 0; i < sections.length; i++) {
        const section = sections[i];
        const sectionItems = [];
        let sectionTotal = 0;

        if (section.pricingMode === 'GROUP_PRICE') {
          sectionTotal = parseFloat(section.groupPrice || 0);
          if (section.items) {
            section.items.forEach((it, idx) => {
              sectionItems.push({
                productName: it.productName,
                description: it.description,
                quantity: Math.max(1, parseInt(it.quantity || 1)),
                unitCost: 0,
                unitPrice: 0,
                totalPrice: 0,
                margin: 0,
                discountPercent: 0,
                order: idx
              });
            });
          }
        } else {
          if (section.items) {
            section.items.forEach((it, idx) => {
              const quantity = Math.max(1, parseInt(it.quantity || 1));
              const unitPrice = parseFloat(it.unitPrice || 0);
              const unitCost = parseFloat(it.unitCost || 0);
              const discount = parseFloat(it.discountPercent || 0);
              const totalPrice = quantity * unitPrice * (1 - discount / 100);
              const margin = unitPrice > 0 ? ((unitPrice - unitCost) / unitPrice) * 100 : 0;
              
              const processedItem = lineToBase({
                productName: it.productName,
                description: it.description,
                quantity,
                unitPrice,
                unitCost,
                discountPercent: discount,
                totalPrice: parseFloat(totalPrice.toFixed(decimals)),
                margin: parseFloat(margin.toFixed(2)),
                order: idx,
                ...normalizeQuoteItemCostMeta(it)
              }, fx);
              sectionItems.push(processedItem);
              sectionTotal += processedItem.totalPrice;
              subTotal += quantity * unitPrice;
              totalDiscountValue += (quantity * unitPrice) * (discount / 100);
            });
          }
        }
        
        processedSections.push({
          title: section.title || '',
          order: section.order || i,
          pricingMode: section.pricingMode,
          ...(section.pricingMode === 'GROUP_PRICE' ? groupToBase(sectionTotal, fx) : { groupPrice: null }),
          showSubtotal: section.showSubtotal !== false,
          items: { create: sectionItems }
        });
        grossTotal += sectionTotal;
      }
    }
    totalAmount = parseFloat(grossTotal.toFixed(decimals));
    overallDiscountPercent = subTotal > 0 ? ((totalDiscountValue / subTotal) * 100).toFixed(2) : 0;
    createData = {
      sections: { create: processedSections }
    };
  }
  ({ totalAmount, discountPercent: overallDiscountPercent } = quoteTotals(mode === 'SIMPLE' ? createData.items.create.map(it => it.totalPrice) : sectionNets(createData.sections.create), overallDiscountPercent, globalDiscount, decimals));

  const requiresApproval = parseFloat(overallDiscountPercent) > 20;
  const status = requiresApproval ? 'PENDING_APPROVAL' : 'DRAFT';

  const updatedQuote = await prisma.quote.update({
    where: { id },
    data: {
      ...createData,
      mode,
      totalAmount,
      discountPercent: parseFloat(overallDiscountPercent),
      globalDiscount,
      ...currencyFields(fx, mode === 'SIMPLE' ? { items: createData.items.create } : { sections: createData.sections.create }, globalDiscount),
      requiresApproval,
      status,
      notes: payload.notes !== undefined ? payload.notes : existingQuote.notes,
      ...(payload.termsConfig !== undefined ? { termsConfig: normalizeTermsConfig(payload.termsConfig) } : {}),
      ...(payload.quoteDate && !Number.isNaN(new Date(payload.quoteDate).getTime()) ? { createdAt: new Date(payload.quoteDate) } : {}),
      validUntil: payload.validUntil ? new Date(payload.validUntil) : existingQuote.validUntil,
      ...clearSentData(existingQuote, requestingUser.id, 'Quotation edited after it was marked Sent'),
    },
    include: { 
      items: true, 
      sections: { include: { items: true } } 
    }
  });

  const updatedCostItems = mode === 'SIMPLE'
    ? (updatedQuote.items || [])
    : (updatedQuote.sections || []).flatMap(s => s.items || []);
  await syncQuoteCostHistory(updatedQuote, updatedCostItems, requestingUser);

  // When a linked quote is revised/updated -> Transition deal to Negotiation stage
  if (existingQuote.dealId) {
    await autoTransitionDealStage(existingQuote.dealId, 'Negotiation');
  }

  return updatedQuote;
};

/**
 * Management Actions
 */
const approveQuote = async (id, managerId, requestingUser) => {
  const quote = await prisma.quote.findUnique({ where: { id } });
  if (!quote) throw new Error('Quote not found');
  assertBranchAccess(quote, requestingUser);

  const updated = await prisma.quote.update({
    where: { id },
    data: { status: 'APPROVED', approvedById: managerId },
    include: { items: true }
  });
  await require('./incentiveStars.service').awardSafe({
    userId: managerId,
    role: requestingUser.role,
    branchId: quote.branchId,
    ruleKey: 'QUOTE_APPROVED',
    title: `Quote ${quote.quoteNumber} approved`,
    sourceType: 'QUOTE',
    sourceId: quote.id,
    dedupeKey: `QUOTE_APPROVED:${quote.id}`
  });
  return updated;
};

const rejectQuote = async (id, managerId, reason, requestingUser) => {
  const quote = await prisma.quote.findUnique({ where: { id } });
  if (!quote) throw new Error('Quote not found');
  assertBranchAccess(quote, requestingUser);

  const rejected = await prisma.quote.update({
    where: { id },
    data: { status: 'REJECTED', approvedById: managerId, notes: `${reason}` },
    include: { items: true }
  });
  await require('./incentiveStars.service').reverseSafe({
    dedupeKey: `QUOTE_HIGH_MARGIN:${quote.id}`,
    reverseKey: `REVERSE_QUOTE_HIGH_MARGIN_REJ:${quote.id}`,
    title: `Reversed margin stars: Quote ${quote.quoteNumber} rejected`
  });
  return rejected;
};

// Given once, when a quote becomes accepted: by the Accept button, or by converting a sent quote to an order.
// A missing cost would look like a 100% margin, so no margin stars unless every priced line has one.
const awardMarginStars = async quote => {
  const revenue = Number(quote.totalAmount || 0);
  const cost = orderCost({ quote });
  if (cost === null || revenue <= 0) return;
  const effectiveMargin = ((revenue - cost) / revenue) * 100;
  await require('./incentiveStars.service').awardSafe({
    userId: quote.deal?.ownerId || quote.createdById,
    branchId: quote.branchId,
    ruleKey: 'QUOTE_HIGH_MARGIN',
    metricValue: effectiveMargin,
    title: `Quote ${quote.quoteNumber} accepted (${effectiveMargin.toFixed(1)}% margin)`,
    sourceType: 'QUOTE',
    sourceId: quote.id,
    dedupeKey: `QUOTE_HIGH_MARGIN:${quote.id}`
  });
};

const acceptQuote = async (id, requestingUser) => {
  const quote = await prisma.quote.findUnique({
    where: { id },
    include: { items: true, sections: { include: { items: true } }, deal: { select: { ownerId: true } } }
  });
  if (!quote) throw new Error('Quote not found');
  assertBranchAccess(quote, requestingUser);

  const accepted = await prisma.quote.update({
    where: { id },
    data: { status: 'ACCEPTED' }
  });
  await awardMarginStars(quote);
  return accepted;
};

/**
 * Convert to Order
 */
const convertToOrder = async (quoteId, requestingUser) => {
  const quote = await prisma.quote.findUnique({
    where: { id: quoteId },
    include: {
      items: true,
      sections: { include: { items: true } },
      deal: { include: { lead: true } },
      lead: LEAD_ACCESS
    }
  });

  if (!quote) throw new Error('Quote not found');
  assertBranchAccess(quote, requestingUser);
  assertQuoteOwner(quote, requestingUser);

  if (quote.orderedAt) fail('This quotation has already been converted to a sales order', 409);
  const canConvertSent = Boolean(quote.sentAt) && canMarkSent(quote);
  if (quote.status !== 'ACCEPTED' && !canConvertSent) {
    fail('Mark this quotation as Sent (or Accepted) before converting to a sales order');
  }

  const orderNumber = await generateReferenceNumber('SO');
  const money = await loadMoney(prisma);
  const discounted = net => afterDiscount(net, quote.globalDiscount, money.decimalsFor(quote.branchId));
  const now = new Date();

  const completedOrder = await prisma.$transaction(async (tx) => {
    // Claim the quotation first so concurrent or retried requests cannot create a second order.
    const claimWhere = quote.status === 'ACCEPTED'
      ? { id: quoteId, status: 'ACCEPTED', orderedAt: null }
      : { id: quoteId, status: quote.status, orderedAt: null, sentAt: { not: null } };
    const claimData = quote.status === 'ACCEPTED'
      ? { orderedAt: now }
      : { orderedAt: now, status: 'ACCEPTED' };
    const claim = await tx.quote.updateMany({ where: claimWhere, data: claimData });
    if (claim.count !== 1) fail('This quotation has already been converted or changed. Refresh it.', 409);

    // Read the lead inside the transaction; its revision guards the Converted update below.
    const lead = await tx.lead.findUnique({ where: { id: quote.leadId } });
    if (!lead) fail('The lead for this quotation was not found', 404);
    if (lead.branchId !== quote.branchId) fail('The lead and quotation belong to different branches', 409);
    if (closed(lead.status) && !lead.convertedAt) fail('Reopen the lead (it is Lost or Archived) before creating a sales order');

    // 1. Create the customer at sales-order time, or reuse and approve the lead's existing (or linked) customer.
    let customer = lead.linkedCustomerId
      ? await tx.customer.findUnique({ where: { id: lead.linkedCustomerId } })
      : await tx.customer.findUnique({ where: { leadId: lead.id } });
    if (!customer && lead.parentLeadId) {
      customer = await tx.customer.findUnique({ where: { leadId: lead.parentLeadId } });
      if (!customer) {
        const parentLead = await tx.lead.findUnique({ where: { id: lead.parentLeadId }, select: { linkedCustomerId: true } });
        if (parentLead?.linkedCustomerId) {
          customer = await tx.customer.findUnique({ where: { id: parentLead.linkedCustomerId } });
        }
      }
    }
    if (customer && customer.branchId !== quote.branchId) fail('The customer for this lead belongs to another branch', 409);
    // The first owner of a customer without one: the lead's owner, else the quotation's person, else whoever creates the order.
    const firstOwnerId = lead.assignedToId || quote.assignedToId || requestingUser.id;
    let createdNewCustomer = false;
    if (!customer) {
      const customerName = (lead.company || `${lead.firstName || ''} ${lead.lastName || ''}`).trim() || 'Customer';
      customer = await tx.customer.create({
        data: {
          leadId: lead.id,
          name: customerName,
          email: lead.email,
          phone: lead.phone,
          company: lead.company,
          country: lead.country,
          status: 'APPROVED',
          accountManagerId: firstOwnerId,
          branchId: quote.branchId
        }
      });
      createdNewCustomer = true;
    } else if (customer.status !== 'APPROVED') {
      customer = await tx.customer.update({
        where: { id: customer.id },
        data: { status: 'APPROVED' }
      });
    }
    if (createdNewCustomer && (lead.parentLeadId || lead.linkedCustomerId)) {
      const familyRootId = lead.parentLeadId || lead.id;
      await tx.lead.updateMany({
        where: { OR: [{ id: familyRootId }, { parentLeadId: familyRootId }] },
        data: { linkedCustomerId: customer.id }
      });
    }
    // The lead owner becomes the account manager of a customer without one, and of the lead's other open enquiries.
    if (!customer.accountManagerId || (createdNewCustomer && (lead.parentLeadId || lead.linkedCustomerId))) {
      await setAccountManager(tx, { customerId: customer.id, userId: firstOwnerId, actorId: requestingUser.id, exceptLeadId: lead.id });
    }

    const orderOwnerId = (await currentManager(tx, customer.id))?.id || requestingUser.id;

    // Prepare Items for Order
    let orderItems = [];
    if (quote.mode === 'SECTIONED') {
        const fullQuote = await getQuoteById(quoteId, requestingUser);
        fullQuote.sections.forEach(section => {
            if (section.pricingMode === 'GROUP_PRICE') {
                const scopeItems = section.items.map(it => it.productName).join(', ');
                orderItems.push({
                    productName: section.title || 'Group Item',
                    quantity: 1,
                    unitPrice: discounted(section.groupPrice),
                    totalPrice: discounted(section.groupPrice),
                    description: scopeItems || 'Group price section'
                });
            } else {
                section.items.forEach(item => {
                    orderItems.push({
                        productName: item.productName,
                        quantity: item.quantity,
                        unitPrice: item.unitPrice,
                        totalPrice: discounted(item.totalPrice),
                        description: item.description
                    });
                });
            }
        });
    } else {
        orderItems = quote.items.map(item => ({
            productName: item.productName,
            quantity: item.quantity,
            unitPrice: item.unitPrice,
            totalPrice: discounted(item.totalPrice),
            description: item.description
        }));
    }

    // 2. Fetch Execution Stage Templates
    const templates = await tx.executionstagetemplate.findMany({
      where: { branchId: quote.branchId },
      orderBy: { order: 'asc' }
    });

    const executionStagesData = templates.length > 0
      ? templates.map((t, index) => ({
          name: t.name,
          order: index + 1,
          status: 'PENDING'
        }))
      : ['Order Received', 'PO to Supplier', 'PDC Copy', 'GRN', 'Delivered', 'Invoice', 'Payment'].map((name, index) => ({
          name,
          order: index + 1,
          status: 'PENDING'
        }));

    // 3. Create Sales Order
    const order = await tx.salesorder.create({
      data: {
        orderNumber,
        quoteId,
        dealId: quote.dealId,
        customerId: customer.id,
        assignedToId: orderOwnerId, // the customer's owner; changed on the order page
        status: 'NEW',
        totalAmount: quote.totalAmount,
        notes: quote.notes,
        branchId: quote.branchId,
        items: {
          create: orderItems
        },
        executionStages: {
          create: executionStagesData
        }
      },
      include: { items: true, executionStages: true }
    });

    // 4. Mark the lead Converted once: clear its pending follow-up and record why. Later orders reuse it.
    if (!lead.convertedAt) {
      const status = lead.status === 'FOLLOW_UP' ? 'QUALIFIED' : lead.status;
      const lifecycle = lifecycleChange(lead, { status }, requestingUser.id, 'SALES_ORDER', now);
      await persistLead(tx, lead, {
        ...lifecycle,
        convertedAt: now,
        convertedOrderId: order.id,
        revision: { increment: 1 },
        statusHistory: { create: { fromStatus: lead.status, toStatus: status, actorId: requestingUser.id, source: 'SALES_ORDER',
          reason: `Converted to sales order ${orderNumber}${lead.nextFollowUpDate ? '; pending follow-up cleared' : ''}` } },
        activities: { create: { userId: requestingUser.id, type: 'NOTE', title: 'Converted to Sales Order', description: `Sales order ${orderNumber} created from quotation ${quote.quoteNumber}` } }
      });
    }

    // 3. Update Deal status to WON and stage to Confirmed PO
    let confirmedPoStage = await tx.pipelinestage.findFirst({
      where: {
        branchId: quote.branchId,
        OR: [
          { name: { contains: 'Confirmed PO' } },
          { name: { contains: 'Closing' } },
          { order: 4 }
        ]
      },
      orderBy: { order: 'desc' }
    });

    if (quote.dealId) {
      await tx.deal.update({
        where: { id: quote.dealId },
        data: {
          status: 'WON',
          ...(confirmedPoStage ? { stageId: confirmedPoStage.id, probability: 100 } : {})
        }
      });
    }

    const io = socketUtil.getIo();
    if (io) {
      io.emit('order:created', { orderNumber: order.orderNumber, totalAmount: order.totalAmount });
      if (confirmedPoStage && quote.dealId) {
        io.emit('deal:stage_updated', {
          dealId: quote.dealId,
          newStageId: confirmedPoStage.id,
          dealTitle: quote.deal?.title || 'Deal'
        });
      }
    }

    return order;
  });

  const customer = await prisma.customer.findUnique({ where: { id: completedOrder.customerId } });
  eventBus.emit(Triggers.ORDER_CREATED, { order: completedOrder, customer });
  await notifyAssigned(completedOrder.assignedToId, requestingUser, 'Sales order assigned to you', completedOrder.orderNumber, completedOrder.id, 'ORDER');

  const ownerId = quote.deal?.ownerId || quote.createdById || requestingUser.id;
  const stars = require('./incentiveStars.service');
  if (quote.status !== 'ACCEPTED') await awardMarginStars(quote); // a sent quote is accepted by this conversion
  await stars.awardSafe({
    userId: ownerId,
    branchId: quote.branchId,
    ruleKey: 'ORDER_CLOSED',
    title: `Sales Order ${completedOrder.orderNumber} closed`,
    sourceType: 'ORDER',
    sourceId: completedOrder.id,
    dedupeKey: `ORDER_CLOSED:${completedOrder.id}`
  });
  await stars.awardSafe({
    userId: ownerId,
    branchId: quote.branchId,
    ruleKey: 'ORDER_HIGH_VALUE',
    metricValue: money.toCompany(completedOrder.totalAmount, quote.branchId), // the limit in the settings is in the company currency
    title: `High-value order bonus (${completedOrder.orderNumber})`,
    sourceType: 'ORDER',
    sourceId: completedOrder.id,
    dedupeKey: `ORDER_HIGH_VALUE:${completedOrder.id}`
  });

  return completedOrder;
};

/** Hand a quotation to someone else, or leave it unassigned (null). Works at any status; the content does not change. */
const assignQuote = async (id, assignedToId, requestingUser) => {
  const quote = await prisma.quote.findUnique({ where: { id }, include: { deal: { select: { ownerId: true } }, lead: LEAD_ACCESS } });
  if (!quote) fail('Quote not found', 404);
  assertBranchAccess(quote, requestingUser);
  assertQuoteOwner(quote, requestingUser);
  await changeAssignee(prisma, assignedToId, quote.assignedToId, requestingUser, quote.branchId);
  const saved = await prisma.quote.update({ where: { id }, data: { assignedToId }, select: { id: true, assignedTo: { select: { id: true, name: true } } } });
  if (assignedToId !== quote.assignedToId) await setFirstOwner(prisma, { leadId: quote.leadId, userId: assignedToId, actorId: requestingUser.id });
  if (assignedToId !== quote.assignedToId) await notifyAssigned(assignedToId, requestingUser, 'Quotation assigned to you', quote.quoteNumber, id, 'QUOTE');
  return saved;
};

/**
 * Record that staff shared this quotation. It does not imply delivery, acceptance or payment.
 */
const markQuoteSent = async (id, input, requestingUser) => {
  const allowed = ['channel', 'note', 'requestKey'];
  if (!input || typeof input !== 'object' || Array.isArray(input) || Object.keys(input).some(k => !allowed.includes(k))) fail('Invalid sent marker payload');
  if (!SENT_CHANNELS.includes(input.channel)) fail('Choose how the quotation was shared');
  if (input.note !== undefined && input.note !== null && typeof input.note !== 'string') fail('Notes must be text');
  const note = typeof input.note === 'string' ? input.note.trim() : '';
  if (note.length > 1000) fail('Notes can be up to 1,000 characters');
  if (typeof input.requestKey !== 'string' || !/^[a-zA-Z0-9_-]{16,80}$/.test(input.requestKey)) fail('A valid request key is required');

  const quote = await prisma.quote.findUnique({ where: { id }, include: { deal: { select: { ownerId: true } }, lead: LEAD_ACCESS } });
  if (!quote) fail('Quote not found', 404);
  assertBranchAccess(quote, requestingUser);
  assertQuoteOwner(quote, requestingUser);

  // A network retry with the same key returns the saved marker instead of adding another event.
  const replay = await prisma.quoteevent.findUnique({ where: { quoteId_requestKey: { quoteId: id, requestKey: input.requestKey } } });
  if (replay) {
    if (replay.actorId !== requestingUser.id || replay.channel !== input.channel) fail('This request key was already used for a different action', 409);
    return getQuoteById(id, requestingUser);
  }
  if (!canMarkSent(quote)) fail('Only a Draft (no approval needed), Approved or Accepted quotation can be marked Sent');

  const now = new Date();
  try {
    await prisma.$transaction(async tx => {
      // The status/updatedAt predicate rejects a marker for content that changed after it was loaded.
      const updated = await tx.quote.updateMany({ where: { id, status: quote.status, updatedAt: quote.updatedAt }, data: { sentAt: now, sentById: requestingUser.id } });
      if (updated.count !== 1) fail('This quotation changed. Refresh it before marking it Sent.', 409);
      await tx.quoteevent.create({ data: { quoteId: id, type: 'SENT', channel: input.channel, note: note || null, requestKey: input.requestKey, actorId: requestingUser.id, createdAt: now } });
    });
  } catch (err) {
    // A simultaneous retry with the same key committed first: answer as a replay.
    if (err.code === 'P2002') return markQuoteSent(id, input, requestingUser);
    throw err;
  }
  await require('./incentiveStars.service').awardSafe({
    userId: requestingUser.id,
    role: requestingUser.role,
    branchId: quote.branchId,
    ruleKey: 'QUOTE_SENT',
    title: `Quotation ${quote.quoteNumber} shared`,
    sourceType: 'QUOTE',
    sourceId: quote.id,
    dedupeKey: `QUOTE_SENT:${quote.id}`
  });
  return getQuoteById(id, requestingUser);
};

/**
 * Fetch All Quotes (List)
 */
const getQuotes = async (query = {}, requestingUser, req = null) => {
  const { status, requiresApproval, search, dealId, leadId, page = 1, limit = 10 } = query;
  const skip = (page - 1) * limit;

  const where = {
    ...branchFilter(requestingUser, req)
  };

  if (leadId !== undefined) {
    if (typeof leadId !== 'string' || !leadId.trim() || !Number.isSafeInteger(Number(page)) || Number(page) < 1 ||
        !Number.isSafeInteger(Number(limit)) || Number(limit) < 1 || Number(limit) > 100) {
      throw { statusCode: 400, message: 'Use a lead ID, a positive page and a limit between 1 and 100' };
    }
    if (requestingUser.role !== 'SUPER') {
      const { effectivePermissions } = await require('./privilege.service').getUserPermissions(requestingUser.id);
      if (!effectivePermissions.quotes?.view) throw { statusCode: 403, message: 'Quote view permission required' };
    }
    await require('./lead.service').getLeadById(leadId, requestingUser);
    where.leadId = leadId;
  }

  if (dealId) where.dealId = dealId;
  if (status) where.status = status;
  if (requiresApproval !== undefined) where.requiresApproval = requiresApproval === 'true';

  if (search) {
    where.OR = [
      { quoteNumber: { contains: search } },
      { deal: { title: { contains: search } } },
      { lead: { company: { contains: search } } },
      { lead: { customer: { name: { contains: search } } } },
      { lead: { linkedCustomer: { name: { contains: search } } } }
    ];
  }

  // Visibility: agents see quotations they are responsible for (see ownsQuote).
  if (requestingUser.role === 'AGENT') {
    where.AND = [...(where.AND || []), { OR: [{ assignedToId: null }, ...agentScope(requestingUser).OR] }]; // unassigned quotations can be taken
  }

  const [quotes, total] = await Promise.all([
    prisma.quote.findMany({
      where,
      skip,
      take: Number(limit),
      orderBy: { createdAt: 'desc' },
      include: {
        deal: { select: { title: true, currency: true } },
        lead: { select: { company: true, firstName: true, lastName: true, customer: { select: { name: true } } } },
        createdBy: { select: { name: true } },
        assignedTo: { select: { id: true, name: true } },
        branch: { select: { id: true, name: true, code: true, color: true } },
        salesorder: { select: { id: true, orderNumber: true }, orderBy: { createdAt: 'desc' }, take: 1 }
      }
    }),
    prisma.quote.count({ where })
  ]);

  return {
    quotes,
    pagination: {
      page: Number(page),
      limit: Number(limit),
      total,
      totalPages: Math.ceil(total / limit)
    }
  };
};

/**
 * Get Quote Details By ID
 */
const getQuoteById = async (id, requestingUser) => {
  const quote = await prisma.quote.findUnique({
    where: { id },
    include: {
      sections: {
        orderBy: { order: 'asc' },
        include: {
          items: {
            orderBy: { order: 'asc' },
            include: { supplier: { select: { id: true, name: true } } }
          }
        }
      },
      items: {
        where: { sectionId: null }, // top-level items (SIMPLE mode only)
        orderBy: { order: 'asc' },
        include: { supplier: { select: { id: true, name: true } } }
      },
      deal: true,
      lead: LEAD_ACCESS,
      createdBy: { select: { id: true, name: true, email: true } },
      assignedTo: { select: { id: true, name: true } },
      approvedBy: { select: { id: true, name: true, email: true } },
      sentBy: { select: { id: true, name: true } },
      events: { orderBy: { createdAt: 'desc' }, take: 50, select: { id: true, type: true, channel: true, note: true, createdAt: true, actor: { select: { id: true, name: true } } } },
      salesorder: true
    }
  });

  if (!quote) throw new Error('Quote not found');

  assertBranchAccess(quote, requestingUser);

  if (requestingUser.role === 'AGENT' && quote.assignedToId !== null && !ownsQuote(quote, requestingUser)) {
    throw new Error('Unauthorized access to this quote');
  }

  // Add computed sectionTotal to each returned section
  if (quote.sections) {
    quote.sections = quote.sections.map(section => ({
      ...section,
      sectionTotal: section.pricingMode === 'GROUP_PRICE'
        ? Number(section.groupPrice || 0)
        : section.items.reduce((sum, it) => sum + Number(it.totalPrice || 0), 0)
    }));
  }

  return quote;
};

const reorderSections = async (quoteId, orderedSectionIds, requestingUser) => {
  const quote = await prisma.quote.findUnique({ where: { id: quoteId } });
  if (!quote) throw { message: 'Quote not found', statusCode: 404 };
  
  assertBranchAccess(quote, requestingUser);

  if (quote.status !== 'DRAFT') throw { message: 'Only DRAFT quotes can be reordered', statusCode: 403 };

  const updates = orderedSectionIds.map((id, index) =>
    prisma.quotesection.update({ where: { id }, data: { order: index } })
  );
  await prisma.$transaction(updates);
  return getQuoteById(quoteId, requestingUser);
};

const deleteQuote = async (id, requestingUser) => {
  const quote = await prisma.quote.findUnique({ where: { id } });
  if (!quote) throw new Error('Quote not found');
  
  assertBranchAccess(quote, requestingUser);

  // Optional: Only allow deleting DRAFT or REJECTED quotes
  if (quote.status !== 'DRAFT' && quote.status !== 'REJECTED') {
    throw new Error('Only DRAFT or REJECTED quotes can be deleted');
  }

  return await prisma.quote.delete({ where: { id } });
};

const recallQuote = async (id, requestingUser) => {
  const quote = await prisma.quote.findUnique({ 
    where: { id },
    include: { salesorder: true } 
  });
  if (!quote) throw new Error('Quote not found');
  assertBranchAccess(quote, requestingUser);

  if (quote.status === 'DRAFT') throw new Error('Quote is already in draft');
  if (quote.salesorder && quote.salesorder.length > 0) {
    throw new Error('Cannot recall a quote that has already been converted to an order');
  }

  const recalledQuote = await prisma.quote.update({
    where: { id },
    data: { status: 'DRAFT', ...clearSentData(quote, requestingUser.id, 'Quotation recalled to Draft') },
    include: { 
      items: true, 
      sections: { include: { items: true } } 
    }
  });

  if (quote.dealId) {
    await autoTransitionDealStage(quote.dealId, 'Negotiation');
  }

  await require('./incentiveStars.service').reverseSafe({
    dedupeKey: `QUOTE_HIGH_MARGIN:${quote.id}`,
    reverseKey: `REVERSE_QUOTE_HIGH_MARGIN_RECALL:${quote.id}`,
    title: `Reversed margin stars: Quote ${quote.quoteNumber} recalled to Draft`
  });

  return recalledQuote;
};

/**
 * Customer-facing PDF of a quotation (same access rules as viewing it).
 */
// Customer, currency, terms and company details used by the quotation (PDF and on-screen view).
const quoteDocumentContext = async (quote) => {
  const lead = await prisma.lead.findUnique({ where: { id: quote.leadId }, include: { customer: true } });
  const c = lead?.customer;
  const contact = [lead?.firstName, lead?.lastName].filter(Boolean).join(' ').trim();
  const name = c?.company || c?.name || lead?.company || contact || 'Customer';
  const customer = {
    name,
    contact: contact && contact.toLowerCase() !== name.toLowerCase() ? contact : null,
    address: c?.shippingAddress || [lead?.city, lead?.country].filter(Boolean).join(', ') || null,
    phone: c?.phone || lead?.phone || null,
    email: c?.email || lead?.email || null
  };
  const currency = quote.currency || (await loadMoney(prisma)).codeFor(quote.branchId);
  const terms = c?.paymentTerms && c.paymentTerms !== 'Net 30' ? c.paymentTerms : null;
  const company = require('./companyProfile.service');
  const issuer = await company.getProfile();
  return { customer, currency, paymentTerms: terms, issuer, logo: await company.logoPath(issuer) };
};

const getQuotePdf = async (id, requestingUser, template) => {
  // No explicit template given: uses the user's saved style or the company default.
  const { render } = await require('./documentTemplates.service').resolveRenderer('quotation', template, requestingUser?.id);
  const quote = await getQuoteById(id, requestingUser);
  const buffer = await render(quote, await quoteDocumentContext(quote));
  return { number: quote.quoteNumber, buffer };
};

// The quotation as the customer sees it, for the quote page.
const getQuoteDocument = async (id, requestingUser) => {
  const quote = await getQuoteById(id, requestingUser);
  return require('../utils/quotePdf').quoteDocument(quote, await quoteDocumentContext(quote));
};

const getNextQuoteNumber = async () => generateReferenceNumber('QT');

module.exports = {
  getQuotePdf,
  createQuoteFor,
  getQuoteDocument,
  getNextQuoteNumber,
  getQuotes,
  getQuoteById,
  createQuote,
  updateQuote,
  approveQuote,
  rejectQuote,
  acceptQuote,
  convertToOrder,
  markQuoteSent,
  assignQuote,
  getDefaultOwner,
  reorderSections,
  deleteQuote,
  recallQuote
};
