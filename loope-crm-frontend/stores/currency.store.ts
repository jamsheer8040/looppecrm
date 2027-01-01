import { defineStore } from 'pinia';

export interface Currency {
  code: string;
  name: string;
  symbol: string;
  isDefault: boolean;
  rate?: number | null; // company currency for one unit; needed before it can be used on quotations
}

// 3 decimals for OMR, KWD and BHD, none for JPY, 2 for most.
export const currencyDecimals = (code: string) => {
  try { return new Intl.NumberFormat('en', { style: 'currency', currency: code }).resolvedOptions().maximumFractionDigits ?? 2; } catch { return 2; }
};
export const roundTo = (value: any, decimals: number) => Math.round((Number(value || 0) + Number.EPSILON) * 10 ** decimals) / 10 ** decimals;

export const useCurrencyStore = defineStore('currency', () => {
  const api = useApi();
  const toast = useToast();

  const currencies = ref<Currency[]>([]);
  const loading = ref(false);

  const defaultCurrency = computed(() => {
    return currencies.value.find(c => c.isDefault) || { code: 'AED', name: 'UAE Dirham', symbol: 'AED', isDefault: true };
  });

  const fetchCurrencies = async () => {
    loading.value = true;
    try {
      const response = await api.get('/settings/currencies');
      currencies.value = response.data || response || [];
    } catch (err) {
      console.error('Fetch Currencies Error:', err);
    } finally {
      loading.value = false;
    }
  };

  // A refused save already shows the server's reason.
  const saveCurrencies = async (newCurrencies: Currency[]) => {
    await api.post('/settings/currencies', { currencies: newCurrencies });
    await fetchCurrencies();
    toast.showSuccess('Currencies updated');
  };

  // The company's default currency (Settings → Currency) is loaded once on first use.
  let requested = false;
  const ensureLoaded = () => {
    if (requested || !import.meta.client) return;
    requested = true;
    if (!currencies.value.length) fetchCurrencies().catch(() => { requested = false; });
  };

  // Every stored amount is in the base currency of its record's branch, also for a quotation priced in another one.
  // A branch without its own currency, and the all-branches view, use the company currency.
  // Without a branch: the branch being viewed.
  const branches = useBranchesStore();
  const codeFor = (branchId?: string | null) => {
    ensureLoaded();
    return branches.currencyByBranch[branchId || branches.activeBranchId || ''] || defaultCurrency.value.code;
  };
  const currencyCode = computed(() => codeFor());

  // e.g. "AED 6,000". Rials always show their baisa when there are any, since a rial is worth much more.
  const formatCurrency = (value: number | string | null | undefined, code?: string | null, decimals = 0) => {
    const shown = code || currencyCode.value;
    const digits = currencyDecimals(shown);
    const places = digits > 2 && (decimals || !Number.isInteger(roundTo(value, digits))) ? digits : decimals;
    return `${shown} ${new Intl.NumberFormat('en-US', { minimumFractionDigits: places, maximumFractionDigits: places }).format(Number(value || 0))}`;
  };
  const formatCompact = (value: number | string | null | undefined, code?: string | null) =>
    `${code || currencyCode.value} ${new Intl.NumberFormat('en-US', { notation: 'compact', compactDisplay: 'short' }).format(Number(value || 0))}`;

  // Company currency for one unit; 0 when no rate is set.
  const rateOf = (code: string) => code === defaultCurrency.value.code ? 1 : Number(currencies.value.find(c => c.code === code)?.rate) || 0;
  const convert = (value: number | string | null | undefined, from: string, to: string) =>
    from === to || !rateOf(from) || !rateOf(to) ? Number(value || 0) : Number(value || 0) * rateOf(from) / rateOf(to);
  // Written from the stronger currency, e.g. "1 OMR = 9.55 AED", whichever way round it is stored.
  const rateText = (code: string, base: string, rate: number | string) => {
    const r = Number(rate) || 1;
    return r >= 1 ? `1 ${code} = ${r} ${base}` : `1 ${base} = ${Number((1 / r).toPrecision(6))} ${code}`;
  };

  // An amount in a quotation's own currency, e.g. "OMR 125.500".
  const formatIn = (code: string, value: number | string | null | undefined) => {
    const digits = currencyDecimals(code);
    return `${code} ${new Intl.NumberFormat('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(Number(value || 0))}`;
  };

  return {
    formatIn,
    codeFor,
    rateOf,
    convert,
    rateText,
    currencies,
    loading,
    defaultCurrency,
    fetchCurrencies,
    saveCurrencies,
    formatCurrency,
    formatCompact,
    currencyCode
  };
});
