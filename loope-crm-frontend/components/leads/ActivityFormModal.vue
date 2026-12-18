<template>
  <UiModal
    :model-value="modelValue"

    title="Log Activity"
    @update:modelValue="$emit('update:modelValue', $event)"
  >
    <form @submit.prevent="handleSubmit" class="space-y-6">
      <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
        <UiSelect
          v-model="form.type"
          label="Activity Type"
          :options="typeOptions"
          required
          :disabled="loading"
        />
        <UiInput
          v-model="form.scheduledAt"
          label="Date & Time"
          type="datetime-local"
          :disabled="loading"
        />
      </div>

      <UiInput
        v-model="form.title"
        label="Summary"
        placeholder="e.g. Discussed pricing model"
        required
        :disabled="loading"
      />

      <div class="space-y-1">
        <label class="text-xs font-bold text-crm-text">Detailed Description</label>
        <textarea
          v-model="form.description"
          class="w-full bg-crm-raised/50 border border-crm-border rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-crm-accent/20 focus:border-crm-accent transition-all min-h-[120px]"
          placeholder="Detailed notes about the conversation..."
          :disabled="loading"
        ></textarea>
      </div>

      <div v-if="error" class="p-3 bg-rose-50 border border-rose-100 rounded-lg text-xs text-crm-danger font-medium">
        {{ error }}
      </div>
    </form>

    <template #footer>
      <UiButton variant="secondary" @click="$emit('update:modelValue', false)" :disabled="loading">
        Cancel
      </UiButton>
      <UiButton @click="handleSubmit" :loading="loading">
        Log Activity
      </UiButton>
    </template>
  </UiModal>
</template>

<script setup>
const props = defineProps({
  modelValue: Boolean,
  leadId: {
    type: String,
    required: true
  }
});

const emit = defineEmits(['update:modelValue', 'saved']);
const leadsStore = useLeadsStore();
const toast = useToast();

const loading = ref(false);
const error = ref(null);

const form = reactive({
  type: 'NOTE',
  title: '',
  description: '',
  scheduledAt: ''
});

const typeOptions = [
  { label: 'Note', value: 'NOTE' },
  { label: 'Call', value: 'CALL' },
  { label: 'Email', value: 'EMAIL' },
  { label: 'Meeting', value: 'MEETING' }
];

// Set default scheduledAt to now
onMounted(() => {
  const now = new Date();
  now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
  form.scheduledAt = now.toISOString().slice(0, 16);
});

const handleSubmit = async () => {
  if (!form.title) return;
  
  loading.value = true;
  error.value = null;

  try {
    await leadsStore.createActivity(props.leadId, form);
    toast.showSuccess('Activity logged');
    emit('saved');
    emit('update:modelValue', false);
    
    // Reset form
    form.title = '';
    form.description = '';
    form.type = 'NOTE';
  } catch (err) {
    error.value = err.data?.message || 'Failed to log activity.';
  } finally {
    loading.value = false;
  }
};
</script>
