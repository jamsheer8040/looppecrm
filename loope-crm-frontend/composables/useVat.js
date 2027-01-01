import { currencyDecimals, roundTo } from '~/stores/currency.store';

// Quote and order amounts are stored before VAT. Screens add it at the company rate, like the quotation PDF.
let loadedAt = 0;
let pending = null;

// currency: the record's currency (value or getter); each function also takes one. Default: the branch being viewed.
export const useVat = (currency) => {
  const rate = useState('company-vat-rate', () => null); // null until known
  const load = () => {
    if (!import.meta.client || pending || Date.now() - loadedAt < 60000) return;
    pending = useApi().get('/quotes/vat-rate')
      .then(r => { const n = Number(r?.vatRate); if (Number.isFinite(n)) { rate.value = n; loadedAt = Date.now(); } })
      .catch(() => {}) // amounts are then labelled "before VAT"
      .finally(() => { pending = null; });
  };
  const store = useCurrencyStore();
  const codeOf = code => code || toValue(currency) || store.currencyCode;
  const round = (v, code) => roundTo(v, currencyDecimals(codeOf(code)));
  const vatOf = (net, code) => round(Number(net || 0) * (rate.value || 0) / 100, code);
  const withVat = (net, code) => round(Number(net || 0) + vatOf(net, code), code);
  // Whole amounts stay short; anything with fils shows both decimals.
  const money = (v, code) => store.formatCurrency(round(v, code), codeOf(code), Number.isInteger(round(v, code)) ? 0 : 2);
  load();
  return { rate, vatOf, withVat, money };
};
