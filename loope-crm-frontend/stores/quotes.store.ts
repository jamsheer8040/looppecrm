import { defineStore } from 'pinia';

interface QuoteSectionItem {
  id?: string
  product: string
  desc?: string
  qty?: number
  cost?: number
  price?: number
  disc?: number
  order?: number
  totalPrice?: number
  margin?: number
}

interface QuoteSection {
  id?: string
  title: string
  order: number
  pricingMode: 'PER_ITEM' | 'GROUP_PRICE'
  groupPrice?: number
  showSubtotal: boolean
  collapsed?: boolean       // frontend-only UI state, not sent to API
  items: QuoteSectionItem[]
  sectionTotal?: number     // computed, returned by API
}

export interface LocalQuoteItem {
  _lid: string           // local UI id (generate with Math.random)
  id?: string            // DB id — present only when editing existing quote
  product: string
  desc: string
  qty: number
  unitCost: number
  unitPrice: number
  disc: number
}

export interface LocalScopeItem {
  _lid: string
  id?: string
  product: string
  desc: string
}

export interface LocalSection {
  _lid: string
  id?: string            // DB id — present only when editing existing quote
  title: string
  pricingMode: 'PER_ITEM' | 'GROUP_PRICE'
  groupPrice: number
  showSubtotal: boolean
  collapsed: boolean     // UI only — never sent to API
  items: LocalQuoteItem[] | LocalScopeItem[]
}

export interface QuoteBuilderColumn {
  key: 'index' | 'product' | 'desc' | 'qty' | 'unitCost' | 'unitPrice' | 'disc' | 'total' | 'margin'
  label: string
  description: string
  required: boolean
  visible: boolean
}

export const DEFAULT_QUOTE_BUILDER_COLUMNS: QuoteBuilderColumn[] = [
  { key: 'index', label: '#', description: 'Row number', required: false, visible: true },
  { key: 'product', label: 'Product / Service', description: 'Item or service name (required to save)', required: true, visible: true },
  { key: 'desc', label: 'Description', description: 'Optional line item details', required: false, visible: true },
  { key: 'qty', label: 'Qty', description: 'Item quantity', required: false, visible: true },
  { key: 'unitCost', label: 'Unit Cost', description: 'Internal cost price', required: false, visible: true },
  { key: 'unitPrice', label: 'Unit Price', description: 'Customer unit price', required: false, visible: true },
  { key: 'disc', label: 'Disc%', description: 'Line discount percentage', required: false, visible: true },
  { key: 'total', label: 'Total', description: 'Calculated line total', required: false, visible: true },
  { key: 'margin', label: 'Margin', description: 'Internal profit margin %', required: false, visible: true }
];

const cloneDefaultColumns = (): QuoteBuilderColumn[] =>
  DEFAULT_QUOTE_BUILDER_COLUMNS.map(c => ({ ...c }));

export function newLid(): string {
  return '_' + Math.random().toString(36).slice(2, 9)
}

export const useQuotesStore = defineStore('quotes', () => {
  const api = useApi();
  const authStore = useAuthStore();
  const uiStore = useUiStore();
  const toast = useToast();

  const quotes = ref<any[]>([]);
  const totalQuotes = ref(0);
  const currentQuote = ref<any>(null);
  const loading = ref(false);
  const error = ref<string | null>(null);
  const builderColumns = ref<QuoteBuilderColumn[]>(cloneDefaultColumns());
  const builderSettingsUserId = ref<string | null>(null);
  const builderSettingsSaving = ref(false);

  const fetchBuilderSettings = async (force = false) => {
    const uid = authStore.user?.id || null;
    if (!force && uid && builderSettingsUserId.value === uid) return builderColumns.value;
    try {
      const response = await api.get('/quotes/builder-settings');
      const cols = response?.columns || response?.data?.columns;
      if (Array.isArray(cols) && cols.length) {
        builderColumns.value = cols;
        builderSettingsUserId.value = uid;
      }
    } catch {
      // Fall back to defaults if request fails
      if (!builderColumns.value.length) builderColumns.value = cloneDefaultColumns();
    }
    return builderColumns.value;
  };

  const saveBuilderSettings = async (columns: QuoteBuilderColumn[]) => {
    builderSettingsSaving.value = true;
    try {
      const response = await api.put('/quotes/builder-settings', {
        columns: columns.map(c => ({ key: c.key, visible: c.required ? true : Boolean(c.visible) }))
      });
      const cols = response?.columns || response?.data?.columns;
      if (Array.isArray(cols) && cols.length) {
        builderColumns.value = cols;
        builderSettingsUserId.value = authStore.user?.id || null;
      }
      toast.showSuccess('Quote structure saved for your account');
      return builderColumns.value;
    } finally {
      builderSettingsSaving.value = false;
    }
  };

  async function reorderSections(quoteId: string, orderedSectionIds: string[]) {
    const updated = await api.patch(`/quotes/${quoteId}/sections/reorder`, { orderedSectionIds });
    if (currentQuote.value?.id === quoteId) currentQuote.value = updated.data || updated;
    return updated.data || updated;
  }

  const fetchQuotes = async (params: any = {}) => {
    loading.value = true;
    try {
      const response = await api.get('/quotes', params);
      if (response.pagination) {
        quotes.value = response.data || [];
        totalQuotes.value = response.pagination.total;
      } else {
        quotes.value = response.data || response || [];
      }
    } catch (err: any) {
      error.value = err.message;
    } finally {
      loading.value = false;
    }
  };

  const fetchQuotesByDeal = async (dealId: string) => {
    return fetchQuotes({ dealId });
  };

  const fetchQuoteById = async (id: string) => {
    loading.value = true;
    try {
      const response = await api.get(`/quotes/${id}`);
      currentQuote.value = response.data || response;
    } catch (err: any) {
      error.value = err.message;
    } finally {
      loading.value = false;
    }
  };

  const createQuote = async (dealId: string, data: any) => {
    try {
      const response = await api.post(`/deals/${dealId}/quotes`, data);
      await fetchQuotes();
      return response.data || response;
    } catch (err) {
      throw err;
    }
  };

  // No deal: target = { customerId } or { leadId }.
  const createQuoteFor = async (target: { customerId?: string; leadId?: string }, data: any) => {
    const response = await api.post('/quotes', { ...data, ...target });
    await fetchQuotes();
    return response.data || response;
  };

  const updateQuote = async (id: string, data: any) => {
    try {
      const response = await api.put(`/quotes/${id}`, data);
      if (currentQuote.value?.id === id) {
        currentQuote.value = { ...currentQuote.value, ...(response.data || response) };
      }
      return response.data || response;
    } catch (err) {
      throw err;
    }
  };

  const approveQuote = async (id: string) => {
    try {
      const response = await api.patch(`/quotes/${id}/approve`);
      if (currentQuote.value?.id === id) currentQuote.value = response.data || response;
      toast.showSuccess('Quote approved successfully');
      return response.data || response;
    } catch (err) {
      throw err;
    }
  };

  const rejectQuote = async (id: string, reason: string) => {
    try {
      const response = await api.patch(`/quotes/${id}/reject`, { reason });
      if (currentQuote.value?.id === id) currentQuote.value = response.data || response;
      toast.showSuccess('Quote rejected');
      return response.data || response;
    } catch (err) {
      throw err;
    }
  };

  const acceptQuote = async (id: string) => {
    try {
      const response = await api.patch(`/quotes/${id}/accept`);
      if (currentQuote.value?.id === id) currentQuote.value = response.data || response;
      toast.showSuccess('Quote marked as ACCEPTED by customer');
      return response.data || response;
    } catch (err) {
      throw err;
    }
  };

  const convertToOrder = async (id: string) => {
    try {
      const response = await api.patch(`/quotes/${id}/convert-to-order`);
      toast.showSuccess('Quote converted to Sales Order!');
      return response.data || response;
    } catch (err) {
      throw err;
    }
  };

  // Records that staff shared the quotation; it does not imply delivery or acceptance.
  const markSent = async (id: string, payload: { channel: string; note?: string; requestKey: string }) => {
    const response = await api.post(`/quotes/${id}/sent`, payload);
    if (currentQuote.value?.id === id) currentQuote.value = response.data || response;
    toast.showSuccess('Quotation marked as Sent');
    return response.data || response;
  };

  const deleteQuote = async (id: string) => {
    try {
      await api.del(`/quotes/${id}`);
      quotes.value = quotes.value.filter(q => q.id !== id);
      toast.showSuccess('Quote deleted successfully');
    } catch (err) {
      throw err;
    }
  };

  const recallQuote = async (id: string) => {
    try {
      const response = await api.patch(`/quotes/${id}/recall`);
      if (currentQuote.value?.id === id) currentQuote.value = response.data || response;
      toast.showSuccess('Quote recalled to Draft');
      return response.data || response;
    } catch (err) {
      throw err;
    }
  };

  return {
    quotes,
    totalQuotes,
    currentQuote,
    loading,
    error,
    builderColumns,
    builderSettingsSaving,
    fetchBuilderSettings,
    saveBuilderSettings,
    fetchQuotes,
    fetchQuotesByDeal,
    fetchQuoteById,
    createQuote,
    createQuoteFor,
    updateQuote,
    approveQuote,
    rejectQuote,
    acceptQuote,
    convertToOrder,
    markSent,
    reorderSections,
    deleteQuote,
    recallQuote
  };
});
