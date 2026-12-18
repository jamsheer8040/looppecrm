import { defineStore } from 'pinia';

export const useTasksStore = defineStore('tasks', () => {
  const api = useApi();
  const toast = useToast();

  const tasks = ref([]);
  const loading = ref(false);

  const fetchTasks = async (params = {}) => {
    loading.value = true;
    try {
      const response = await api.get('/tasks', params);
      // Handles both /tasks and potentially nested tasks if needed
      tasks.value = response.data || response || [];
    } catch (err) {
      console.error('Fetch Tasks Error:', err);
    } finally {
      loading.value = false;
    }
  };

  const createTask = async (data) => {
    try {
      const response = await api.post('/tasks', data);
      tasks.value.unshift(response.data || response);
      toast.showSuccess('Task created');
      return response.data || response;
    } catch (err) {
      throw err;
    }
  };

  const updateTask = async (id, data) => {
    try {
      const response = await api.put(`/tasks/${id}`, data);
      const index = tasks.value.findIndex(t => t.id === id);
      if (index !== -1) {
        tasks.value[index] = { ...tasks.value[index], ...(response.data || response) };
      }
      return response.data || response;
    } catch (err) {
      throw err;
    }
  };

  const completeTask = async (id) => {
    try {
      const response = await api.patch(`/tasks/${id}/complete`);
      const index = tasks.value.findIndex(t => t.id === id);
      if (index !== -1) {
        tasks.value[index].status = 'DONE';
        tasks.value[index].completedAt = new Date().toISOString();
      }
      toast.showSuccess('Task completed');
      return response.data || response;
    } catch (err) {
      throw err;
    }
  };

  const uncompleteTask = async (id) => {
    try {
      const response = await api.patch(`/tasks/${id}/uncomplete`);
      const index = tasks.value.findIndex(t => t.id === id);
      if (index !== -1) {
        tasks.value[index].status = 'TODO';
        tasks.value[index].completedAt = null;
      }
      toast.showSuccess('Task updated');
      return response.data || response;
    } catch (err) {
      throw err;
    }
  };

  const deleteTask = async (id) => {
    try {
      await api.del(`/tasks/${id}`);
      tasks.value = tasks.value.filter(t => t.id !== id);
      toast.showSuccess('Task deleted');
    } catch (err) {
      throw err;
    }
  };

  return {
    tasks,
    loading,
    fetchTasks,
    createTask,
    updateTask,
    completeTask,
    uncompleteTask,
    deleteTask
  };
});
