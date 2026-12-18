import { defineStore } from 'pinia';

export interface Stage {
  id: string;
  name: string;
  order: number;
  [key: string]: any;
}

export interface Deal {
  id: string;
  title: string;
  stageId: string;
  value?: number;
  [key: string]: any;
}

export const useDealsStore = defineStore('deals', () => {
  const api = useApi();
  const uiStore = useUiStore();
  const { $socket } = useNuxtApp();

  const deals = ref<Deal[]>([]);
  const stages = ref<Stage[]>([]);
  const summary = ref<any>({});
  const totalDeals = ref(0);
  const currentDeal = ref<Deal | null>(null);
  const loading = ref(false);
  const error = ref<string | null>(null);

  // Initialize Socket Listeners
  const setupSocket = () => {
    const socket = $socket();
    if (!socket) return;

    socket.on('deal:stage_updated', (data: any) => {
      // Find and update the deal in the list
      const index = deals.value.findIndex(d => d.id === data.dealId);
      if (index !== -1) {
        // We might want to fetch the updated deal or just update the stage locally
        // For Kanban, it's better to fetch summary again too
        fetchDeals(); 
        fetchDealSummary();
      }
      
      if (currentDeal.value?.id === data.dealId) {
        fetchDealById(data.dealId);
      }
    });

    socket.on('deal:created', () => {
      fetchDeals();
      fetchDealSummary();
    });
  };

  const fetchStages = async () => {
    try {
      const response = await api.get('/pipeline/stages');
      const data = (response as Stage[]) || [];
      // Deduplicate by ID to prevent UI glitches if API or state sync doubles up
      const uniqueStages = [...new Map(data.map((item: Stage) => [item.id, item])).values()];
      stages.value = uniqueStages.sort((a, b) => a.order - b.order);
    } catch (err) {

      console.error('Failed to fetch stages:', err);
    }
  };

  const fetchDeals = async (params: any = {}) => {
    loading.value = true;
    try {
      const response = await api.get('/deals', params);
      // useApi now always unwraps { data }
      if (response?.pagination) {
        deals.value = response.data || [];
        totalDeals.value = response.pagination.total;
      } else {
        deals.value = response?.deals || response || [];
        totalDeals.value = deals.value.length;
      }
    } catch (err: any) {
      error.value = err.message;
    } finally {
      loading.value = false;
    }
  };

  const fetchDealSummary = async () => {
    try {
      const response = await api.get('/deals/summary');
      summary.value = response;
    } catch (err) {
      console.error('Failed to fetch summary:', err);
    }
  };

  const fetchDealById = async (id: string) => {
    loading.value = true;
    try {
      const response = await api.get(`/deals/${id}`);
      currentDeal.value = response;
    } catch (err: any) {
      error.value = err.message;
    } finally {
      loading.value = false;
    }
  };

  const createDeal = async (data: any) => {
    try {
      const response = await api.post('/deals', data);
      await fetchDeals();
      await fetchDealSummary();
      return response;
    } catch (err) {
      throw err;
    }
  };

  const updateDeal = async (id: string, data: any) => {
    try {
      const response = await api.put(`/deals/${id}`, data);
      if (currentDeal.value?.id === id) {
        currentDeal.value = { ...currentDeal.value, ...response };
      }
      return response;
    } catch (err) {
      throw err;
    }
  };

  const moveDealStage = async (dealId: string, stageId: string) => {
    // Optimistic Update locally
    const dealIndex = deals.value.findIndex(d => d.id === dealId);
    let originalStageId: string | null = null;
    
    if (dealIndex !== -1) {
      const deal = deals.value[dealIndex];
      if (deal) {
        originalStageId = deal.stageId;
        deal.stageId = stageId;
      }
    }

    try {
      await api.patch(`/deals/${dealId}/stage`, { stageId });
      // Recalculate summary to be sure
      await fetchDealSummary();
    } catch (err) {
      // Revert on error
      if (dealIndex !== -1 && originalStageId) {
        const deal = deals.value[dealIndex];
        if (deal) {
          deal.stageId = originalStageId;
        }
      }
      throw err;
    }
  };

  const closeDeal = async (dealId: string, outcome: string, notes = '') => {
    try {
      const response = await api.patch(`/deals/${dealId}/close`, { outcome, notes });
      await fetchDeals();
      await fetchDealSummary();
      if (currentDeal.value?.id === dealId) {
        await fetchDealById(dealId);
      }
      return response;
    } catch (err) {
      throw err;
    }
  };


  return {
    deals,
    stages,
    summary,
    totalDeals,
    currentDeal,
    loading,
    error,
    setupSocket,
    fetchStages,
    fetchDeals,
    fetchDealSummary,
    fetchDealById,
    createDeal,
    updateDeal,
    moveDealStage,
    closeDeal
  };
});
