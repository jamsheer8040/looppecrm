import { defineStore } from 'pinia';

export const useIncentivesStore = defineStore('incentives', () => {
  const api = useApi();
  const toast = useToast();

  const mySummary = ref<any>(null);
  const overview = ref<any>(null);
  const config = ref<any>(null);
  const ledgerEntries = ref<any[]>([]);
  const ledgerTotal = ref(0);
  const loading = ref(false);
  const ledgerLoading = ref(false);
  const saving = ref(false);

  const fetchMySummary = async (quarter?: string) => {
    try {
      const res = await api.get('/incentives/my', quarter ? { quarter } : {});
      mySummary.value = res?.data || res;
      return mySummary.value;
    } catch {
      return null;
    }
  };

  const fetchOverview = async (params: { quarter?: string; branchId?: string; role?: string; search?: string } = {}) => {
    loading.value = true;
    try {
      const res = await api.get('/incentives/overview', params);
      overview.value = res?.data || res;
      return overview.value;
    } finally {
      loading.value = false;
    }
  };

  const fetchLedger = async (params: { quarter?: string; userId?: string; monthKey?: string; page?: number; limit?: number } = {}) => {
    ledgerLoading.value = true;
    try {
      const res = await api.get('/incentives/ledger', params);
      const data = res?.data || res;
      ledgerEntries.value = data?.entries || [];
      ledgerTotal.value = data?.pagination?.total || ledgerEntries.value.length;
      return data;
    } finally {
      ledgerLoading.value = false;
    }
  };

  const fetchConfig = async () => {
    const res = await api.get('/incentives/config');
    config.value = res?.data || res;
    return config.value;
  };

  const saveConfig = async (payload: any) => {
    saving.value = true;
    try {
      const res = await api.put('/incentives/config', payload);
      config.value = res?.data || res;
      toast.showSuccess('Star & incentive rules updated');
      await fetchMySummary();
      return config.value;
    } finally {
      saving.value = false;
    }
  };

  const addManualAdjustment = async (payload: { userId: string; points: number; monthKey: string; note: string }) => {
    saving.value = true;
    try {
      const res = await api.post('/incentives/manual', payload);
      toast.showSuccess('Star adjustment saved');
      await fetchMySummary();
      return res?.data || res;
    } finally {
      saving.value = false;
    }
  };

  const finalizeQuarter = async (payload: { quarterKey: string; branchId?: string; notes?: string }) => {
    saving.value = true;
    try {
      const res = await api.post('/incentives/finalize', payload);
      toast.showSuccess(`Quarter ${payload.quarterKey} finalized and locked`);
      return res?.data || res;
    } finally {
      saving.value = false;
    }
  };

  const reopenQuarter = async (payload: { quarterKey: string; branchId?: string }) => {
    saving.value = true;
    try {
      const res = await api.post('/incentives/reopen', payload);
      toast.showSuccess(`Quarter ${payload.quarterKey} reopened`);
      return res?.data || res;
    } finally {
      saving.value = false;
    }
  };

  return {
    mySummary,
    overview,
    config,
    ledgerEntries,
    ledgerTotal,
    loading,
    ledgerLoading,
    saving,
    fetchMySummary,
    fetchOverview,
    fetchLedger,
    fetchConfig,
    saveConfig,
    addManualAdjustment,
    finalizeQuarter,
    reopenQuarter
  };
});
