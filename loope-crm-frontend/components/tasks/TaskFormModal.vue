<template>
  <UiModal
    :model-value="modelValue"
    @update:model-value="$emit('update:modelValue', $event)"
    :title="isEditing ? 'Edit Task' : 'Create New Task'"
    size="md"
  >
    <div class="space-y-4">
      <!-- Title -->
      <div class="space-y-1">
        <label class="text-[10px] font-bold uppercase text-crm-muted tracking-widest pl-1">Task Title</label>
        <input 
          v-model="form.title"
          type="text" 
          placeholder="e.g. Schedule follow-up call" 
          class="w-full bg-white border border-crm-border rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-crm-accent/20 focus:border-crm-accent"
        />
      </div>

      <!-- Description -->
      <div class="space-y-1">
        <label class="text-[10px] font-bold uppercase text-crm-muted tracking-widest pl-1">Description (Optional)</label>
        <textarea 
          v-model="form.description"
          rows="3" 
          placeholder="Additional details..." 
          class="w-full bg-white border border-crm-border rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-crm-accent/20 focus:border-crm-accent"
        ></textarea>
      </div>

      <div class="grid grid-cols-2 gap-4">
        <!-- Priority -->
        <div class="space-y-1">
          <label class="text-[10px] font-bold uppercase text-crm-muted tracking-widest pl-1">Priority</label>
          <UiSelect 
            v-model="form.priority"
            :options="[
              { label: 'Low', value: 'LOW' },
              { label: 'Medium', value: 'MEDIUM' },
              { label: 'High', value: 'HIGH' }
            ]"
          />
        </div>

        <!-- Due Date -->
        <div class="space-y-1">
          <label class="text-[10px] font-bold uppercase text-crm-muted tracking-widest pl-1">Due Date</label>
          <input 
            v-model="form.dueDate"
            type="date" 
            class="w-full bg-white border border-crm-border rounded-xl px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-crm-accent/20 focus:border-crm-accent"
          />
        </div>
      </div>

      <!-- Assignee -->
      <div class="space-y-1">
        <label class="text-[10px] font-bold uppercase text-crm-muted tracking-widest pl-1">Assigned To</label>
        <UiSelect 
          v-model="form.assignedToId"
          :options="userOptions"
          placeholder="Select team member"
          :disabled="loadingUsers"
        />
      </div>

      <!-- Optional Linkage (Hidden if provided via props) -->
      <div v-if="!dealId && !salesOrderId" class="grid grid-cols-2 gap-4">
         <div class="space-y-1 opacity-50 cursor-not-allowed">
            <label class="text-[10px] font-bold uppercase text-crm-muted tracking-widest pl-1">Link to Deal</label>
            <div class="w-full bg-slate-50 border border-crm-border rounded-xl px-4 py-2.5 text-xs text-crm-muted italic">Advanced Search Required</div>
         </div>
         <div class="space-y-1 opacity-50 cursor-not-allowed">
            <label class="text-[10px] font-bold uppercase text-crm-muted tracking-widest pl-1">Link to Order</label>
            <div class="w-full bg-slate-50 border border-crm-border rounded-xl px-4 py-2.5 text-xs text-crm-muted italic">Advanced Search Required</div>
         </div>
      </div>
    </div>

    <template #footer>
      <UiButton variant="ghost" @click="$emit('update:modelValue', false)">Cancel</UiButton>
      <UiButton 
        class="bg-crm-accent text-white" 
        :disabled="!isValid || submitting"
        @click="handleSubmit"
      >
        <template #leading v-if="submitting"><RefreshCw class="w-4 h-4 animate-spin" /></template>
        {{ isEditing ? 'Save Changes' : 'Create Task' }}
      </UiButton>
    </template>
  </UiModal>
</template>

<script setup>
import { RefreshCw } from 'lucide-vue-next';

const props = defineProps({
  modelValue: Boolean,
  task: Object,
  dealId: String,
  salesOrderId: String
});

const emit = defineEmits(['update:modelValue', 'saved']);

const users = ref([]);
const loadingUsers = ref(false);
const submitting = ref(false);

const form = reactive({
  title: '',
  description: '',
  priority: 'MEDIUM',
  dueDate: '',
  assignedToId: '',
  dealId: null,
  salesOrderId: null
});

const isEditing = computed(() => !!props.task);
const isValid = computed(() => form.title.trim() && form.assignedToId);

const userOptions = computed(() => {
  return users.value.map(u => ({ label: u.name, value: u.id }));
});

onMounted(() => {
  fetchUsers();
});

watch(() => props.modelValue, (isOpen) => {
  if (isOpen) {
    if (props.task) {
      form.title = props.task.title;
      form.description = props.task.description;
      form.priority = props.task.priority;
      form.dueDate = props.task.dueDate ? new Date(props.task.dueDate).toISOString().split('T')[0] : '';
      form.assignedToId = props.task.assignedToId;
      form.dealId = props.task.dealId;
      form.salesOrderId = props.task.salesOrderId;
    } else {
      // Create defaults
      form.title = '';
      form.description = '';
      form.priority = 'MEDIUM';
      form.dueDate = new Date().toISOString().split('T')[0];
      form.assignedToId = useAuthStore().user?.id || '';
      form.dealId = props.dealId;
      form.salesOrderId = props.salesOrderId;
    }
  }
});

const fetchUsers = async () => {
  loadingUsers.value = true;
  try {
    const api = useApi();
    const response = await api.get('/users');
    users.value = response.data || response || [];
  } finally {
    loadingUsers.value = false;
  }
};

const handleSubmit = async () => {
  submitting.value = true;
  try {
    const tasksStore = useTasksStore();
    const payload = { ...form };
    if (isEditing.value) {
      await tasksStore.updateTask(props.task.id, payload);
    } else {
      await tasksStore.createTask(payload);
    }
    emit('saved');
    emit('update:modelValue', false);
  } finally {
    submitting.value = false;
  }
};
</script>
