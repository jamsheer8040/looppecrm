// Every amount of a record is in the base currency of its branch. A branch without its own uses the company currency.
// Totals over all branches are converted to the company currency at the current rates from Settings.
const { decimalsOf, defaultCurrency } = require('./quoteCurrency');
const { roundTo } = require('./quoteDiscount');

const COMPANY_ONLY = [{ code: 'AED', name: 'UAE Dirham', symbol: 'AED', isDefault: true }];
function parseCurrencies(value) {
  if (!value) return COMPANY_ONLY;
  try { return JSON.parse(value); } catch { return COMPANY_ONLY; }
}

function branchMoney(currencies, branches) {
  const company = defaultCurrency(currencies).code;
  const codes = new Map(branches.map(b => [b.id, b.currency || company]));
  const codeFor = branchId => codes.get(branchId) || company; // also for 'all'
  const rateOf = code => {
    const rate = code === company ? 1 : Number(currencies.find(c => c.code === code)?.rate);
    if (!(rate > 0)) throw { statusCode: 409, message: `${code} has no exchange rate. An admin can set it in Settings, under Masters, Currency.` };
    return rate;
  };
  const convert = (amount, from, to) => from === to ? Number(amount || 0) : Number(amount || 0) * rateOf(from) / rateOf(to);
  return {
    company, currencies, codeFor, convert,
    decimalsFor: branchId => decimalsOf(codeFor(branchId)),
    toCompany: (amount, branchId) => convert(amount, codeFor(branchId), company),
    // Amounts as seen from one branch, or in the company currency for 'all'.
    view(viewId) {
      const code = codeFor(viewId), decimals = decimalsOf(code);
      const amount = (value, branchId) => convert(value, codeFor(branchId), code);
      const round = value => roundTo(value, decimals);
      return { code, decimals, amount, round, sum: (rows, pick) => round(rows.reduce((total, row) => total + amount(pick(row), row.branchId), 0)) };
    }
  };
}

async function loadMoney(prisma) {
  const [setting, branches] = await Promise.all([
    prisma.settings.findUnique({ where: { key: 'SYSTEM_CURRENCIES' } }),
    prisma.branch.findMany({ select: { id: true, currency: true } })
  ]);
  return branchMoney(parseCurrencies(setting?.value), branches);
}

module.exports = { parseCurrencies, branchMoney, loadMoney };
