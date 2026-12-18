export const useApi = () => {
  const config = useRuntimeConfig();
  const authStore = useAuthStore();
  const uiStore = useUiStore();

  const fetchWrapper = async (path: string, options: any = {}) => {
    const apiBase = config.public.apiBase;
    const url = `${apiBase}${path}`;
    
    // Add Authorization and Branch headers
    const headers: Record<string, string> = {
      ...options.headers,
    };
    if (authStore.token) {
      headers['Authorization'] = `Bearer ${authStore.token}`;
    }

    const branchesStore = useBranchesStore();
    const activeBranchId = branchesStore.activeBranchId || (import.meta.client ? localStorage.getItem('loope_active_branch_id') : null);
    if (activeBranchId) {
      headers['x-branch-id'] = activeBranchId;
    }



    try {
      const response: any = await $fetch(url, {
        ...options,
        headers
      });

      // Always unwrap backend success() responses
      if (response && typeof response === 'object' && response.success && response.data !== undefined) {
        // If it has pagination or meta, return them alongside data
        if (response.pagination || response.meta) {
          return {
            data: response.data,
            pagination: response.pagination,
            meta: response.meta
          };
        }
        return response.data;
      }

      return response;


    } catch (err: any) {
      // Intercept 401
      if (err.status === 401) {
        authStore.logout();
      }
      
      // Intercept 500 or others
      if (err.status >= 500) {
        uiStore.addToast({ type: 'danger', message: 'Internal Server Error' });
      } else if (err.data?.message) {
        let msg = err.data.message;
        if (err.data.errors && Array.isArray(err.data.errors) && err.data.errors.length > 0) {
          msg = err.data.errors.map((e: any) => e.msg || e.message).filter(Boolean).join(', ');
        }
        uiStore.addToast({ type: 'danger', message: msg });
      }

      throw err;
    }

  };

  return {
    getBlob: (path: string) => fetchWrapper(path, { method: 'GET', responseType: 'blob' }),
    postBlob: (path: string, body: any) => fetchWrapper(path, { method: 'POST', body, responseType: 'blob' }),
    get: (path: string, params?: any) => fetchWrapper(path, { method: 'GET', params }),
    post: (path: string, body?: any) => fetchWrapper(path, { method: 'POST', body }),
    put: (path: string, body?: any) => fetchWrapper(path, { method: 'PUT', body }),
    patch: (path: string, body?: any) => fetchWrapper(path, { method: 'PATCH', body }),
    del: (path: string) => fetchWrapper(path, { method: 'DELETE' })
  };
};
