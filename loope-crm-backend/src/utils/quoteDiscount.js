// The global discount applies to the whole quotation, on top of item discounts.
// Item prices are stored before it, so the form can show and change it later.
const roundTo = (v, decimals) => Math.round((Number(v || 0) + Number.EPSILON) * 10 ** decimals) / 10 ** decimals;
const round2 = v => roundTo(v, 2);

// Nothing sent keeps the current discount.
function readGlobalDiscount(value, current = 0) {
  if (value === undefined) return Number(current || 0);
  const n = value === null || value === '' ? 0 : Number(value);
  if (!Number.isFinite(n) || n < 0 || n > 100) throw { statusCode: 400, message: 'The global discount must be between 0 and 100%' };
  return round2(n);
}

const afterDiscount = (net, percent, decimals = 2) => roundTo(Number(net || 0) * (1 - Number(percent || 0) / 100), decimals);

// nets: one amount per priced line (a group-priced section is one line), so the total equals the printed lines.
// The combined percentage (item and global discounts together) decides whether approval is needed.
function quoteTotals(nets, itemDiscountPercent, percent, decimals = 2) {
  return {
    totalAmount: roundTo(nets.reduce((sum, net) => sum + afterDiscount(net, percent, decimals), 0), decimals),
    discountPercent: round2(100 * (1 - (1 - Number(itemDiscountPercent || 0) / 100) * (1 - Number(percent || 0) / 100)))
  };
}
// Accepts saved sections or ones about to be created ({ items: { create } }).
const sectionNets = sections => sections.flatMap(s => s.pricingMode === 'GROUP_PRICE' ? [Number(s.groupPrice || 0)] : (s.items?.create || s.items || []).map(i => Number(i.totalPrice)));

module.exports = { readGlobalDiscount, afterDiscount, quoteTotals, sectionNets, roundTo };
