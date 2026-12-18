/**
 * Composable to check if the current branch context allows creating/editing records.
 * When "All Branches" is active, record creation is blocked — the user must switch to a specific branch.
 */
export const useBranchGuard = () => {
  const branchesStore = useBranchesStore();
  const ui = useUiStore();

  const isAllBranchesView = computed(() => branchesStore.activeBranchId === 'all');

  /**
   * Call before opening a create/edit modal.
   * Returns true if allowed, false if blocked (and shows a toast).
   */
  const guardCreate = () => {
    if (isAllBranchesView.value) {
      ui.addToast({
        type: 'warning',
        message: 'Please switch to a specific branch before creating or editing records.'
      });
      return false;
    }
    return true;
  };

  return {
    isAllBranchesView,
    guardCreate
  };
};
