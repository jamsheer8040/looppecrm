import { defineStore } from 'pinia';

export const useReportsStore = defineStore('reports', () => {
  const api = useApi();
  
  const salesData = shallowRef(null);
  const leadData = shallowRef(null);
  const taskData = shallowRef(null);
  const loading = ref(false);
  const error = ref(null);

  const fetchSalesReport = async (params = {}) => {
    loading.value = true;
    try {
      const response = await api.get('/reports/sales', { params });
      salesData.value = response.data || response;
    } catch (err) {
      error.value = err.message;
    } finally {
      loading.value = false;
    }
  };

  const fetchLeadReport = async () => {
    loading.value = true;
    try {
      const response = await api.get('/reports/leads');
      leadData.value = response.data || response;
    } catch (err) {
      error.value = err.message;
    } finally {
      loading.value = false;
    }
  };

  const fetchTaskReport = async () => {
    loading.value = true;
    try {
      const response = await api.get('/reports/tasks');
      taskData.value = response.data || response;
    } catch (err) {
      error.value = err.message;
    } finally {
      loading.value = false;
    }
  };

  return {
    salesData,
    leadData,
    taskData,
    loading,
    error,
    fetchSalesReport,
    fetchLeadReport,
    fetchTaskReport
  };
});
