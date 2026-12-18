import { defineStore } from 'pinia';

export const useExecutionTemplateStore = defineStore('executionTemplate', () => {
  const api = useApi();
  const templates = ref([]);
  const loading = ref(false);

  const sortedTemplates = computed(() => {
    return [...templates.value].sort((a, b) => a.order - b.order);
  });

  const fetchTemplates = async (branchId = null) => {
    loading.value = true;
    try {
      const data = await api.get('/execution-templates', { params: { branchId } });
      templates.value = data;
    } catch (err) {
      console.error('Failed to fetch execution templates', err);
    } finally {
      loading.value = false;
    }
  };

  const createTemplate = async (data) => {
    try {
      const newTemplate = await api.post('/execution-templates', data);
      templates.value.push(newTemplate);
      return newTemplate;
    } catch (err) {
      throw err;
    }
  };

  const updateTemplate = async (id, data) => {
    try {
      const updated = await api.put(`/execution-templates/${id}`, data);
      const index = templates.value.findIndex(t => t.id === id);
      if (index !== -1) templates.value[index] = updated;
      return updated;
    } catch (err) {
      throw err;
    }
  };

  const deleteTemplate = async (id) => {
    try {
      await api.delete(`/execution-templates/${id}`);
      templates.value = templates.value.filter(t => t.id !== id);
    } catch (err) {
      throw err;
    }
  };

  const reorderTemplates = async (orderedIds) => {
    try {
      await api.patch('/execution-templates/reorder', { orderedIds });
    } catch (err) {
      throw err;
    }
  };

  const autoExecutionSequence = ref(true);

  const fetchConfig = async () => {
    try {
      const data = await api.get('/settings/execution-config');
      autoExecutionSequence.value = data.autoExecutionSequence;
    } catch (err) {
      console.error('Failed to fetch execution config', err);
    }
  };

  const saveConfig = async (val) => {
    try {
      const data = await api.post('/settings/execution-config', { autoExecutionSequence: val });
      autoExecutionSequence.value = data.autoExecutionSequence;
    } catch (err) {
      throw err;
    }
  };

  return {
    templates,
    sortedTemplates,
    loading,
    autoExecutionSequence,
    fetchTemplates,
    createTemplate,
    updateTemplate,
    deleteTemplate,
    reorderTemplates,
    fetchConfig,
    saveConfig
  };
});
