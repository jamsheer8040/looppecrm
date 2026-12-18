import { defineStore } from 'pinia';

interface Branch {
  id: string;
  name: string;
  code: string;
  color: string;
  isActive: boolean;
  _count?: { users: number; leads: number; deals: number };
}

interface BranchStats {
  branch: Branch;
  leads: { total: number; new: number; qualified: number; lost: number };
  deals: { total: number; open: number; won: number; totalValue: number };
  orders: { total: number; completed: number; revenue: number };
  users: { total: number };
}

export const useBranchesStore = defineStore('branches', {
  state: () => ({
    branches: [] as Branch[],
    activeBranchId: (import.meta.client ? localStorage.getItem('loope_active_branch_id') : null) as string | null,
    currentBranchStats: null as BranchStats | null,
    allBranchesStats: [] as BranchStats[],
    loading: false
  }),
  actions: {
    async fetchBranches() {
      this.loading = true;
      try {
        const api = useApi();
        // Listing allocated metadata is independent of a previously selected branch.
        this.branches = await api.get('/branches');
        
        // Ensure activeBranchId is initialized to an allowed branch for the current user
        const authStore = useAuthStore();
        const allowed = this.userAllowedBranches;
        if (!this.activeBranchId || this.activeBranchId === 'all' || !allowed.some(b => b.id === this.activeBranchId)) {
          const defaultBranch = authStore.user?.branchId || allowed[0]?.id || this.branches[0]?.id || 'branch_default';
          this.setActiveBranch(defaultBranch);
        }
      } finally {
        this.loading = false;
      }
    },
    setActiveBranch(id: string) {
      this.activeBranchId = id;
      if (import.meta.client) {
        localStorage.setItem('loope_active_branch_id', id);
      }
    },
    async createBranch(data: { name: string; code: string; color: string }) {
      const api = useApi();
      const res = await api.post('/branches', data);
      this.branches.push(res);
      return res;
    },
    async updateBranch(id: string, data: Partial<Branch>) {
      const api = useApi();
      const res = await api.put(`/branches/${id}`, data);
      const idx = this.branches.findIndex(b => b.id === id);
      if (idx > -1) this.branches[idx] = res;
      return res;
    },
    async deleteBranch(id: string) {
      const api = useApi();
      await api.del(`/branches/${id}`);
      this.branches = this.branches.filter(b => b.id !== id);
    },
    async fetchAllBranchesStats() {
      const api = useApi();
      this.allBranchesStats = await api.get('/branches/stats');
    }
  },
  getters: {
    activeBranches: (state) => state.branches.filter(b => b.isActive),
    currentActiveBranch: (state): Branch | null => {
      if (!state.activeBranchId) return state.branches[0] || null;
      return state.branches.find(b => b.id === state.activeBranchId) || state.branches[0] || null;
    },
    userAllowedBranches: (state): Branch[] => {
      const authStore = useAuthStore();
      if (!authStore.user) return [];
      if (authStore.isSuperAdmin) return state.branches.filter(b => b.isActive);
      
      const allowedList: Branch[] = [];
      const user = authStore.user as any;
      if (user.allowedBranches && Array.isArray(user.allowedBranches)) {
        user.allowedBranches.forEach((ub: any) => {
          const bObj = ub.branch || state.branches.find(b => b.id === (ub.branchId || ub.id));
          if (bObj && !allowedList.some(b => b.id === bObj.id)) {
            allowedList.push(bObj);
          }
        });
      }
      if (user.branch && !allowedList.some(b => b.id === user.branch.id)) {
        allowedList.push(user.branch);
      }
      return allowedList;
    },
    getBranchById: (state) => (id: string) => state.branches.find(b => b.id === id),
    getBranchByCode: (state) => (code: string) => state.branches.find(b => b.code === code),
    totalLeadCount: (state) => state.allBranchesStats.reduce((acc, curr) => acc + curr.leads.total, 0),
    enrichedBranches: (state) => {
      return state.branches.map(branch => {
        const stats = state.allBranchesStats.find(s => s.branch.id === branch.id);
        return {
          ...branch,
          stats
        };
      });
    }
  }
});

