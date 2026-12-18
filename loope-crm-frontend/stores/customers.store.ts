import { defineStore } from 'pinia';

export const useCustomersStore = defineStore('customers', () => {
  const api = useApi();
  const toast = useToast();

  const customers = ref([]);
  const currentCustomer = ref(null);
  const loading = ref(false);
  const totalCustomers = ref(0);

  const fetchCustomers = async (params = {}) => {
    loading.value = true;
    try {
      const response = await api.get('/customers', params);
      if (response.pagination) {
        customers.value = response.data || [];
        totalCustomers.value = response.pagination.total;
      } else {
        customers.value = response.data || response || [];
      }
    } catch (err) {
      console.error('Fetch Customers Error:', err);
    } finally {
      loading.value = false;
    }
  };

  const fetchCustomerById = async (id) => {
    loading.value = true;
    try {
      const response = await api.get(`/customers/${id}`);
      currentCustomer.value = response.data || response;
    } catch (err) {
      console.error('Fetch Customer Error:', err);
    } finally {
      loading.value = false;
    }
  };

  const updateCustomer = async (id, data) => {
    try {
      const response = await api.patch(`/customers/${id}`, data);
      if (currentCustomer.value?.id === id) {
        currentCustomer.value = { ...currentCustomer.value, ...data };
      }
      toast.showSuccess('Customer updated successfully');
      return response.data || response;
    } catch (err) {
      throw err;
    }
  };

  const deleteCustomer = async (id) => {
    try {
      await api.delete(`/customers/${id}`);
      customers.value = customers.value.filter(c => c.id !== id);
      toast.showSuccess('Customer deleted');
    } catch (err) {
      throw err;
    }
  };

  const createCustomer = async (data) => {
    try {
      const response = await api.post('/customers', data);
      toast.showSuccess('Customer created successfully');
      return response.data || response;
    } catch (err) {
      throw err;
    }
  };

  const fetchCustomerStatement = async (id: string, params = {}) => {
    try {
      const response = await api.get(`/customers/${id}/statement`, params);
      return response.data || response;
    } catch (err: any) {
      toast.showError(err.message || 'Failed to fetch statement');
      throw err;
    }
  };

  const fetchProductAbstract = async (id: string, productId?: string) => {
    try {
      const response = await api.get(`/customers/${id}/product-abstract`, { productId });
      return response.data || response;
    } catch (err: any) {
      toast.showError(err.message || 'Failed to fetch product abstract');
      throw err;
    }
  };

  const uploadDocument = async (id: string, docData: any) => {
    try {
      const response = await api.post(`/customers/${id}/documents`, docData);
      toast.showSuccess('Customer document uploaded');
      if (currentCustomer.value?.id === id) {
        await fetchCustomerById(id);
      }
      return response.data || response;
    } catch (err: any) {
      toast.showError(err.message || 'Failed to upload document');
      throw err;
    }
  };

  const deleteDocument = async (customerId: string, docId: string) => {
    try {
      await api.delete(`/customers/documents/${docId}`);
      toast.showSuccess('Document deleted');
      if (currentCustomer.value?.id === customerId) {
        await fetchCustomerById(customerId);
      }
    } catch (err: any) {
      toast.showError(err.message || 'Failed to delete document');
      throw err;
    }
  };

  const sendExpiryAlert = async (docId: string) => {
    try {
      const response = await api.post(`/customers/documents/${docId}/send-alert`);
      toast.showSuccess('1-Click Expiry alert email sent to customer!');
      return response.data || response;
    } catch (err: any) {
      toast.showError(err.message || 'Failed to send alert email');
      throw err;
    }
  };

  return {
    customers,
    currentCustomer,
    loading,
    totalCustomers,
    fetchCustomers,
    fetchCustomerById,
    createCustomer,
    updateCustomer,
    fetchCustomerStatement,
    fetchProductAbstract,
    uploadDocument,
    deleteDocument,
    sendExpiryAlert,
    deleteCustomer
  };
});

