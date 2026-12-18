import { defineStore } from 'pinia';

export const useOrdersStore = defineStore('orders', () => {
  const api = useApi();
  const toast = useToast();

  const orders = ref([]);
  const currentOrder = ref(null);
  const summary = ref(null);
  const loading = ref(false);
  const totalOrders = ref(0);

  const fetchOrders = async (params = {}) => {
    loading.value = true;
    try {
      const response = await api.get('/orders', params);
      if (response.pagination) {
        orders.value = response.data || [];
        totalOrders.value = response.pagination.total;
      } else {
        orders.value = response.data || response || [];
      }
    } catch (err) {
      console.error('Fetch Orders Error:', err);
    } finally {
      loading.value = false;
    }
  };

  const fetchOrderById = async (id) => {
    loading.value = true;
    try {
      const response = await api.get(`/orders/${id}`);
      currentOrder.value = response.data || response;
    } catch (err) {
      console.error('Fetch Order Error:', err);
    } finally {
      loading.value = false;
    }
  };

  const fetchSummary = async () => {
    try {
      const response = await api.get('/orders/summary');
      summary.value = response.data || response;
    } catch (err) {
      console.error('Fetch Summary Error:', err);
    }
  };

  const updateOrderStatus = async (id, status) => {
    try {
      const response = await api.patch(`/orders/${id}/status`, { status });
      if (currentOrder.value?.id === id) {
        currentOrder.value = { ...currentOrder.value, status };
      }
      toast.showSuccess(`Order status updated to ${status}`);
      return response.data || response;
    } catch (err) {
      throw err;
    }
  };

  const updateStageStatus = async (orderId, stageId, status) => {
    try {
      const response = await api.patch(`/orders/${orderId}/stages/${stageId}/status`, { status });
      // Update local state for immediate feedback
      if (currentOrder.value?.id === orderId) {
        const stageIndex = currentOrder.value.executionStages?.findIndex(s => s.id === stageId);
        if (stageIndex !== -1) {
          currentOrder.value.executionStages[stageIndex].status = status;
        }
      }
      toast.showSuccess(`Stage marked as ${status}`);
      return response.data || response;
    } catch (err) {
      throw err;
    }
  };

  const assignStage = async (orderId, stageId, userId) => {
    try {
      const response = await api.patch(`/orders/${orderId}/stages/${stageId}/assign`, { userId });
      if (currentOrder.value?.id === orderId) {
        const stageIndex = currentOrder.value.executionStages?.findIndex(s => s.id === stageId);
        if (stageIndex !== -1) {
          // Note: response should probably contain the populated user object
          currentOrder.value.executionStages[stageIndex].user = response.user || response.data?.user;
          currentOrder.value.executionStages[stageIndex].assignedToId = userId;
        }
      }
      toast.showSuccess('Stage assigned');
      return response.data || response;
    } catch (err) {
      throw err;
    }
  };

  const updateNotes = async (orderId, stageId, notes) => {
    try {
      const response = await api.patch(`/orders/${orderId}/stages/${stageId}/notes`, { notes });
      if (currentOrder.value?.id === orderId) {
        const stageIndex = currentOrder.value.executionStages?.findIndex(s => s.id === stageId);
        if (stageIndex !== -1) {
          currentOrder.value.executionStages[stageIndex].notes = notes;
        }
      }
      return response.data || response;
    } catch (err) {
      throw err;
    }
  };

  const addCustomStage = async (orderId, name, order) => {
    try {
      const response = await api.post(`/orders/${orderId}/stages`, { name, order });
      if (currentOrder.value?.id === orderId) {
        if (!currentOrder.value.executionStages) currentOrder.value.executionStages = [];
        currentOrder.value.executionStages.push(response.data || response);
        // Sort by order
        currentOrder.value.executionStages.sort((a, b) => a.order - b.order);
      }
      toast.showSuccess('Custom stage added');
      return response.data || response;
    } catch (err) {
      throw err;
    }
  };

  return {
    orders,
    currentOrder,
    summary,
    loading,
    totalOrders,
    fetchOrders,
    fetchOrderById,
    fetchSummary,
    updateOrderStatus,
    updateStageStatus,
    assignStage,
    updateNotes,
    addCustomStage
  };
});
