export const useToast = () => {
  const uiStore = useUiStore();

  return {
    showSuccess: (message) => uiStore.addToast({ type: 'success', message }),
    showError: (message) => uiStore.addToast({ type: 'danger', message }),
    showWarning: (message) => uiStore.addToast({ type: 'warning', message }),
    showInfo: (message) => uiStore.addToast({ type: 'info', message })
  };
};
