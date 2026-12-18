import { defineStore } from 'pinia';

export const usePipelineStore = defineStore('pipeline', () => {
  const api = useApi();

  const stages = ref<any[]>([]);
  const loading = ref(false);
  const error = ref<string | null>(null);

  // Getters
  const sortedStages = computed(() => [...stages.value].sort((a, b) => a.order - b.order));
  const defaultStage = computed(() => stages.value.find(s => s.isDefault));

  const fetchStages = async (pipelineId?: string) => {
    loading.value = true;
    error.value = null;
    try {
      const params = pipelineId ? { pipelineId } : {};
      const response = await api.get('/pipeline/stages', params);
      stages.value = Array.isArray(response) ? response : (response?.stages || response || []);
    } catch (err: any) {
      error.value = err.message;
    } finally {
      loading.value = false;
    }
  };

  const createStage = async (data: Record<string, any>) => {
    const response = await api.post('/pipeline/stages', data);
    stages.value.push(response);
    return response;
  };

  const updateStage = async (id: string, data: Record<string, any>) => {
    const response = await api.put(`/pipeline/stages/${id}`, data);
    const idx = stages.value.findIndex(s => s.id === id);
    if (idx !== -1) stages.value[idx] = { ...stages.value[idx], ...response };
    return response;
  };

  const deleteStage = async (id: string) => {
    await api.del(`/pipeline/stages/${id}`);
    stages.value = stages.value.filter(s => s.id !== id);
  };

  const reorderStages = async (orderedIds: string[]) => {
    await api.patch('/pipeline/stages/reorder', { orderedIds });
    // Re-assign order values optimistically
    orderedIds.forEach((id, index) => {
      const stage = stages.value.find(s => s.id === id);
      if (stage) stage.order = index + 1;
    });
  };

  return {
    stages,
    loading,
    error,
    sortedStages,
    defaultStage,
    fetchStages,
    createStage,
    updateStage,
    deleteStage,
    reorderStages,
  };
});
