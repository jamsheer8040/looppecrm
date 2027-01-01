// Real margin on sales orders, from the costs entered on their quotation (all before VAT).
// An order counts only when every priced line has a cost; otherwise its margin is unknown, never guessed.
const { roundTo } = require('./quoteDiscount');

const MARGIN_SELECT = {
  branchId: true,
  totalAmount: true,
  quote: { select: {
    items: { select: { id: true, quantity: true, unitCost: true, totalPrice: true } },
    sections: { select: { pricingMode: true, groupPrice: true, items: { select: { id: true, quantity: true, unitCost: true, totalPrice: true } } } }
  } }
};

// Returns the order's cost, or null when it is not fully known.
function orderCost(order) {
  if (!order.quote) return null;
  const lines = new Map();
  for (const item of order.quote.items || []) lines.set(item.id, { item, priced: Number(item.totalPrice) > 0 });
  for (const section of order.quote.sections || []) {
    const group = section.pricingMode === 'GROUP_PRICE' && Number(section.groupPrice || 0) > 0;
    if (group && !section.items?.length) return null;
    // Items in a group-priced section carry no price of their own, but still need a cost.
    for (const item of section.items || []) lines.set(item.id, { item, priced: group || Number(item.totalPrice) > 0 });
  }
  if (!lines.size) return null;
  let cost = 0;
  for (const { item, priced } of lines.values()) {
    const unitCost = Number(item.unitCost || 0);
    if (priced && unitCost <= 0) return null;
    cost += unitCost * Number(item.quantity || 0);
  }
  return cost;
}

// view: turns an amount of a branch into the currency being shown (utils/branchCurrency).
function marginSummary(orders, { amount = v => Number(v || 0), decimals = 2 } = {}) {
  let revenue = 0, cost = 0, costedOrders = 0;
  for (const order of orders) {
    const known = orderCost(order);
    if (known === null) continue;
    revenue += amount(order.totalAmount, order.branchId);
    cost += amount(known, order.branchId);
    costedOrders++;
  }
  return {
    marginEarned: costedOrders ? roundTo(revenue - cost, decimals) : null,
    marginPercent: revenue > 0 ? Number(((revenue - cost) / revenue * 100).toFixed(1)) : null,
    costedOrders,
    marginOrders: orders.length
  };
}

module.exports = { MARGIN_SELECT, orderCost, marginSummary };
