import { defineStore } from 'pinia';

export const usePrivilegesStore = defineStore('privileges', () => {
  const api = useApi();
  const toast = useToast();

  const moduleDefinitions = ref([]);
  const rolePermissions = ref<Record<string, any>>({
    ADMIN: {},
    MANAGER: {},
    ENGINEER: {},
    AGENT: {}
  });
  const loading = ref(false);

  const fetchRolePermissions = async () => {
    loading.value = true;
    try {
      const response = await api.get('/privileges/roles');
      const data = response.data || response;
      moduleDefinitions.value = data.MODULE_DEFINITIONS || [];
      rolePermissions.value.ADMIN = data.ADMIN || {};
      rolePermissions.value.MANAGER = data.MANAGER || {};
      rolePermissions.value.ENGINEER = data.ENGINEER || {};
      rolePermissions.value.AGENT = data.AGENT || {};
    } catch (err) {
      console.error('Fetch Role Permissions Error:', err);
    } finally {
      loading.value = false;
    }
  };

  const updateRolePermissions = async (role: string, permissions: any) => {
    loading.value = true;
    try {
      await api.put(`/privileges/roles/${role}`, { permissions });
      rolePermissions.value[role] = permissions;
      toast.showSuccess(`Default privileges for ${role} saved successfully`);
    } catch (err: any) {
      console.error('Update Role Permissions Error:', err);
      toast.showError(err.message || `Failed to update permissions for ${role}`);
      throw err;
    } finally {
      loading.value = false;
    }
  };

  const fetchUserPermissions = async (userId: string) => {
    try {
      const response = await api.get(`/privileges/users/${userId}`);
      return response.data || response;
    } catch (err) {
      console.error('Fetch User Permissions Error:', err);
      throw err;
    }
  };

  const updateUserPermissions = async (userId: string, customPermissions: any) => {
    try {
      const response = await api.put(`/privileges/users/${userId}`, { customPermissions });
      toast.showSuccess('User custom permissions saved successfully');
      return response.data || response;
    } catch (err: any) {
      console.error('Update User Permissions Error:', err);
      toast.showError(err.message || 'Failed to save custom permissions');
      throw err;
    }
  };

  return {
    moduleDefinitions,
    rolePermissions,
    loading,
    fetchRolePermissions,
    updateRolePermissions,
    fetchUserPermissions,
    updateUserPermissions
  };
});
