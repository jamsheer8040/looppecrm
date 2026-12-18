import { ref, computed } from 'vue';

export function useBranch() {
  const auth = useAuthStore();

  // Whether to show branch badges (only in SUPER view)
  const showBranchBadges = computed(() => auth.isSuperAdmin);

  // Active branch filter for SUPER admin list pages
  const activeBranchFilter = ref<string | null>(null); // null = all branches

  // Branch filter query param for API calls
  const branchFilterParam = computed(() => {
    if (!auth.isSuperAdmin) return {};
    if (!activeBranchFilter.value) return {};
    return { branchId: activeBranchFilter.value };
  });

  function setBranchFilter(branchId: string | null) {
    activeBranchFilter.value = branchId;
  }

  return { 
    showBranchBadges, 
    activeBranchFilter, 
    branchFilterParam, 
    setBranchFilter 
  };
}
