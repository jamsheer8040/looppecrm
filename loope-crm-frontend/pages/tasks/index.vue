<template>
  <div class="px-6 py-6 md:px-10 lg:px-16 min-h-screen pb-20">
    <!-- Header -->
    <div class="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
      <div>
        <h1 class="text-3xl font-bold text-crm-text tracking-tight">Task Center</h1>
        <p class="text-crm-text-secondary mt-1">Manage your team objectives and client follow-ups.</p>
      </div>

      <UiButton class="bg-crm-accent text-white" @click="editTask(null)">
        <template #leading><Plus class="w-4 h-4" /></template>
        New Task
      </UiButton>
    </div>



    <!-- Filters Bar -->
    <div class="bg-white border border-crm-border p-4 rounded-2xl shadow-sm mb-8 flex flex-wrap items-center gap-4">
      <div class="flex items-center gap-2">
        <span class="text-[10px] font-bold uppercase text-crm-muted tracking-widest pl-1">Priority</span>
        <UiSelect 
          v-model="filters.priority"
          :options="[
            { label: 'All Priorities', value: 'ALL' },
            { label: 'High', value: 'HIGH' },
            { label: 'Medium', value: 'MEDIUM' },
            { label: 'Low', value: 'LOW' }
          ]"
          class="w-32"
        />
      </div>

      <div class="flex items-center gap-2">
        <span class="text-[10px] font-bold uppercase text-crm-muted tracking-widest pl-1">Status</span>
        <UiSelect 
          v-model="filters.status"
          :options="[
            { label: 'All Status', value: 'ALL' },
            { label: 'Pending', value: 'PENDING' },
            { label: 'Done', value: 'DONE' }
          ]"
          class="w-32"
        />
      </div>

      <div class="flex items-center gap-2 ml-auto">
        <UiButton 
          variant="secondary" 
          size="sm" 
          :class="filters.myTasks ? 'bg-indigo-100 text-crm-accent border-indigo-200' : ''"
          @click="filters.myTasks = !filters.myTasks"
        >
          {{ filters.myTasks ? 'Showing My Tasks' : 'Showing All Tasks' }}
        </UiButton>
      </div>
    </div>

    <!-- Tasks List -->
    <div v-if="tasksStore.loading" class="space-y-3">
        <UiSkeleton v-for="i in 5" :key="i" width="100%" height="80px" />
    </div>

    <div v-else-if="!filteredTasks.length" class="bg-white border border-crm-border border-dashed rounded-3xl py-20 flex flex-col items-center justify-center text-center">
       <div class="p-6 bg-slate-50 rounded-full text-slate-300 mb-4">
         <ClipboardList class="w-12 h-12" />
       </div>
       <h3 class="text-lg font-bold text-crm-text">No tasks found</h3>
       <p class="text-crm-text-secondary mt-1">Refine your search or create a new objective.</p>
       <UiButton variant="ghost" class="mt-4" @click="resetFilters">Reset Filters</UiButton>
    </div>

    <div v-else class="space-y-3">
       <TasksTaskItem 
        v-for="task in filteredTasks" 
        :key="task.id" 
        :task="task" 
        @complete="tasksStore.completeTask"
        @uncomplete="tasksStore.uncompleteTask"
        @delete="tasksStore.deleteTask"
        editable
        @edit="editTask"
       />
    </div>

    <!-- Modal -->
    <TasksTaskFormModal 
      v-model="showTaskModal" 
      :task="editing"
      @saved="loadTasks"
    />
  </div>
</template>

<script setup>
import { Plus, ClipboardList, Filter } from 'lucide-vue-next';

definePageMeta({
  middleware: 'auth'
});

const tasksStore = useTasksStore();
const authStore = useAuthStore();

const showTaskModal = ref(false);
const editing = ref(null);
const editTask = task => { editing.value = task; showTaskModal.value = true; };
const filters = reactive({
  priority: 'ALL',
  status: 'ALL',
  myTasks: true
});


const filteredTasks = computed(() => {
  let list = tasksStore.tasks;

  if (filters.myTasks) {
    list = list.filter(t => t.assignedToId === authStore.user?.id);
  }

  if (filters.priority !== 'ALL') {
    list = list.filter(t => t.priority === filters.priority);
  }

  if (filters.status !== 'ALL') {
    if (filters.status === 'PENDING') {
      list = list.filter(t => t.status !== 'DONE');
    } else {
      list = list.filter(t => t.status === filters.status);
    }
  }

  // Sort: Overdue first, then by priority (High -> Low), then by due date
  return list.sort((a, b) => {
    // Done at the bottom
    if (a.status === 'DONE' && b.status !== 'DONE') return 1;
    if (a.status !== 'DONE' && b.status === 'DONE') return -1;

    // Overdue check
    const isAOverdue = a.dueDate && new Date(a.dueDate) < new Date();
    const isBOverdue = b.dueDate && new Date(b.dueDate) < new Date();
    if (isAOverdue && !isBOverdue) return -1;
    if (!isAOverdue && isBOverdue) return 1;

    // Priority
    const priorityMap = { HIGH: 3, MEDIUM: 2, LOW: 1 };
    if (priorityMap[a.priority] !== priorityMap[b.priority]) {
       return priorityMap[b.priority] - priorityMap[a.priority];
    }

    // Due Date
    return new Date(a.dueDate || 0) - new Date(b.dueDate || 0);
  });
});

const loadTasks = () => {
  tasksStore.fetchTasks();
};

onMounted(() => {
  loadTasks();
});


const resetFilters = () => {
  filters.priority = 'ALL';
  filters.status = 'ALL';
  filters.myTasks = false;
};
</script>
