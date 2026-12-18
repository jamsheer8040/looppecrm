// API client for the customer portal. Uses its own session (separate from staff sign-in).
const KEY = 'loope_portal_token';

export const portalToken = {
  get: (): string => (import.meta.client ? localStorage.getItem(KEY) || '' : ''),
  set: (t: string) => { if (import.meta.client) localStorage.setItem(KEY, t); },
  clear: () => { if (import.meta.client) localStorage.removeItem(KEY); }
};

export const usePortalApi = () => {
  const call = async (path: string, options: any = {}) => {
    const token = portalToken.get();
    try {
      const res: any = await $fetch(`/api/portal${path}`, { ...options, headers: { ...(options.headers || {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) } });
      return res && typeof res === 'object' && res.success && res.data !== undefined ? res.data : res;
    } catch (err: any) {
      if (err?.status === 401 && !path.startsWith('/auth/')) { portalToken.clear(); navigateTo('/portal/login'); }
      throw err;
    }
  };
  return {
    get: (path: string, params?: any) => call(path, { method: 'GET', params }),
    post: (path: string, body?: any) => call(path, { method: 'POST', body }),
    getBlob: (path: string) => call(path, { method: 'GET', responseType: 'blob' })
  };
};

// Saves a downloaded PDF/photo with the given file name.
export async function portalDownload(path: string, fileName: string) {
  const blob = await usePortalApi().getBlob(path);
  const url = URL.createObjectURL(blob); const a = document.createElement('a');
  a.href = url; a.download = fileName; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
