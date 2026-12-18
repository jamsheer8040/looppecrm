import { defineStore } from 'pinia';

export interface Lead {
  id: string;
  name: string;
  email?: string;
  phone?: string;
  company?: string;
  status: string;
  [key: string]: any;
}

export const useLeadsStore = defineStore('leads', () => {
  const api = useApi();
  
  const leads = ref<Lead[]>([]);
  const totalLeads = ref(0);
  const currentLead = ref<Lead | null>(null);
  const activities = ref<any[]>([]);
  const loading = ref(false);
  const error = ref<string | null>(null);

  const fetchLeads = async (params: any = {}) => {
    loading.value = true;
    try {
      const response = await api.get('/leads', params);
      // useApi now unwraps the response.data
      if (response?.pagination) {
        leads.value = response.data || [];
        totalLeads.value = response.pagination.total;
      } else {
        leads.value = response?.leads || response || [];
        totalLeads.value = leads.value.length;
      }
    } catch (err: any) {
      error.value = err.message;
    } finally {
      loading.value = false;
    }
  };

  const fetchLeadById = async (id: string) => {
    loading.value = true;
    try {
      currentLead.value = await api.get(`/leads/${id}`);
      return currentLead.value;
    } catch (err: any) {
      error.value = err.message;
    } finally {
      loading.value = false;
    }
  };

  const createLead = async (data: any) => {
    loading.value = true;
    try {
      const response = await api.post('/leads', data);
      (leads.value as Lead[]).unshift(response);
      return response;
    } catch (err) {
      throw err;
    } finally {
      loading.value = false;
    }
  };

  const updateLead = async (id: string, data: any) => {
    loading.value = true;
    try {
      const response = await api.put(`/leads/${id}`, data);
      if (currentLead.value?.id === id) currentLead.value = { ...currentLead.value, ...response };
      const index = leads.value.findIndex((l: Lead) => l.id === id);
      if (index !== -1) leads.value[index] = { ...leads.value[index], ...response };
      return response;
    } catch (err) {
      throw err;
    } finally {
      loading.value = false;
    }
  };

  const changeStatus = async (id: string, status: string, options: any = {}) => {
    try {
      const response = await api.patch(`/leads/${id}/status`, { ...options, status });
      const index = leads.value.findIndex((l: Lead) => l.id === id);
      if (index !== -1) leads.value[index] = { ...leads.value[index], ...response };
      if (currentLead.value?.id === id) currentLead.value = { ...currentLead.value, ...response };
      return response;
    } catch (err) {
      throw err;
    }
  };

  const fetchActivities = async (leadId: string) => {
    try {
      activities.value = await api.get(`/leads/${leadId}/activities`);
    } catch (err) {
      console.error('FetchActivities Error:', err);
    }
  };

  const createActivity = async (leadId: string, data: any) => {
    try {
      const response = await api.post(`/leads/${leadId}/activities`, data);
      activities.value.unshift(response);
      return response;
    } catch (err) {
      throw err;
    }
  };

  return {
    leads,
    totalLeads,
    currentLead,
    activities,
    loading,
    error,
    fetchLeads,
    fetchLeadById,
    createLead,
    updateLead,
    changeStatus,
    fetchActivities,
    createActivity
  };
});
