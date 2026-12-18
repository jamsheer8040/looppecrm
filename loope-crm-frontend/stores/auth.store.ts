import { defineStore } from 'pinia';

export interface User {
  id: string;
  email: string;
  name: string;
  role: 'SUPER' | 'ADMIN' | 'MANAGER' | 'AGENT' | 'ENGINEER' | 'EXTERNAL_ENGINEER';
  branchId: string | null;
  branch: { id: string; name: string; code: string; color: string } | null;
  avatar?: string;
  permissions?: Record<string, Record<string, any>>;
  allowedBranches?: { branchId: string; branch: { id: string; name: string; code: string; color: string } }[];
}

export const useAuthStore = defineStore('auth', () => {
  const user = ref<User | null>(null);
  const token = useCookie('loope_auth_token', { maxAge: 60 * 60 * 24 * 7 });
  
  // Synchronously ensure token is set from localStorage fallback if cookie is missing
  if (import.meta.client) {
    if (!token.value) {
      const fallback = localStorage.getItem('loope_auth_token');
      if (fallback) token.value = fallback;
    }
    const savedUser = localStorage.getItem('loope_auth_user');
    if (savedUser) user.value = JSON.parse(savedUser);
  }

  const isAuthenticated = ref(!!token.value);

  // Getters
  const isSuperAdmin = computed(() => user.value?.role === 'SUPER');
  const isAdmin = computed(() => user.value?.role === 'ADMIN');
  const isEngineer = computed(() => user.value?.role === 'ENGINEER');
  const currentBranch = computed(() => user.value?.branch || null);
  const currentBranchId = computed(() => user.value?.branchId || null);

  const canViewFinancials = computed(() => {
    if (!user.value) return false;
    if (user.value.role === 'SUPER' || user.value.role === 'ADMIN' || user.value.role === 'MANAGER') return true;
    if (user.value.role === 'ENGINEER') return false;
    return hasPermission('orders', 'view_financials');
  });

  const login = async (email: string, password: string) => {
    try {
      const api = useApi();
      const response = await api.post('/auth/login', { email, password });
      
      token.value = response.token;
      user.value = response.user;
      const branches = useBranchesStore();
      branches.$reset();
      branches.setActiveBranch(response.user.branchId || response.user.allowedBranches?.[0]?.branchId || 'branch_default');
      isAuthenticated.value = true;
      
      if (import.meta.client) {
        localStorage.setItem('loope_auth_token', response.token);
        localStorage.setItem('loope_auth_user', JSON.stringify(response.user));
      }
      
      return true;
    } catch (err: any) {
      console.error('Login Error:', err);
      throw err;
    }
  };

  const logout = () => {
    user.value = null;
    token.value = null;
    isAuthenticated.value = false;
    if (import.meta.client) {
      localStorage.removeItem('loope_auth_token');
      localStorage.removeItem('loope_auth_user');
      localStorage.removeItem('loope_active_branch_id');
    }
    useBranchesStore().$reset();
    navigateTo('/auth/login');
  };

  const fetchMe = async () => {
    if (!token.value) {
      logout();
      return;
    }

    try {
      const api = useApi();
      const response = await api.get('/auth/me');
      const userData = response.user || response;
      user.value = userData;
      const branches = useBranchesStore();
      const allocated = [userData.branchId, ...(userData.allowedBranches || []).map((entry: any) => entry.branchId)];
      if (userData.role !== 'SUPER' && !allocated.includes(branches.activeBranchId)) {
        const branchId = allocated.find(Boolean);
        if (branchId) branches.setActiveBranch(branchId);
      }
      
      if (import.meta.client) {
        localStorage.setItem('loope_auth_user', JSON.stringify(userData));
      }
      
      isAuthenticated.value = true;
    } catch (err: any) {
      console.error('FetchMe Error:', err);
      if (err.status === 401) {
        logout();
      }
    }
  };

  // Initialize async user data fetch if token exists
  if (isAuthenticated.value) {
    // We can delay fetchMe to avoid blocking, but the token is already populated above!
    setTimeout(() => {
      fetchMe();
    }, 0);
  }

  const hasPermission = (moduleKey: string, actionKey: string = 'view'): boolean => {
    if (!user.value) return false;
    if (user.value.role === 'SUPER') return true;
    if (moduleKey === 'settings' && actionKey === 'view') return true;
    if (!user.value.permissions || !Object.keys(user.value.permissions).length) return true;
    const mod = user.value.permissions[moduleKey];
    if (!mod) return false;
    return !!mod[actionKey];
  };

  const canAccessMenu = (moduleKey: string): boolean => {
    if (moduleKey === 'settings') return true;
    return hasPermission(moduleKey, 'view');
  };

  return {
    user,
    token, // expose token so useApi can read it directly
    isAuthenticated,
    isSuperAdmin,
    isAdmin,
    isEngineer,
    canViewFinancials,
    currentBranch,
    currentBranchId,
    hasPermission,
    canAccessMenu,
    login,
    logout,
    fetchMe
  };
});
