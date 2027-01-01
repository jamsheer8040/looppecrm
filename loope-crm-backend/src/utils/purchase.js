const { Prisma } = require('@prisma/client');
const { fail, dubaiDay } = require('./leadLifecycle');
const Decimal = Prisma.Decimal;
function text(value, max, required = false, label = 'Text') {
  if (value != null && typeof value !== 'string') fail(`${label} must be text`);
  const result = value?.trim() || '';
  if (required && !result) fail(`${label} is required`);
  if (result.length > max) fail(`${label} must be up to ${max} characters`);
  return result || null;
}
function date(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) fail('Select a valid date');
  const result = new Date(`${value}T00:00:00Z`);
  if (!Number.isFinite(result.getTime()) || result.toISOString().slice(0, 10) !== value) fail('Select a valid date');
  return result;
}
function money(value, max = '999999999', decimals = 2) {
  if (!['number', 'string'].includes(typeof value) || !/^\d{1,9}(\.\d{1,3})?$/.test(String(value)) || (String(value).split('.')[1] || '').length > decimals) fail(`Use non-negative amounts with up to ${decimals === 3 ? 'three' : decimals === 2 ? 'two' : decimals} decimal places`);
  const result = new Decimal(value);
  if (result.gt(max)) fail('Amount exceeds the allowed maximum');
  return result;
}
// decimals: of the order's currency (OMR has 3)
function lines(input, decimals = 2) {
  if (!Array.isArray(input) || !input.length || input.length > 100) fail('Add between 1 and 100 purchase items');
  return input.map((item, position) => {
    if (!Number.isSafeInteger(item.quantity) || item.quantity < 1 || item.quantity > 1000000) fail('Quantity must be a whole number between 1 and 1,000,000');
    const unitCost = money(item.unitCost, undefined, decimals), taxRate = money(item.taxRate ?? 0, '100');
    const subtotal = unitCost.mul(item.quantity).toDecimalPlaces(decimals);
    const taxTotal = subtotal.mul(taxRate).div(100).toDecimalPlaces(decimals);
    const total = subtotal.plus(taxTotal);
    if (total.gt('999999999999.999')) fail('Line total is too large');
    return { productId: text(item.productId, 100), name: text(item.name, 200, true, `Item ${position + 1} name`), quantity: item.quantity, unitCost, taxRate, subtotal, taxTotal, total, position };
  });
}
function totals(items) {
  const result = {};
  for (const key of ['subtotal', 'taxTotal', 'total']) {
    result[key] = items.reduce((sum, item) => sum.plus(item[key]), new Decimal(0));
    if (result[key].gt('999999999999.999')) fail('Order total is too large');
  }
  return result;
}
module.exports = { text, date, money, lines, totals, dubaiDay };
