import { defineStore } from 'pinia';

export const useDashboardStore = defineStore('dashboard', () => {
  const api = useApi();

  const summary = ref<any>(null);
  const superSummary = ref<any>(null);
  const loading = ref(false);
  const error = ref<string | null>(null);

  const fetchSummary = async (params: { period?: string; anchor?: string } = {}) => {
    loading.value = true;
    error.value = null;
    try {
      summary.value = await api.get('/dashboard/summary', params);
    } catch (err: any) {
      error.value = err.message;
    } finally {
      loading.value = false;
    }
  };

  const fetchSuperSummary = async () => {
    loading.value = true;
    try {
      superSummary.value = await api.get('/dashboard/super-summary');
    } catch (err: any) {
      error.value = err.message;
    } finally {
      loading.value = false;
    }
  };

  return {
    summary,
    superSummary,
    loading,
    error,
    fetchSummary,
    fetchSuperSummary
  };
});
