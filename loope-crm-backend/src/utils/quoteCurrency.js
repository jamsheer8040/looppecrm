// A quotation can be priced in the customer's currency. Those prices are kept for the customer's document;
// every other amount (totals, costs, margins, orders) stays in the base currency of the quotation's branch.
const { afterDiscount, roundTo } = require('./quoteDiscount');

// 3 decimals for OMR, KWD and BHD, none for JPY, 2 for most.
function decimalsOf(code) {
  try { return new Intl.NumberFormat('en', { style: 'currency', currency: code }).resolvedOptions().maximumFractionDigits; } catch { return 2; }
}
const defaultCurrency = list => list.find(c => c.isDefault) || list[0] || { code: 'AED' };

// base: the branch's base currency (the company currency when left out). Returns null for it, else { code, rate, decimals, baseDecimals }
// where rate = base currency for one unit. Prices sent without a currency are in the base currency.
// The rate always comes from Settings; a draft keeps its own rate only when the currency has since been removed there.
function readQuoteCurrency(value, currencies, existing = null, base = defaultCurrency(currencies).code) {
  const code = typeof value === 'string' ? value.trim().toUpperCase() : value;
  if (code === undefined || code === null || code === '' || code === base) return null;
  if (typeof code !== 'string' || !/^[A-Z]{3}$/.test(code)) throw { statusCode: 400, message: 'Choose a valid currency for the quotation' };
  const company = defaultCurrency(currencies).code;
  const inCompany = c => c === company ? 1 : Number(currencies.find(x => x.code === c)?.rate) || 0; // Settings hold rates in the company currency
  const rate = roundTo(inCompany(base) && inCompany(code) / inCompany(base), 8) || (existing?.currency === code ? Number(existing.exchangeRate) : 0);
  if (!(rate > 0)) throw { statusCode: 400, message: `${code} has no exchange rate yet. An admin can set it in Settings, under Masters, Currency.` };
  return { code, rate, decimals: decimalsOf(code), baseDecimals: decimalsOf(base) };
}

// line: a processed quotation item whose unitPrice is in the quotation currency (its cost is always in the base currency).
function lineToBase(line, fx) {
  if (!fx) return line;
  const price = roundTo(line.unitPrice, fx.decimals);
  const net = roundTo(Number(line.quantity) * price * (1 - Number(line.discountPercent || 0) / 100), fx.decimals);
  const exact = price * fx.rate;
  return {
    ...line,
    currencyUnitPrice: price,
    currencyTotalPrice: net,
    unitPrice: roundTo(exact, fx.baseDecimals),
    totalPrice: roundTo(net * fx.rate, fx.baseDecimals),
    margin: exact > 0 ? roundTo((exact - Number(line.unitCost || 0)) / exact * 100, 2) : 0
  };
}
function groupToBase(price, fx) {
  if (!fx) return { groupPrice: price };
  const currencyGroupPrice = roundTo(price, fx.decimals);
  return { groupPrice: roundTo(currencyGroupPrice * fx.rate, fx.baseDecimals), currencyGroupPrice };
}

// The quotation's own currency fields. lines: items, or sections as saved or about to be created.
function currencyFields(fx, { items, sections }, globalDiscount) {
  if (!fx) return { currency: null, exchangeRate: null, currencyTotal: null };
  const nets = items ? items.map(i => i.currencyTotalPrice)
    : sections.flatMap(s => s.pricingMode === 'GROUP_PRICE' ? [s.currencyGroupPrice] : (s.items?.create || s.items || []).map(i => i.currencyTotalPrice));
  return { currency: fx.code, exchangeRate: fx.rate, currencyTotal: roundTo(nets.reduce((sum, net) => sum + afterDiscount(net, globalDiscount, fx.decimals), 0), fx.decimals) };
}

module.exports = { decimalsOf, defaultCurrency, readQuoteCurrency, lineToBase, groupToBase, currencyFields };
