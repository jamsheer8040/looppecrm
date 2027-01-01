<template>
  <UiModal
    :model-value="modelValue"
    @update:model-value="$emit('update:modelValue', $event)"
    title="Assign Stage Member"
    size="md"
  >
    <div class="space-y-6">
      <div v-if="stage" class="bg-indigo-50/50 p-4 rounded-xl border border-indigo-100 flex items-center justify-between">
        <div>
          <p class="text-[10px] font-bold text-indigo-500 uppercase tracking-widest">Active Stage</p>
          <h4 class="text-sm font-bold text-crm-text">{{ stage.name }}</h4>
        </div>
      </div>

      <div class="relative">
        <Search class="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-crm-muted" />
        <input 
          v-model="search"
          type="text" 
          placeholder="Search team member name..." 
          class="w-full bg-white border border-crm-border rounded-xl pl-9 pr-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-crm-accent/20 focus:border-crm-accent transition-all"
        />
      </div>

      <div class="max-h-[400px] overflow-y-auto space-y-2 pr-1 scrollbar-thin">
        <div v-if="loading" class="space-y-2">
          <UiSkeleton v-for="i in 4" :key="i" width="100%" height="60px" />
        </div>
        <div 
          v-for="user in filteredUsers" 
          :key="user.id" 
          class="p-3 rounded-xl border transition-all cursor-pointer flex items-center justify-between group"
          :class="selectedUserId === user.id ? 'bg-indigo-50 border-crm-accent' : 'border-crm-border hover:bg-crm-raised/50'"
          @click="selectedUserId = user.id"
        >
          <div class="flex items-center gap-3">
            <UiAvatar :name="user.name" size="md" />
            <div>
              <p class="text-sm font-bold text-crm-text">{{ user.name }}</p>
              <p class="text-[10px] font-bold text-crm-muted uppercase tracking-tight">{{ user.role }}</p>
            </div>
          </div>
          <div 
            class="w-5 h-5 rounded-full border flex items-center justify-center transition-all"
            :class="selectedUserId === user.id ? 'bg-crm-accent border-crm-accent text-white' : 'border-crm-border text-transparent group-hover:border-crm-muted'"
          >
            <Check class="w-3 h-3" />
          </div>
        </div>
      </div>
    </div>

    <template #footer>
      <UiButton variant="ghost" @click="$emit('update:modelValue', false)">Cancel</UiButton>
      <UiButton 
        class="bg-crm-accent text-white" 
        :disabled="!selectedUserId || loading"
        @click="confirmAssignment"
      >
        Assign Member
      </UiButton>
    </template>
  </UiModal>
</template>

<script setup>
import { Search, Check } from 'lucide-vue-next';

const props = defineProps({
  modelValue: Boolean,
  stage: Object
});

const emit = defineEmits(['update:modelValue', 'assigned']);

const users = ref([]);
const loading = ref(false);
const search = ref('');
const selectedUserId = ref(null);

const filteredUsers = computed(() => {
  if (!search.value) return users.value;
  return users.value.filter(u => u.name.toLowerCase().includes(search.value.toLowerCase()));
});

const fetchUsers = async () => {
  loading.value = true;
  try {
    const api = useApi();
    const response = await api.get('/users');
    users.value = response.data || response || [];
  } catch (err) {
    console.error('Fetch users failed:', err);
  } finally {
    loading.value = false;
  }
};

const confirmAssignment = () => {
  emit('assigned', selectedUserId.value);
  emit('update:modelValue', false);
};

// Reset selected user when modal opens/closes
watch(() => props.modelValue, (isOpen) => {
  if (isOpen) {
    selectedUserId.value = props.stage?.assignedToId || null;
    // Only managers can read the staff list, so ask for it when the window opens, not with the order page.
    if (!users.value.length) fetchUsers();
  }
});
</script>
