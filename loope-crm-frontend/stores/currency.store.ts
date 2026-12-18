import { defineStore } from 'pinia';

export interface Currency {
  code: string;
  name: string;
  symbol: string;
  isDefault: boolean;
}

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

  const saveCurrencies = async (newCurrencies: Currency[]) => {
    try {
      await api.post('/settings/currencies', { currencies: newCurrencies });
      currencies.value = newCurrencies;
      toast.showSuccess('Currencies updated');
    } catch (err: any) {
      toast.showError(err.message || 'Failed to update currencies');
      throw err;
    }
  };

  // The company's default currency (Settings → Currency) is loaded once on first use.
  let requested = false;
  const ensureLoaded = () => {
    if (requested || !import.meta.client) return;
    requested = true;
    if (!currencies.value.length) fetchCurrencies().catch(() => { requested = false; });
  };
  const currencyCode = computed(() => { ensureLoaded(); return defaultCurrency.value.code; });

  // Sales records have no per-record currency choice, so amounts use the company default (e.g. "AED 6,000").
  const formatCurrency = (value: number | string | null | undefined, _ignored?: unknown, decimals = 0) => {
    const amount = new Intl.NumberFormat('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals }).format(Number(value || 0));
    return `${currencyCode.value} ${amount}`;
  };
  const formatCompact = (value: number | string | null | undefined) =>
    `${currencyCode.value} ${new Intl.NumberFormat('en-US', { notation: 'compact', compactDisplay: 'short' }).format(Number(value || 0))}`;

  return {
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
