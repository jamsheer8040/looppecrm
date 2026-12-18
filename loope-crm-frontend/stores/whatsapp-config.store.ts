import { defineStore } from 'pinia';

export const useWhatsAppConfigStore = defineStore('whatsappConfig', () => {
  const api = useApi();

  const connectionStatus = ref({
    connected: false,
    isConfigured: false,
    phoneNumber: null,
    wabaId: null,
    lastWebhookAt: null,
  });

  const credentials = ref({
    phoneNumberId: '',
    wabaId: '',
    accessToken: '',
    verifyToken: '',
    apiVersion: 'v19.0',
  });

  const templates = ref([]);
  const testResult = ref(null);
  const webhookLog = ref([]);
  const loading = ref(false);
  const error = ref(null);

  const fetchStatus = async () => {
    loading.value = true;
    try {
      const response = await api.get('/settings/whatsapp/status');
      connectionStatus.value = response;
    } catch (err: any) {
      error.value = err.message;
    } finally {
      loading.value = false;
    }
  };

  const saveCredentials = async (data: any) => {
    loading.value = true;
    try {
      await api.patch('/settings/whatsapp/credentials', data);
      await fetchStatus(); // Refresh status after saving
    } catch (err: any) {
      error.value = err.message;
      throw err;
    } finally {
      loading.value = false;
    }
  };

  const saveTemplates = async (data: any) => {
    loading.value = true;
    try {
      await api.patch('/settings/whatsapp/templates', data);
    } catch (err: any) {
      error.value = err.message;
      throw err;
    } finally {
      loading.value = false;
    }
  };

  const runConnectionTest = async () => {
    loading.value = true;
    try {
      const response = await api.post('/settings/whatsapp/test-connection');
      testResult.value = response;
      await fetchStatus();
      return response;
    } catch (err: any) {
      error.value = err.message;
      throw err;
    } finally {
      loading.value = false;
    }
  };

  const fetchWebhookLog = async () => {
    try {
      const response = await api.get('/settings/whatsapp/webhook-log');
      webhookLog.value = response;
    } catch (err: any) {
      console.error('Failed to fetch webhook log:', err);
    }
  };

  const disconnect = async () => {
    loading.value = true;
    try {
      await api.del('/settings/whatsapp/disconnect');
      await fetchStatus();
    } catch (err: any) {
      error.value = err.message;
      throw err;
    } finally {
      loading.value = false;
    }
  };

  return {
    connectionStatus,
    credentials,
    templates,
    testResult,
    webhookLog,
    loading,
    error,
    fetchStatus,
    saveCredentials,
    saveTemplates,
    runConnectionTest,
    fetchWebhookLog,
    disconnect,
  };
});
