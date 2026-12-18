import { defineStore } from 'pinia';

export const useUsersStore = defineStore('users', () => {
  const api = useApi();

  const users = ref<any[]>([]);
  const totalUsers = ref(0);
  const currentUser = ref<any>(null);
  const loading = ref(false);
  const error = ref<string | null>(null);

  const fetchUsers = async (params: Record<string, any> = {}) => {
    loading.value = true;
    error.value = null;
    try {
      const response = await api.get('/users', params);
      if (response.pagination) {
        users.value = response.data || [];
        totalUsers.value = response.pagination.total;
      } else {
        users.value = Array.isArray(response) ? response : (response?.users || response || []);
        totalUsers.value = users.value.length;
      }
    } catch (err: any) {
      error.value = err.message;
    } finally {
      loading.value = false;
    }
  };

  const fetchUserById = async (id: string) => {
    loading.value = true;
    try {
      const response = await api.get(`/users/${id}`);
      currentUser.value = response;
      return response;
    } catch (err: any) {
      error.value = err.message;
    } finally {
      loading.value = false;
    }
  };

  const fetchComprehensiveUser = async (id: string) => {
    loading.value = true;
    try {
      const response = await api.get(`/users/${id}/comprehensive`);
      currentUser.value = response;
      return response;
    } catch (err: any) {
      error.value = err.message;
    } finally {
      loading.value = false;
    }
  };

  const createUser = async (data: Record<string, any>) => {
    try {
      const response = await api.post('/auth/register', data);
      return response;
    } catch (err: any) {
      throw err;
    }
  };

  const updateUser = async (id: string, data: Record<string, any>) => {
    try {
      const response = await api.put(`/users/${id}`, data);
      const index = users.value.findIndex(u => u.id === id);
      if (index !== -1) users.value[index] = { ...users.value[index], ...response };
      if (currentUser.value?.id === id) currentUser.value = { ...currentUser.value, ...response };
      return response;
    } catch (err: any) {
      throw err;
    }
  };

  const toggleUserStatus = async (id: string, isActive: boolean) => {
    try {
      const response = await api.put(`/users/${id}`, { isActive });
      const index = users.value.findIndex(u => u.id === id);
      if (index !== -1) users.value[index] = { ...users.value[index], isActive: response.isActive ?? isActive };
      return response;
    } catch (err: any) {
      throw err;
    }
  };

  return {
    users,
    totalUsers,
    currentUser,
    loading,
    error,
    fetchUsers,
    fetchUserById,
    fetchComprehensiveUser,
    createUser,
    updateUser,
    toggleUserStatus,
  };
});
